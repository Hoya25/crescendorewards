CREATE TABLE public.auth_check_attempts (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('email','ip')),
  key_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_check_attempts_kind_hash_created_idx ON public.auth_check_attempts (kind, key_hash, created_at);
GRANT ALL ON public.auth_check_attempts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.auth_check_attempts_id_seq TO service_role;
ALTER TABLE public.auth_check_attempts ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.auth_check_attempts IS 'Sign In account-check rate limit. HMAC hashes only, service role only.';