ALTER TABLE public.order_items ADD COLUMN added_by text NOT NULL DEFAULT 'guest';
COMMENT ON COLUMN public.order_items.added_by IS 'Who added this line: guest (customer cart) or staff (waiter added later).';
ALTER TABLE public.menu_items ADD COLUMN image_url text;
ALTER TABLE public.menu_items ADD COLUMN ingredients text;
ALTER TABLE public.menu_items ADD COLUMN preparation text;
COMMENT ON COLUMN public.menu_items.image_url IS 'Optional photo shown in the guest dish detail popup.';
COMMENT ON COLUMN public.menu_items.ingredients IS 'Optional ingredient list shown in the guest dish detail popup.';
COMMENT ON COLUMN public.menu_items.preparation IS 'Optional preparation description shown in the guest dish detail popup.';