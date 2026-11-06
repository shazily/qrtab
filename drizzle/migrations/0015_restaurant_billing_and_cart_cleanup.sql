CREATE TABLE public.restaurant_billing (restaurant_id uuid PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE, country text NOT NULL DEFAULT 'AE', tax_label text NOT NULL DEFAULT 'VAT', tax_rate numeric NOT NULL DEFAULT 5 CHECK(tax_rate BETWEEN 0 AND 100), service_rate numeric NOT NULL DEFAULT 0 CHECK(service_rate BETWEEN 0 AND 100), delivery_charge numeric NOT NULL DEFAULT 0 CHECK(delivery_charge >= 0), CHECK(country <> 'AE' OR tax_rate=5));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.restaurant_billing TO authenticated; GRANT ALL ON public.restaurant_billing TO service_role;
ALTER TABLE public.restaurant_billing ENABLE ROW LEVEL SECURITY;
CREATE POLICY billing_manager ON public.restaurant_billing FOR ALL TO authenticated USING(public.has_restaurant_role(auth.uid(),restaurant_id,'manager')) WITH CHECK(public.has_restaurant_role(auth.uid(),restaurant_id,'manager'));
CREATE TABLE public.restaurant_promos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE, code text NOT NULL, kind text NOT NULL CHECK(kind IN ('percent','fixed')), value numeric NOT NULL CHECK(value>0), active boolean NOT NULL DEFAULT true, UNIQUE(restaurant_id,code), CHECK(kind <> 'percent' OR value<=100));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.restaurant_promos TO authenticated; GRANT ALL ON public.restaurant_promos TO service_role;
ALTER TABLE public.restaurant_promos ENABLE ROW LEVEL SECURITY;
CREATE POLICY promos_manager ON public.restaurant_promos FOR ALL TO authenticated USING(public.has_restaurant_role(auth.uid(),restaurant_id,'manager')) WITH CHECK(public.has_restaurant_role(auth.uid(),restaurant_id,'manager'));
ALTER TABLE public.orders ADD COLUMN promo_code text, ADD COLUMN bill_snapshot jsonb;
CREATE OR REPLACE FUNCTION public.clear_closed_guest_cart() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NEW.status='closed' AND OLD.status='active' THEN DELETE FROM public.order_items WHERE order_id IN (SELECT id FROM public.orders WHERE table_session_id=NEW.id AND submitted_at IS NULL AND source='customer'); END IF; RETURN NEW; END $$;
CREATE TRIGGER clear_closed_guest_cart AFTER UPDATE OF status ON public.table_sessions FOR EACH ROW EXECUTE FUNCTION public.clear_closed_guest_cart();
CREATE OR REPLACE FUNCTION public.capture_order_bill() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE settings public.restaurant_billing%ROWTYPE; promo public.restaurant_promos%ROWTYPE; subtotal numeric; discount numeric:=0; service numeric; delivery numeric; tax numeric; rate numeric;
BEGIN IF NEW.submitted_at IS NOT NULL AND (OLD.submitted_at IS NULL OR NEW.promo_code IS DISTINCT FROM OLD.promo_code) THEN
SELECT * INTO settings FROM public.restaurant_billing WHERE restaurant_id=NEW.restaurant_id;
SELECT COALESCE(sum(unit_price*quantity),0) INTO subtotal FROM public.order_items WHERE order_id=NEW.id;
IF NEW.promo_code IS NOT NULL THEN SELECT * INTO promo FROM public.restaurant_promos WHERE restaurant_id=NEW.restaurant_id AND code=upper(trim(NEW.promo_code)) AND active; IF NOT FOUND THEN RAISE EXCEPTION 'Promo code is not valid'; END IF; discount:=least(subtotal,round(CASE WHEN promo.kind='percent' THEN subtotal*promo.value/100 ELSE promo.value END,2)); END IF;
service:=round((subtotal-discount)*coalesce(settings.service_rate,0)/100,2);
delivery:=CASE WHEN NEW.fulfillment_type='delivery' THEN coalesce(settings.delivery_charge,0) ELSE 0 END;
rate:=coalesce(settings.tax_rate,5); tax:=round((subtotal-discount+service+delivery)*rate/100,2);
NEW.bill_snapshot:=jsonb_build_object('subtotal',subtotal,'discount',discount,'service',service,'delivery',delivery,'tax',tax,'taxRate',rate,'taxLabel',coalesce(settings.tax_label,'VAT'),'total',subtotal-discount+service+delivery+tax,'promoCode',NEW.promo_code);
END IF; RETURN NEW; END $$;
CREATE TRIGGER capture_order_bill BEFORE UPDATE OF submitted_at,promo_code ON public.orders FOR EACH ROW EXECUTE FUNCTION public.capture_order_bill();