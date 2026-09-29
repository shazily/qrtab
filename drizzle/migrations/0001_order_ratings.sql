CREATE TABLE public.order_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  table_session_id uuid NOT NULL REFERENCES public.table_sessions(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (table_session_id)
);
GRANT SELECT ON public.order_ratings TO authenticated;
GRANT ALL ON public.order_ratings TO service_role;
ALTER TABLE public.order_ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read ratings" ON public.order_ratings FOR SELECT TO authenticated
USING (public.is_restaurant_staff(auth.uid(), restaurant_id));