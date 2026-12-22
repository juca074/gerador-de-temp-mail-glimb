CREATE TABLE public.inbound_mailboxes (
  domain text NOT NULL CHECK (length(domain) BETWEEN 1 AND 253),
  username text NOT NULL CHECK (length(username) BETWEEN 1 AND 64),
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (domain, username)
);
CREATE INDEX inbound_mailboxes_user_id_idx ON public.inbound_mailboxes (user_id);
REVOKE ALL ON public.inbound_mailboxes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.inbound_mailboxes TO service_role;
ALTER TABLE public.inbound_mailboxes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.inbound_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  domain text NOT NULL CHECK (length(domain) BETWEEN 1 AND 253),
  username text NOT NULL CHECK (length(username) BETWEEN 1 AND 64),
  sender text NOT NULL CHECK (length(sender) <= 2000),
  subject text NOT NULL CHECK (length(subject) <= 2000),
  html text NOT NULL CHECK (length(html) <= 2000000),
  dedupe_key text NOT NULL UNIQUE CHECK (length(dedupe_key) = 64),
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inbound_messages_mailbox_idx
  ON public.inbound_messages (domain, username, received_at DESC, id DESC);
CREATE INDEX inbound_messages_received_at_idx ON public.inbound_messages (received_at);
REVOKE ALL ON public.inbound_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.inbound_messages TO service_role;
ALTER TABLE public.inbound_messages ENABLE ROW LEVEL SECURITY;

-- First account to open an address owns it; nobody else can read that mailbox.
CREATE FUNCTION public.claim_inbound_mailbox(_domain text, _username text, _user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner uuid;
BEGIN
  INSERT INTO public.inbound_mailboxes (domain, username, user_id)
  VALUES (_domain, _username, _user_id)
  ON CONFLICT (domain, username) DO NOTHING;
  SELECT user_id INTO owner FROM public.inbound_mailboxes
  WHERE domain = _domain AND username = _username;
  RETURN owner = _user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_inbound_mailbox(text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_inbound_mailbox(text, text, uuid) TO service_role;

-- Stores one received message; keeps 7 days and the 50 newest per mailbox.
CREATE FUNCTION public.store_inbound_message(
  _domain text, _username text, _sender text, _subject text, _html text, _dedupe_key text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted bigint;
BEGIN
  DELETE FROM public.inbound_messages WHERE received_at < now() - interval '7 days';
  INSERT INTO public.inbound_messages (domain, username, sender, subject, html, dedupe_key)
  VALUES (_domain, _username, _sender, _subject, _html, _dedupe_key)
  ON CONFLICT (dedupe_key) DO NOTHING
  RETURNING id INTO inserted;
  IF inserted IS NULL THEN
    RETURN 'duplicate';
  END IF;
  DELETE FROM public.inbound_messages
  WHERE domain = _domain AND username = _username AND id IN (
    SELECT id FROM public.inbound_messages
    WHERE domain = _domain AND username = _username
    ORDER BY received_at DESC, id DESC
    OFFSET 50
  );
  RETURN 'stored';
END;
$$;
REVOKE ALL ON FUNCTION public.store_inbound_message(text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_inbound_message(text, text, text, text, text, text) TO service_role;