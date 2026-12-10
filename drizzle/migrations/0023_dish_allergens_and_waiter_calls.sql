ALTER TABLE public.menu_items ADD COLUMN allergens text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.menu_items ADD CONSTRAINT menu_items_allergens_known CHECK (
  allergens <@ ARRAY['gluten','milk','eggs','peanuts','tree_nuts','soy','sesame','fish','crustaceans','molluscs','mustard','celery','sulphites','lupin']::text[]
);
ALTER TABLE public.table_sessions ADD COLUMN waiter_called_at timestamptz;