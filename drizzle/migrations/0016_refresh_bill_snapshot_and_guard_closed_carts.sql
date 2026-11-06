CREATE OR REPLACE FUNCTION public.capture_order_bill() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE settings public.restaurant_billing%ROWTYPE; promo public.restaurant_promos%ROWTYPE; subtotal numeric; discount numeric:=0; service numeric; delivery numeric; tax numeric; rate numeric;
BEGIN IF NEW.submitted_at IS NOT NULL THEN
SELECT * INTO settings FROM public.restaurant_billing WHERE restaurant_id=NEW.restaurant_id;
SELECT COALESCE(sum(unit_price*quantity),0) INTO subtotal FROM public.order_items WHERE order_id=NEW.id;
IF NEW.promo_code IS NOT NULL THEN SELECT * INTO promo FROM public.restaurant_promos WHERE restaurant_id=NEW.restaurant_id AND code=upper(trim(NEW.promo_code)) AND active; IF NOT FOUND THEN RAISE EXCEPTION 'Promo code is not valid'; END IF; discount:=least(subtotal,round(CASE WHEN promo.kind='percent' THEN subtotal*promo.value/100 ELSE promo.value END,2)); END IF;
service:=round((subtotal-discount)*coalesce(settings.service_rate,0)/100,2);
delivery:=CASE WHEN NEW.fulfillment_type='delivery' THEN coalesce(settings.delivery_charge,0) ELSE 0 END;
rate:=coalesce(settings.tax_rate,5); tax:=round((subtotal-discount+service+delivery)*rate/100,2);
NEW.bill_snapshot:=jsonb_build_object('subtotal',subtotal,'discount',discount,'service',service,'delivery',delivery,'tax',tax,'taxRate',rate,'taxLabel',coalesce(settings.tax_label,'VAT'),'total',subtotal-discount+service+delivery+tax,'promoCode',NEW.promo_code);
END IF; RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.guard_closed_guest_cart() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE state public.session_status; BEGIN SELECT s.status INTO state FROM public.table_sessions s JOIN public.orders o ON o.table_session_id=s.id WHERE o.id=NEW.order_id FOR UPDATE OF s; IF state='closed' THEN RAISE EXCEPTION 'This table visit has ended'; END IF; RETURN NEW; END $$;
CREATE TRIGGER guard_closed_guest_cart BEFORE INSERT OR UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION public.guard_closed_guest_cart();