CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  guest_name text NOT NULL,
  phone text,
  party_size integer NOT NULL DEFAULT 2 CHECK (party_size > 0),
  booking_at timestamptz NOT NULL,
  tables_note text,
  kind text NOT NULL DEFAULT 'reservation',
  notes text,
  status text NOT NULL DEFAULT 'expected',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bookings_restaurant_time_idx ON public.bookings(restaurant_id, booking_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bookings TO authenticated;
GRANT ALL ON public.bookings TO service_role;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff view bookings" ON public.bookings FOR SELECT TO authenticated USING (public.is_restaurant_staff(auth.uid(), restaurant_id));
CREATE POLICY "Managers insert bookings" ON public.bookings FOR INSERT TO authenticated WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));
CREATE POLICY "Managers update bookings" ON public.bookings FOR UPDATE TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));
CREATE POLICY "Managers delete bookings" ON public.bookings FOR DELETE TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));

CREATE TABLE public.catering_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  client_name text NOT NULL,
  phone text,
  event_at timestamptz NOT NULL,
  guests integer NOT NULL DEFAULT 10 CHECK (guests > 0),
  venue text NOT NULL DEFAULT 'in_house',
  venue_address text,
  menu_notes text,
  estimated_value numeric NOT NULL DEFAULT 0,
  deposit numeric NOT NULL DEFAULT 0,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'enquiry',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX catering_events_restaurant_time_idx ON public.catering_events(restaurant_id, event_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.catering_events TO authenticated;
GRANT ALL ON public.catering_events TO service_role;
ALTER TABLE public.catering_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers manage catering" ON public.catering_events FOR ALL TO authenticated USING (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager')) WITH CHECK (public.has_restaurant_role(auth.uid(), restaurant_id, 'manager'));