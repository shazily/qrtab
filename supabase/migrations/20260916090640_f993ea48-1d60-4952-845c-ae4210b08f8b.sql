ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS default_prep_minutes integer NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS guest_status_message text;

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS prep_minutes integer;