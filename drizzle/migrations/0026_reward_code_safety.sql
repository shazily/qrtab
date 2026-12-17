CREATE TABLE public.reward_claim_limits (
 table_id uuid PRIMARY KEY REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
 window_start timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0
);
GRANT ALL ON public.reward_claim_limits TO service_role;
ALTER TABLE public.reward_claim_limits ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.issue_review_reward(_restaurant_id uuid, _table_id uuid, _user_id uuid, _label text, _channel text, _code text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r public.restaurants; t public.restaurant_tables; dish public.menu_items; cfg jsonb; issued bigint; expiry timestamptz;
BEGIN
 SELECT * INTO r FROM public.restaurants WHERE id = _restaurant_id FOR UPDATE;
 IF NOT FOUND OR NOT public.is_restaurant_staff(_user_id, _restaurant_id) THEN RAISE EXCEPTION 'Only this restaurant team can issue codes'; END IF;
 cfg := r.review_reward;
 IF coalesce((cfg->>'enabled')::boolean, false) = false THEN RAISE EXCEPTION 'Review rewards are switched off'; END IF;
 IF NOT coalesce(cfg->'channels', '[]'::jsonb) ? _channel THEN RAISE EXCEPTION 'That channel is not part of this reward'; END IF;
 SELECT * INTO t FROM public.restaurant_tables WHERE id = _table_id AND restaurant_id = _restaurant_id AND NOT is_service_station;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose a table from this restaurant'; END IF;
 SELECT * INTO dish FROM public.menu_items WHERE id = (cfg->>'itemId')::uuid AND restaurant_id = _restaurant_id AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an available dish as the reward'; END IF;
 SELECT count(*) INTO issued FROM public.reward_codes WHERE restaurant_id = _restaurant_id AND created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Dubai') AT TIME ZONE 'Asia/Dubai';
 IF issued >= coalesce((cfg->>'maxPerDay')::integer, 20) THEN RAISE EXCEPTION 'Today reward code limit is reached'; END IF;
 IF EXISTS (SELECT 1 FROM public.reward_codes WHERE table_id = _table_id AND code = _code) THEN RETURN jsonb_build_object('collision',true); END IF;
 expiry := now() + make_interval(mins => coalesce((cfg->>'codeMinutes')::integer, 15));
 UPDATE public.reward_codes SET expires_at = now() WHERE table_id = _table_id AND redeemed_at IS NULL AND expires_at > now();
 INSERT INTO public.reward_codes (restaurant_id, table_id, code, channel, menu_item_id, reward_title, issued_by, issued_label, expires_at)
 VALUES (_restaurant_id, _table_id, _code, _channel, dish.id, dish.name, _user_id, _label, expiry);
 RETURN jsonb_build_object('code',_code,'expiresAt',expiry,'table',t.table_number,'title',dish.name);
END; $$;
REVOKE EXECUTE ON FUNCTION public.issue_review_reward(uuid,uuid,uuid,text,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.issue_review_reward(uuid,uuid,uuid,text,text,text) TO service_role;
CREATE FUNCTION public.claim_review_reward(_restaurant_id uuid, _table_id uuid, _code text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE gate public.reward_claim_limits; receipt public.reward_codes;
BEGIN
 INSERT INTO public.reward_claim_limits (table_id) VALUES (_table_id) ON CONFLICT DO NOTHING;
 SELECT * INTO gate FROM public.reward_claim_limits WHERE table_id = _table_id FOR UPDATE;
 IF gate.window_start <= now() - interval '15 minutes' THEN
  UPDATE public.reward_claim_limits SET attempts = 0, window_start = now() WHERE table_id = _table_id;
  gate.attempts := 0;
 END IF;
 IF gate.attempts >= 5 THEN RETURN jsonb_build_object('ok',false,'message','Too many incorrect codes. Please wait 15 minutes or ask your waiter for help.'); END IF;
 UPDATE public.reward_codes SET redeemed_at = now() WHERE restaurant_id = _restaurant_id AND table_id = _table_id AND code = _code AND redeemed_at IS NULL AND expires_at > now() RETURNING * INTO receipt;
 IF NOT FOUND THEN
  UPDATE public.reward_claim_limits SET attempts = attempts + 1 WHERE table_id = _table_id;
  RETURN jsonb_build_object('ok',false,'message','That code is not valid for this table or has expired. Ask your waiter for a new one.');
 END IF;
 UPDATE public.reward_claim_limits SET attempts = 0 WHERE table_id = _table_id;
 RETURN jsonb_build_object('ok',true,'receiptId',receipt.id,'title',receipt.reward_title,'redeemedAt',receipt.redeemed_at);
END; $$;
REVOKE EXECUTE ON FUNCTION public.claim_review_reward(uuid,uuid,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_review_reward(uuid,uuid,text) TO service_role;