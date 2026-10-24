CREATE OR REPLACE FUNCTION public.apply_order_action(_restaurant_id uuid, _order_id uuid, _action text, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_order public.orders; v_actor text; v_next text; v_event text;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_restaurant_role(auth.uid(), _restaurant_id, 'waiter') OR public.has_restaurant_role(auth.uid(), _restaurant_id, 'cashier') OR public.has_restaurant_role(auth.uid(), _restaurant_id, 'manager')) THEN RAISE EXCEPTION 'You cannot change orders for this restaurant'; END IF;
 IF _action NOT IN ('accepted','unavailable','delayed','restored','queued','preparing','ready','served','served_ready','cancelled') THEN RAISE EXCEPTION 'Invalid order action'; END IF;
 SELECT * INTO v_order FROM public.orders WHERE id = _order_id AND restaurant_id = _restaurant_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.table_sessions WHERE id = v_order.table_session_id AND status = 'active') THEN RAISE EXCEPTION 'This table is closed; its orders cannot be changed'; END IF;
 IF _action = 'restored' THEN
  IF v_order.approval_status NOT IN ('unavailable','cancelled') THEN RAISE EXCEPTION 'Only rejected or cancelled orders can be restored'; END IF;
  v_next := 'pending'; v_event := 'restored';
 ELSIF _action IN ('unavailable','cancelled') THEN
  IF v_order.approval_status IN ('unavailable','cancelled') THEN RAISE EXCEPTION 'Order is already cancelled'; END IF;
  v_next := 'unavailable'; v_event := CASE WHEN v_order.approval_status = 'accepted' THEN 'cancelled' ELSE 'rejected' END;
 ELSE
  IF v_order.approval_status IN ('unavailable','cancelled') THEN RAISE EXCEPTION 'Restore this order before approving or serving it'; END IF;
  IF _action = 'served_ready' AND (v_order.approval_status <> 'accepted' OR NOT EXISTS (SELECT 1 FROM public.order_items WHERE order_id = _order_id AND status = 'ready')) THEN RAISE EXCEPTION 'No accepted ready dishes to serve'; END IF;
  v_next := CASE WHEN _action = 'delayed' THEN 'delayed' ELSE 'accepted' END;
  v_event := CASE WHEN _action = 'served_ready' THEN 'served' ELSE _action END;
 END IF;
 UPDATE public.orders SET approval_status = v_next, status_note = NULLIF(_note, '') WHERE id = _order_id;
 IF _action IN ('queued','preparing','ready','served') THEN UPDATE public.order_items SET status = _action::public.item_status WHERE order_id = _order_id AND restaurant_id = _restaurant_id; END IF;
 IF _action = 'served_ready' THEN UPDATE public.order_items SET status = 'served' WHERE order_id = _order_id AND restaurant_id = _restaurant_id AND status = 'ready'; END IF;
 SELECT COALESCE(NULLIF(full_name,''),email,'Staff') INTO v_actor FROM public.profiles WHERE id = auth.uid();
 INSERT INTO public.order_events(restaurant_id,order_id,status,previous_status,note,actor_user_id,actor_label) VALUES(_restaurant_id,_order_id,v_event,v_order.approval_status,NULLIF(_note,''),auth.uid(),COALESCE(v_actor,'Staff'));
END; $$;
REVOKE ALL ON FUNCTION public.apply_order_action(uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_order_action(uuid,uuid,text,text) TO authenticated;