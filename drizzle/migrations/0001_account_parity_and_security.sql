-- Preserve the original account dashboard's domain verification and access.
ALTER TABLE public.custom_domains
  ADD COLUMN visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
  ADD COLUMN verification_token text NOT NULL DEFAULT ('glimb-verification=' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')),
  ADD COLUMN verified_at timestamptz;
UPDATE public.custom_domains SET status = 'pending' WHERE status = 'pendente';
ALTER TABLE public.custom_domains ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE public.custom_domains ADD CONSTRAINT custom_domains_status_check CHECK (status IN ('pending','verified'));

-- Key hashes are not account display data. Revocation is an irreversible RPC;
-- authenticated clients cannot edit a key's hash, owner, prefix or timestamps.
REVOKE SELECT, UPDATE ON public.api_keys FROM authenticated;
GRANT SELECT (id, user_id, name, prefix, created_at, last_used_at, revoked_at) ON public.api_keys TO authenticated;
DROP POLICY IF EXISTS "own keys revoke" ON public.api_keys;

CREATE OR REPLACE FUNCTION public.revoke_api_key(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(uid::text));
  UPDATE api_keys SET revoked_at = now() WHERE id = _id AND user_id = uid AND revoked_at IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.revoke_api_key(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.revoke_api_key(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_api_key(_name text, _prefix text, _hash text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); new_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _hash !~ '^[a-f0-9]{64}$' OR _prefix !~ '^glm_[a-f0-9]{6}$' OR length(trim(coalesce(_name,''))) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(uid::text));
  IF (SELECT count(*) FROM api_keys WHERE user_id = uid AND revoked_at IS NULL) >= 3 THEN RAISE EXCEPTION 'key_limit'; END IF;
  INSERT INTO api_keys(user_id,name,prefix,key_hash) VALUES (uid,trim(_name),_prefix,_hash) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION public.create_api_key(text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_api_key(text,text,text) TO authenticated;

-- Root-domain validation uses the public suffix list in the authenticated
-- server function. Browser callers cannot bypass it by invoking this RPC.
REVOKE ALL ON FUNCTION public.add_custom_domain(text) FROM authenticated, anon, public;
CREATE OR REPLACE FUNCTION public.add_account_domain(_user_id uuid, _domain text, _visibility text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_id uuid; d text := lower(trim(_domain));
BEGIN
  IF _user_id IS NULL OR _visibility NOT IN ('private','public') OR length(d) > 253 OR d !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_user_id::text));
  IF (SELECT count(*) FROM custom_domains WHERE user_id = _user_id) >= 1 THEN RAISE EXCEPTION 'domain_limit'; END IF;
  INSERT INTO custom_domains(user_id,domain,visibility) VALUES (_user_id,d,_visibility) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION public.add_account_domain(uuid,text,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_account_domain(uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.set_domain_visibility(_id uuid, _visibility text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _visibility NOT IN ('private','public') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  UPDATE custom_domains SET visibility = _visibility WHERE id = _id AND user_id = uid;
END $$;
REVOKE ALL ON FUNCTION public.set_domain_visibility(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_domain_visibility(uuid,text) TO authenticated;

-- The 60/minute limit belongs to the account, shared by all its API keys.
CREATE TABLE public.api_account_rate (
  user_id uuid NOT NULL,
  window_start timestamptz NOT NULL,
  calls integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, window_start)
);
ALTER TABLE public.api_account_rate ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.api_account_rate TO service_role;

CREATE OR REPLACE FUNCTION public.consume_api_call(_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k api_keys%ROWTYPE; m date := date_trunc('month',now())::date; w timestamptz := date_trunc('minute',now());
BEGIN
  SELECT * INTO k FROM api_keys WHERE key_hash = _hash AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN 'invalid_key'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(k.user_id::text));
  -- Recheck under the same lock used by revocation.
  SELECT * INTO k FROM api_keys WHERE key_hash = _hash AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN 'invalid_key'; END IF;
  IF coalesce((SELECT calls FROM api_account_rate WHERE user_id = k.user_id AND window_start = w),0) >= 60 THEN RETURN 'rate_limited'; END IF;
  IF coalesce((SELECT calls FROM api_usage WHERE user_id = k.user_id AND month = m),0) >= 1000 THEN RETURN 'quota_exceeded'; END IF;
  INSERT INTO api_account_rate(user_id,window_start,calls) VALUES (k.user_id,w,1)
    ON CONFLICT (user_id,window_start) DO UPDATE SET calls = api_account_rate.calls + 1;
  INSERT INTO api_usage(user_id,month,calls) VALUES (k.user_id,m,1)
    ON CONFLICT (user_id,month) DO UPDATE SET calls = api_usage.calls + 1;
  UPDATE api_keys SET last_used_at = now() WHERE id = k.id;
  DELETE FROM api_account_rate WHERE user_id = k.user_id AND window_start < w - interval '5 minutes';
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.consume_api_call(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_call(text) TO service_role;
