CREATE TABLE public.menu_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_token uuid NOT NULL DEFAULT gen_random_uuid(),
  client_hash text NOT NULL,
  status text NOT NULL DEFAULT 'extracted' CHECK (status IN ('extracted','failed','claimed')),
  file_count int NOT NULL,
  menu jsonb,
  error text,
  claimed_restaurant_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX menu_imports_client_recent ON public.menu_imports (client_hash, created_at DESC);
GRANT ALL ON public.menu_imports TO service_role;
ALTER TABLE public.menu_imports ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.menu_imports IS 'Anonymous AI menu extraction drafts; server-only access via claim token.';