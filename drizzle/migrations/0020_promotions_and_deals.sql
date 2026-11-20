ALTER TABLE public.restaurant_promos
  ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS deal_type text NOT NULL DEFAULT 'bill_discount',
  ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'code',
  ADD COLUMN IF NOT EXISTS target_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS min_order numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS deal_price numeric,
  ADD COLUMN IF NOT EXISTS points_required integer,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.restaurant_promos ADD CONSTRAINT restaurant_promos_deal_type_chk CHECK (deal_type IN ('bill_discount','dish_discount','buffet','new_dish','event'));
ALTER TABLE public.restaurant_promos ADD CONSTRAINT restaurant_promos_audience_chk CHECK (audience IN ('all','code','loyalty'));
ALTER TABLE public.restaurant_promos ADD CONSTRAINT restaurant_promos_min_order_chk CHECK (min_order >= 0);
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS loyalty_redeem_points integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS loyalty_redeem_value numeric NOT NULL DEFAULT 10;

CREATE OR REPLACE FUNCTION public.capture_order_bill()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE settings public.restaurant_billing%ROWTYPE; promo public.restaurant_promos%ROWTYPE; subtotal numeric; base numeric; qty numeric; discount numeric:=0; service numeric; delivery numeric; tax numeric; rate numeric;
BEGIN IF NEW.submitted_at IS NOT NULL THEN
SELECT * INTO settings FROM public.restaurant_billing WHERE restaurant_id=NEW.restaurant_id;
SELECT COALESCE(sum(unit_price*quantity),0) INTO subtotal FROM public.order_items WHERE order_id=NEW.id;
IF NEW.promo_code IS NOT NULL THEN
  SELECT * INTO promo FROM public.restaurant_promos WHERE restaurant_id=NEW.restaurant_id AND code=upper(trim(NEW.promo_code)) AND active
    AND deal_type IN ('bill_discount','dish_discount') AND audience<>'loyalty'
    AND (starts_at IS NULL OR starts_at<=now()) AND (expires_at IS NULL OR expires_at>now());
  IF NOT FOUND THEN RAISE EXCEPTION 'Promo code is not valid'; END IF;
  IF subtotal < promo.min_order THEN RAISE EXCEPTION 'Promo needs a minimum order of AED %', promo.min_order; END IF;
  IF promo.deal_type='dish_discount' THEN
    SELECT COALESCE(sum(unit_price*quantity),0), COALESCE(sum(quantity),0) INTO base, qty FROM public.order_items WHERE order_id=NEW.id AND menu_item_id=promo.target_item_id;
    IF qty=0 THEN RAISE EXCEPTION 'Add the promoted dish to use this offer'; END IF;
    discount:=least(base,round(CASE WHEN promo.kind='percent' THEN base*promo.value/100 ELSE promo.value*qty END,2));
  ELSE
    discount:=least(subtotal,round(CASE WHEN promo.kind='percent' THEN subtotal*promo.value/100 ELSE promo.value END,2));
  END IF;
END IF;
service:=round((subtotal-discount)*coalesce(settings.service_rate,0)/100,2);
delivery:=CASE WHEN NEW.fulfillment_type='delivery' THEN coalesce(settings.delivery_charge,0) ELSE 0 END;
rate:=coalesce(settings.tax_rate,5); tax:=round((subtotal-discount+service+delivery)*rate/100,2);
NEW.bill_snapshot:=jsonb_build_object('subtotal',subtotal,'discount',discount,'service',service,'delivery',delivery,'tax',tax,'taxRate',rate,'taxLabel',coalesce(settings.tax_label,'VAT'),'total',subtotal-discount+service+delivery+tax,'promoCode',NEW.promo_code);
END IF; RETURN NEW; END $function$;