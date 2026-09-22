ALTER TABLE public.order_events ADD COLUMN IF NOT EXISTS actor_user_id uuid;
ALTER TABLE public.order_events ADD COLUMN IF NOT EXISTS actor_label text;
CREATE INDEX IF NOT EXISTS order_events_order_created_idx ON public.order_events (order_id, created_at);
CREATE INDEX IF NOT EXISTS order_events_restaurant_created_idx ON public.order_events (restaurant_id, created_at DESC);