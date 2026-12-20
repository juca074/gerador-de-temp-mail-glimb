CREATE TABLE public.mail_provider_domain_cache (
  origin text PRIMARY KEY CHECK (length(origin) <= 300),
  domains text[] NOT NULL CHECK (cardinality(domains) BETWEEN 1 AND 500),
  validated_at timestamptz NOT NULL,
  retry_after timestamptz NOT NULL
);
REVOKE ALL ON public.mail_provider_domain_cache FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.mail_provider_domain_cache TO service_role;
ALTER TABLE public.mail_provider_domain_cache ENABLE ROW LEVEL SECURITY;