REVOKE ALL ON FUNCTION public.claim_platform_owner() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_last_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.role::text = 'owner' AND NEW.restaurant_id = OLD.restaurant_id THEN
    RETURN NEW;
  END IF;

  -- Serialise owner changes per restaurant; a missing row means the restaurant itself is being deleted.
  PERFORM 1 FROM public.restaurants WHERE id = OLD.restaurant_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  -- The owner's account itself is being deleted.
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id = OLD.user_id) THEN
    RETURN OLD;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.staff_users
    WHERE restaurant_id = OLD.restaurant_id AND role::text = 'owner' AND id <> OLD.id
  ) THEN
    RAISE EXCEPTION 'A restaurant must keep at least one owner' USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_last_owner() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS staff_users_guard_last_owner ON public.staff_users;
CREATE TRIGGER staff_users_guard_last_owner
  BEFORE DELETE OR UPDATE ON public.staff_users
  FOR EACH ROW
  WHEN (OLD.role::text = 'owner')
  EXECUTE FUNCTION public.guard_last_owner();