CREATE OR REPLACE FUNCTION public.guard_paid_table_close()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF OLD.status = 'active' AND NEW.status = 'closed' THEN
  IF auth.uid() IS NOT NULL AND NOT (public.has_restaurant_role(auth.uid(), NEW.restaurant_id, 'cashier') OR public.has_restaurant_role(auth.uid(), NEW.restaurant_id, 'manager')) THEN RAISE EXCEPTION 'Only a cashier or manager can close a paid table'; END IF;
  IF EXISTS (SELECT 1 FROM public.orders o WHERE o.table_session_id = NEW.id AND o.submitted_at IS NOT NULL AND (o.approval_status IN ('pending','delayed') OR (o.approval_status = 'accepted' AND EXISTS (SELECT 1 FROM public.order_items i WHERE i.order_id = o.id AND i.status::text NOT IN ('served','unavailable','cancelled'))))) THEN
   RAISE EXCEPTION 'This table still has unfinished orders. Serve or cancel them before closing.';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_paid_table_close BEFORE UPDATE OF status ON public.table_sessions FOR EACH ROW EXECUTE FUNCTION public.guard_paid_table_close();

CREATE OR REPLACE FUNCTION public.lock_active_order_visit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE visit_status public.session_status;
BEGIN
 SELECT status INTO visit_status FROM public.table_sessions WHERE id = NEW.table_session_id AND restaurant_id = NEW.restaurant_id FOR UPDATE;
 IF visit_status IS DISTINCT FROM 'active'::public.session_status THEN RAISE EXCEPTION 'This visit is closed; its orders cannot be changed'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER lock_active_order_visit BEFORE INSERT OR UPDATE OF submitted_at, approval_status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.lock_active_order_visit();

CREATE OR REPLACE FUNCTION public.lock_active_item_visit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE visit_status public.session_status;
BEGIN
 SELECT s.status INTO visit_status FROM public.table_sessions s JOIN public.orders o ON o.table_session_id = s.id WHERE o.id = NEW.order_id AND o.restaurant_id = NEW.restaurant_id FOR UPDATE OF s;
 IF visit_status IS DISTINCT FROM 'active'::public.session_status THEN RAISE EXCEPTION 'This visit is closed; its dishes cannot be changed'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER lock_active_item_visit BEFORE INSERT OR UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION public.lock_active_item_visit();

CREATE OR REPLACE FUNCTION public.close_paid_table(_restaurant_id uuid, _session_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE visit public.table_sessions; label text;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_restaurant_role(auth.uid(), _restaurant_id, 'cashier') OR public.has_restaurant_role(auth.uid(), _restaurant_id, 'manager')) THEN RAISE EXCEPTION 'Only a cashier or manager can close a paid table'; END IF;
 SELECT * INTO visit FROM public.table_sessions WHERE id = _session_id AND restaurant_id = _restaurant_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Table visit not found'; END IF;
 IF visit.status = 'closed' THEN RETURN; END IF;
 UPDATE public.table_sessions SET status = 'closed', closed_at = now() WHERE id = _session_id;
 SELECT coalesce(nullif(full_name,''),email,'Staff') INTO label FROM public.profiles WHERE id = auth.uid();
 INSERT INTO public.order_events(restaurant_id,order_id,status,previous_status,note,actor_user_id,actor_label)
 SELECT _restaurant_id,id,'closed',approval_status,'Payment confirmed; table closed',auth.uid(),coalesce(label,'Staff') FROM public.orders WHERE table_session_id = _session_id AND restaurant_id = _restaurant_id AND submitted_at IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION public.close_paid_table(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_paid_table(uuid,uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_paid_table_close(), public.lock_active_order_visit(), public.lock_active_item_visit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_paid_table_close(), public.lock_active_order_visit(), public.lock_active_item_visit() TO service_role;