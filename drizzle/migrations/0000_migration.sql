CREATE TABLE public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
GRANT SELECT, UPDATE ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own keys select" ON public.api_keys FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own keys revoke" ON public.api_keys FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX ON public.api_keys(user_id);

CREATE TABLE public.api_usage (
  user_id uuid NOT NULL,
  month date NOT NULL,
  calls integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, month)
);
GRANT SELECT ON public.api_usage TO authenticated;
GRANT ALL ON public.api_usage TO service_role;
ALTER TABLE public.api_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own usage" ON public.api_usage FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.api_rate (
  key_id uuid NOT NULL,
  window_start timestamptz NOT NULL,
  calls integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, window_start)
);
GRANT ALL ON public.api_rate TO service_role;
ALTER TABLE public.api_rate ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.custom_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  domain text NOT NULL,
  status text NOT NULL DEFAULT 'pendente',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (domain)
);
GRANT SELECT, DELETE ON public.custom_domains TO authenticated;
GRANT ALL ON public.custom_domains TO service_role;
ALTER TABLE public.custom_domains ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own domains select" ON public.custom_domains FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own domains delete" ON public.custom_domains FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Insert key (limit 3 active), caller identity from auth.uid()
CREATE OR REPLACE FUNCTION public.create_api_key(_name text, _prefix text, _hash text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); new_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF length(_hash) <> 64 OR length(coalesce(_name,'')) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(uid::text));
  IF (SELECT count(*) FROM api_keys WHERE user_id = uid AND revoked_at IS NULL) >= 3 THEN
    RAISE EXCEPTION 'key_limit';
  END IF;
  INSERT INTO api_keys(user_id, name, prefix, key_hash) VALUES (uid, _name, _prefix, _hash) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION public.create_api_key(text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_api_key(text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.add_custom_domain(_domain text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); new_id uuid; d text := lower(trim(_domain));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF d !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$' THEN RAISE EXCEPTION 'invalid_domain'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(uid::text));
  IF (SELECT count(*) FROM custom_domains WHERE user_id = uid) >= 1 THEN RAISE EXCEPTION 'domain_limit'; END IF;
  INSERT INTO custom_domains(user_id, domain) VALUES (uid, d) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION public.add_custom_domain(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_custom_domain(text) TO authenticated;

-- Consume one API call: service_role only
CREATE OR REPLACE FUNCTION public.consume_api_call(_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k api_keys%ROWTYPE; m date := date_trunc('month', now())::date; w timestamptz := date_trunc('minute', now()); r int; u int;
BEGIN
  SELECT * INTO k FROM api_keys WHERE key_hash = _hash AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN 'invalid_key'; END IF;
  INSERT INTO api_rate(key_id, window_start, calls) VALUES (k.id, w, 1)
    ON CONFLICT (key_id, window_start) DO UPDATE SET calls = api_rate.calls + 1 RETURNING calls INTO r;
  IF r > 60 THEN RETURN 'rate_limited'; END IF;
  INSERT INTO api_usage(user_id, month, calls) VALUES (k.user_id, m, 1)
    ON CONFLICT (user_id, month) DO UPDATE SET calls = api_usage.calls + 1 RETURNING calls INTO u;
  IF u > 1000 THEN
    UPDATE api_usage SET calls = calls - 1 WHERE user_id = k.user_id AND month = m;
    RETURN 'quota_exceeded';
  END IF;
  UPDATE api_keys SET last_used_at = now() WHERE id = k.id;
  DELETE FROM api_rate WHERE key_id = k.id AND window_start < w - interval '5 minutes';
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.consume_api_call(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_call(text) TO service_role;