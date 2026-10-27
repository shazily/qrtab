ALTER TABLE public.orders ALTER COLUMN approval_status SET DEFAULT 'pending';
CREATE OR REPLACE FUNCTION public.enforce_order_approval_chain() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE can_approve boolean;
BEGIN
 can_approve := auth.uid() IS NOT NULL AND (public.has_restaurant_role(auth.uid(),NEW.restaurant_id,'waiter') OR public.has_restaurant_role(auth.uid(),NEW.restaurant_id,'cashier') OR public.has_restaurant_role(auth.uid(),NEW.restaurant_id,'manager'));
 IF TG_OP = 'UPDATE' THEN
  IF NEW.source IS DISTINCT FROM OLD.source OR NEW.restaurant_id IS DISTINCT FROM OLD.restaurant_id THEN RAISE EXCEPTION 'Order origin cannot be changed'; END IF;
 END IF;
 IF TG_OP = 'INSERT' AND NEW.source = 'staff' AND NOT can_approve THEN RAISE EXCEPTION 'Staff orders require authorized staff'; END IF;
 IF NEW.source = 'customer' AND (TG_OP = 'INSERT' OR (OLD.submitted_at IS NULL AND NEW.submitted_at IS NOT NULL)) THEN NEW.approval_status := 'pending';
 ELSIF TG_OP = 'UPDATE' AND NEW.approval_status IS DISTINCT FROM OLD.approval_status AND NOT can_approve THEN RAISE EXCEPTION 'Only authorized staff can change order approval'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER enforce_order_approval_chain BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.enforce_order_approval_chain();