CREATE TABLE public.feature_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  feature_key text NOT NULL,
  source text NOT NULL CHECK (source IN ('trial', 'paid', 'comp')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  revoked_at timestamptz
);

CREATE INDEX feature_grants_restaurant_feature_idx
  ON public.feature_grants (restaurant_id, feature_key, starts_at);
CREATE UNIQUE INDEX feature_grants_one_trial_idx
  ON public.feature_grants (restaurant_id, feature_key)
  WHERE source = 'trial';

REVOKE ALL ON public.feature_grants FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.feature_grants TO service_role;
ALTER TABLE public.feature_grants ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.has_feature(
  _restaurant_id uuid,
  _feature_key text,
  _at timestamptz DEFAULT now()
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.feature_grants
    WHERE restaurant_id = _restaurant_id
      AND feature_key = _feature_key
      AND starts_at <= _at
      AND (ends_at IS NULL OR ends_at > _at)
      AND (revoked_at IS NULL OR revoked_at > _at)
  );
$$;

REVOKE ALL ON FUNCTION public.has_feature(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_feature(uuid, text, timestamptz) TO service_role;

INSERT INTO public.feature_grants (restaurant_id, feature_key, source)
SELECT r.id, 'table_ordering', 'comp'
FROM public.restaurants r
WHERE r.ordering_enabled = true
  AND NOT EXISTS (
    SELECT 1 FROM public.feature_grants g
    WHERE g.restaurant_id = r.id
      AND g.feature_key = 'table_ordering'
      AND g.source = 'comp'
  );

CREATE OR REPLACE FUNCTION public.guard_order_creation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  r record;
  session_created_at timestamptz;
BEGIN
  SELECT ordering_enabled, is_demo INTO r FROM public.restaurants WHERE id = NEW.restaurant_id;

  SELECT created_at INTO session_created_at
  FROM public.table_sessions
  WHERE id = NEW.table_session_id
    AND restaurant_id = NEW.restaurant_id;

  IF NOT (
    public.has_feature(NEW.restaurant_id, 'table_ordering', now())
    OR (
      session_created_at IS NOT NULL
      AND public.has_feature(NEW.restaurant_id, 'table_ordering', session_created_at)
      AND public.has_feature(NEW.restaurant_id, 'table_ordering', now() - interval '4 hours')
    )
  ) THEN
    RAISE EXCEPTION 'ORDERING_DISABLED';
  END IF;

  NEW.is_demo_order := coalesce(r.is_demo, false);
  RETURN NEW;
END
$function$;

REVOKE EXECUTE ON FUNCTION public.guard_order_creation() FROM PUBLIC, anon, authenticated;
