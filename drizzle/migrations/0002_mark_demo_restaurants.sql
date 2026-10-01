ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS restaurants_is_demo_idx
ON public.restaurants (is_demo)
WHERE is_demo = true;