ALTER TABLE public.orders ADD COLUMN fulfillment_type text NOT NULL DEFAULT 'dine_in' CHECK (fulfillment_type IN ('dine_in','takeaway','delivery'));
ALTER TABLE public.orders ADD COLUMN delivery_platform text CHECK (delivery_platform IN ('talabat','deliveroo','careem','noon','keeta','direct'));
ALTER TABLE public.orders ADD COLUMN external_order_number text;
ALTER TABLE public.orders ADD CONSTRAINT orders_delivery_channel_check CHECK (delivery_platform IS NULL OR fulfillment_type = 'delivery');
CREATE UNIQUE INDEX orders_external_channel_reference ON public.orders(restaurant_id, delivery_platform, external_order_number) WHERE external_order_number IS NOT NULL;
ALTER TABLE public.restaurant_tables ADD COLUMN is_service_station boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX restaurant_branch_service_station ON public.restaurant_tables(branch_id) WHERE is_service_station;
CREATE OR REPLACE FUNCTION public.create_offpremise_session(_restaurant_id uuid, _branch_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE station uuid; session_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_restaurant_role(auth.uid(),_restaurant_id,'waiter') OR public.has_restaurant_role(auth.uid(),_restaurant_id,'cashier') OR public.has_restaurant_role(auth.uid(),_restaurant_id,'manager')) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id=_branch_id AND restaurant_id=_restaurant_id) THEN RAISE EXCEPTION 'Branch not found'; END IF;
 INSERT INTO public.restaurant_tables(restaurant_id,branch_id,table_number,is_service_station) VALUES (_restaurant_id,_branch_id,'Dispatch',true) ON CONFLICT (branch_id) WHERE is_service_station DO NOTHING;
 SELECT id INTO station FROM public.restaurant_tables WHERE branch_id=_branch_id AND restaurant_id=_restaurant_id AND is_service_station;
 INSERT INTO public.table_sessions(restaurant_id,branch_id,table_id,token) VALUES (_restaurant_id,_branch_id,station,gen_random_uuid()::text) RETURNING id INTO session_id;
 RETURN session_id;
END; $$;
REVOKE ALL ON FUNCTION public.create_offpremise_session(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_offpremise_session(uuid,uuid) TO authenticated;
COMMENT ON COLUMN public.restaurant_tables.is_service_station IS 'Internal dispatch station; never exposed as a guest table or printable QR.';