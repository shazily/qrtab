ALTER TABLE public.orders ADD COLUMN submitted_at timestamptz;
CREATE INDEX orders_session_idx ON public.orders (table_session_id);
CREATE INDEX order_items_order_idx ON public.order_items (order_id);