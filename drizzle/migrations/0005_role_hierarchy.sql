CREATE OR REPLACE FUNCTION public.has_restaurant_role(_uid uuid, _restaurant_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.staff_users
    WHERE user_id = _uid AND restaurant_id = _restaurant_id
      AND (role = _role OR role::text = 'owner')
  ) OR public.is_platform_admin(_uid);
$$;

CREATE OR REPLACE FUNCTION public.can_assign_role(_uid uuid, _restaurant_id uuid, _role text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.is_platform_admin(_uid)
    OR EXISTS (SELECT 1 FROM public.staff_users WHERE user_id = _uid AND restaurant_id = _restaurant_id AND role::text = 'owner')
    OR (_role IN ('waiter','kitchen','cashier') AND EXISTS (
          SELECT 1 FROM public.staff_users WHERE user_id = _uid AND restaurant_id = _restaurant_id AND role::text = 'manager'));
$$;

REVOKE EXECUTE ON FUNCTION public.can_assign_role(uuid, uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.can_assign_role(uuid, uuid, text) TO authenticated;

DROP POLICY IF EXISTS "manager writes staff" ON public.staff_users;
CREATE POLICY "assign permitted roles" ON public.staff_users FOR INSERT TO authenticated
  WITH CHECK (public.can_assign_role(auth.uid(), restaurant_id, role::text));
CREATE POLICY "update permitted roles" ON public.staff_users FOR UPDATE TO authenticated
  USING (public.can_assign_role(auth.uid(), restaurant_id, role::text))
  WITH CHECK (public.can_assign_role(auth.uid(), restaurant_id, role::text));
CREATE POLICY "remove permitted roles" ON public.staff_users FOR DELETE TO authenticated
  USING (public.can_assign_role(auth.uid(), restaurant_id, role::text));