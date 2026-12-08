-- 0020_reward_page: the reward page /rewards/:id and its data (rebuild slice A).
-- No stored balance is read or written here.

-- ─────────────────────────────────────────────────────────────────────────
-- 1a. Replace the brands table: one brand record for the reward page.
--     Before: 9 rows, all inactive; rewards.brand_id set on 0 rewards.
-- ─────────────────────────────────────────────────────────────────────────
ALTER TABLE public.rewards DROP CONSTRAINT rewards_brand_id_fkey;
DROP TABLE public.brands;

CREATE TABLE public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL,
  accent_color text CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  link text CHECK (link ~ '^https://'),
  story text,
  consent boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now());

GRANT SELECT ON public.brands TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.brands TO authenticated;
GRANT ALL ON public.brands TO service_role;

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view visible brands" ON public.brands
  FOR SELECT USING (hidden = false);

CREATE POLICY "Admins manage brands" ON public.brands
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_brands_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.rewards ADD CONSTRAINT rewards_brand_id_fkey
  FOREIGN KEY (brand_id) REFERENCES public.brands(id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────
-- 1b. New columns on rewards.
-- ─────────────────────────────────────────────────────────────────────────
ALTER TABLE public.rewards
  ADD COLUMN credit_kind text CHECK (credit_kind IN ('everyday', 'official', 'direct')),
  ADD COLUMN credit_line text,
  ADD COLUMN story text,
  ADD COLUMN early_access_statuses text[] NOT NULL DEFAULT '{}'
    CHECK (early_access_statuses <@ ARRAY['bronze', 'silver', 'gold', 'platinum', 'diamond']::text[]),
  ADD COLUMN opens_to_all_at timestamptz,
  ADD COLUMN is_rehearsal boolean NOT NULL DEFAULT false,
  ADD COLUMN rehearsal_user_ids uuid[] NOT NULL DEFAULT '{}';

-- ─────────────────────────────────────────────────────────────────────────
-- 1c. Rehearsal rewards are hidden from every client read and every list.
-- ─────────────────────────────────────────────────────────────────────────
DROP POLICY "Anyone can view active rewards" ON public.rewards;
CREATE POLICY "Anyone can view active rewards" ON public.rewards
  FOR SELECT USING (is_active = true AND is_rehearsal = false);   -- CHANGED: AND is_rehearsal = false

-- backing_public: live definition, one condition added. Other properties untouched (S1 is separate).
CREATE OR REPLACE VIEW public.backing_public AS
 SELECT r.id AS reward_id,
    COALESCE(b.n, 0::bigint)::integer AS backer_count,
    (EXISTS ( SELECT 1
           FROM pick_cycle_candidates c
             JOIN pick_cycles pc ON pc.id = c.cycle_id
          WHERE c.reward_id = r.id AND pc.status = 'open'::text)) AS in_running
   FROM rewards r
     LEFT JOIN ( SELECT reward_backing.reward_id,
            count(*) AS n
           FROM reward_backing
          GROUP BY reward_backing.reward_id) b ON b.reward_id = r.id
  WHERE r.is_active = true AND r.is_rehearsal = false;            -- CHANGED: AND r.is_rehearsal = false

-- get_public_stats: live definition; three lines changed.
CREATE OR REPLACE FUNCTION public.get_public_stats()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result JSON;
BEGIN
  SELECT json_build_object(
    'total_rewards', (SELECT COUNT(*) FROM rewards WHERE is_active = true AND is_rehearsal = false),   -- CHANGED
    'total_brands', (SELECT COUNT(*) FROM brands WHERE hidden = false),                                -- CHANGED: the new brands table has no is_active
    'total_members', (SELECT COUNT(*) FROM profiles p WHERE NOT public.is_fixture_member(p.id)),
    'total_claims', (SELECT COUNT(*) FROM rewards_claims c WHERE NOT public.is_fixture_member(c.user_id)),
    'total_rewards_value', (SELECT COALESCE(SUM(cost), 0) FROM rewards WHERE is_active = true AND is_rehearsal = false)   -- CHANGED
  ) INTO result;

  RETURN result;
END;
$function$;

-- back_reward: live definition; a rehearsal reward is refused.
CREATE OR REPLACE FUNCTION public.back_reward(p_reward_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_tier text; v_weight numeric;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in to back rewards'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rewards WHERE id = p_reward_id AND is_active AND NOT is_rehearsal) THEN   -- CHANGED: AND NOT is_rehearsal
    RAISE EXCEPTION 'Reward not available';
  END IF;
  v_tier := public.current_member_tier();
  SELECT backing_weight INTO v_weight FROM public.tier_benefits WHERE tier_name = v_tier;
  IF v_tier IS NULL OR v_weight IS NULL THEN RAISE EXCEPTION 'Reach Bronze to back rewards'; END IF;
  INSERT INTO public.reward_backing (user_id, reward_id, tier_at_backing, weight_at_backing, participation_factor)
  VALUES (v_uid, p_reward_id, v_tier, v_weight, 1.0)
  ON CONFLICT (user_id, reward_id) DO NOTHING;
  RETURN jsonb_build_object('backed', true, 'tier', v_tier, 'weight', v_weight);
END $function$;

-- get_member_reward_price: live definition; a rehearsal reward is "not found".
CREATE OR REPLACE FUNCTION public.get_member_reward_price(p_reward_id uuid, p_member_tier text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_reward rewards;
  v_base_price integer;
  v_tier_price integer;
  v_is_free boolean;
  v_discount_percent integer;
BEGIN
  SELECT * INTO v_reward FROM rewards WHERE id = p_reward_id AND is_rehearsal = false;   -- CHANGED: AND is_rehearsal = false
  
  IF v_reward IS NULL THEN
    RETURN jsonb_build_object('error', 'Reward not found');
  END IF;
  
  v_base_price := v_reward.cost;
  
  -- Check tier-specific pricing from status_tier_claims_cost
  IF v_reward.status_tier_claims_cost IS NOT NULL AND v_reward.status_tier_claims_cost ? p_member_tier THEN
    v_tier_price := (v_reward.status_tier_claims_cost ->> p_member_tier)::integer;
  ELSE
    v_tier_price := v_base_price;
  END IF;
  
  v_is_free := (v_tier_price = 0);
  v_discount_percent := CASE WHEN v_base_price > 0 
    THEN ROUND((1 - (v_tier_price::numeric / v_base_price)) * 100)
    ELSE 0 END;
  
  RETURN jsonb_build_object(
    'base_price', v_base_price,
    'your_price', v_tier_price,
    'is_free', v_is_free,
    'discount_percent', v_discount_percent,
    'contribution_model', v_reward.contribution_model,
    'is_sponsored', v_reward.is_sponsored
  );
END;
$function$;

-- my_ally_path_status: live definition; a rehearsal reward never counts as listed.
CREATE OR REPLACE FUNCTION public.my_ally_path_status()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH s AS (
    SELECT sp.id FROM public.sponsors sp
    JOIN public.unified_profiles up ON up.id = sp.user_id
    WHERE up.auth_user_id = auth.uid() LIMIT 1
  )
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM s) THEN NULL
    WHEN EXISTS (SELECT 1 FROM public.rewards r, s WHERE r.linked_sponsor_id = s.id AND r.is_active AND NOT r.is_rehearsal) THEN 'listed'   -- CHANGED: AND NOT r.is_rehearsal
    WHEN EXISTS (SELECT 1 FROM public.reward_submissions rs, s WHERE rs.sponsor_id = s.id) THEN 'submitted'
    ELSE 'applied' END
$function$;

-- get_wishlist_analytics: live definition; rehearsal rewards are left out.
CREATE OR REPLACE FUNCTION public.get_wishlist_analytics()
 RETURNS TABLE(reward_id uuid, reward_title text, reward_cost integer, reward_image text, reward_category text, wishlist_count bigint, recent_adds bigint, avg_days_on_wishlist numeric, is_trending boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    r.id as reward_id,
    r.title as reward_title,
    r.cost as reward_cost,
    r.image_url as reward_image,
    r.category as reward_category,
    COUNT(w.id) as wishlist_count,
    COUNT(w.id) FILTER (WHERE w.created_at >= NOW() - INTERVAL '7 days') as recent_adds,
    ROUND(AVG(EXTRACT(EPOCH FROM (NOW() - w.created_at)) / 86400), 1) as avg_days_on_wishlist,
    (COUNT(w.id) FILTER (WHERE w.created_at >= NOW() - INTERVAL '7 days') > 2) as is_trending
  FROM rewards r
  LEFT JOIN reward_wishlists w
    ON w.reward_id = r.id
   AND NOT public.is_fixture_member(w.user_id)
  WHERE r.is_active = true AND r.is_rehearsal = false   -- CHANGED: AND r.is_rehearsal = false
  GROUP BY r.id, r.title, r.cost, r.image_url, r.category
  HAVING COUNT(w.id) > 0
  ORDER BY wishlist_count DESC, recent_adds DESC;
END;
$function$;

-- get_pick_cycles_public: live definition; rehearsal rewards are never listed as candidates.
CREATE OR REPLACE FUNCTION public.get_pick_cycles_public()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', pc.id, 'kind', pc.kind, 'cycle_month', pc.cycle_month, 'envelope_claims', pc.envelope_claims,
    'status', pc.status, 'winner_reward_id', pc.winner_reward_id,
    'candidates', COALESCE((SELECT jsonb_agg(jsonb_build_object('reward_id', r.id, 'title', r.title, 'image_url', r.image_url) ORDER BY c.created_at)
                   FROM public.pick_cycle_candidates c JOIN public.rewards r ON r.id = c.reward_id WHERE c.cycle_id = pc.id AND r.is_rehearsal = false), '[]'::jsonb)   -- CHANGED: AND r.is_rehearsal = false
  ) ORDER BY pc.cycle_month DESC), '[]'::jsonb)
  FROM public.pick_cycles pc WHERE pc.status IN ('open','decided')
$function$;

-- get_user_wishlist: live definition; rehearsal rewards are left out of both lists.
CREATE OR REPLACE FUNCTION public.get_user_wishlist(p_user_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(wishlist_id uuid, user_id uuid, user_email text, user_name text, reward_id uuid, reward_title text, reward_cost integer, reward_image text, reward_category text, notes text, added_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_user_id IS NULL THEN
    IF NOT public.is_current_user_admin() THEN
      RAISE EXCEPTION 'Unauthorized: Admin access required';
    END IF;

    RETURN QUERY
    SELECT w.id, w.user_id, p.email, p.full_name, w.reward_id, r.title, r.cost,
           r.image_url, r.category, w.notes, w.created_at
    FROM reward_wishlists w
    JOIN profiles p ON p.id = w.user_id
    JOIN rewards r ON r.id = w.reward_id
    WHERE r.is_rehearsal = false   -- CHANGED: AND is_rehearsal = false
    ORDER BY p.full_name, w.created_at DESC;
  ELSE
    IF NOT public.is_self_or_admin(p_user_id) THEN
      RAISE EXCEPTION 'Unauthorized';
    END IF;

    RETURN QUERY
    SELECT w.id, w.user_id, p.email, p.full_name, w.reward_id, r.title, r.cost,
           r.image_url, r.category, w.notes, w.created_at
    FROM reward_wishlists w
    JOIN profiles p ON p.id = w.user_id
    JOIN rewards r ON r.id = w.reward_id
    WHERE w.user_id = p_user_id AND r.is_rehearsal = false   -- CHANGED: AND r.is_rehearsal = false
    ORDER BY w.created_at DESC;
  END IF;
END;
$function$;

-- ─────────────────────────────────────────────────────────────────────────
-- 1d. One page read. Null unless the caller may see the reward.
--     No contributor, payout, dollar_value or floor_usd_amount fields.
-- ─────────────────────────────────────────────────────────────────────────
CREATE FUNCTION public.get_reward_page(p_reward_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'id', r.id,
    'title', r.title,
    'description', r.description,
    'category', r.category,
    'image_url', r.image_url,
    'cost', r.cost,
    'claims_required', r.claims_required,
    'status_tier_claims_cost', r.status_tier_claims_cost,
    'stock_quantity', r.stock_quantity,
    'min_tier_required', r.min_tier_required,
    'is_preview', r.is_preview,
    'sponsor_name', r.sponsor_name,
    'delivery_method', r.delivery_method,
    'required_user_data', r.required_user_data,
    'delivery_instructions', r.delivery_instructions,
    'credit_kind', r.credit_kind,
    'credit_line', r.credit_line,
    'story', r.story,
    'early_access_statuses', to_jsonb(r.early_access_statuses),
    'opens_to_all_at', r.opens_to_all_at,
    'publish_at', r.publish_at,
    'unpublish_at', r.unpublish_at,
    'is_rehearsal', r.is_rehearsal,
    'brand', CASE WHEN b.id IS NULL THEN NULL ELSE jsonb_build_object(
      'name', b.name,
      'slug', b.slug,
      'accent_color', b.accent_color,
      'link', b.link,
      'story', b.story,
      'consent', b.consent) END,
    'backer_count', (SELECT count(*) FROM public.reward_backing rb WHERE rb.reward_id = r.id)
  )
  FROM public.rewards r
  LEFT JOIN public.brands b ON b.id = r.brand_id
  WHERE r.id = p_reward_id
    AND ((r.is_active AND NOT r.is_rehearsal)
      OR (r.is_rehearsal AND auth.uid() IS NOT NULL AND auth.uid() = ANY (r.rehearsal_user_ids)))
$function$;

REVOKE ALL ON FUNCTION public.get_reward_page(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_reward_page(uuid) TO anon, authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────
-- 1e. Seed rows.
-- ─────────────────────────────────────────────────────────────────────────
INSERT INTO public.brands (slug, name, accent_color, link, story, consent, hidden) VALUES
  ('nctr-alliance', 'NCTR Alliance', NULL, NULL, NULL, true, false),
  ('rehearsal-brand', 'Rehearsal Brand', '#7A8FA6', 'https://nctr.live', 'A hidden brand for private rehearsal.', true, true);

-- The three live NCTR merch rewards. No other existing reward changes.
UPDATE public.rewards
   SET brand_id = (SELECT id FROM public.brands WHERE slug = 'nctr-alliance'),
       credit_kind = 'official'
 WHERE is_active = true
   AND title IN ('NCTR Snapback', 'NCTR Beanie', 'NCTR Hoodie');

DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.rewards
   WHERE credit_kind = 'official'
     AND brand_id = (SELECT id FROM public.brands WHERE slug = 'nctr-alliance');
  IF n <> 3 THEN
    RAISE EXCEPTION 'Expected exactly 3 live NCTR merch rewards to be credited, found %', n;
  END IF;
END $$;

-- Ruling E: the Hoodie description. Only this one row; checked to be exactly one.
UPDATE public.rewards
   SET description = 'NCTR Hoodie. Embroidered logo. Wear it like you mean it.'
 WHERE id = '1ee71545-c69d-4600-9185-6016b3f9640a' AND title = 'NCTR Hoodie';

-- One rehearsal reward, visible to the test account only.
INSERT INTO public.rewards (
  title, description, category, image_url,
  cost, claims_required, stock_quantity, claim_limit,
  is_active, is_preview, is_rehearsal, rehearsal_user_ids,
  reward_origin, delivery_method, min_tier_required,
  brand_id, credit_kind, credit_line, story)
VALUES (
  'Rehearsal reward', 'A private test reward. Only the test account can see it.', 'experiences', NULL,
  0, 0, 1, NULL,
  true, false, true, '{34d8d14a-6991-442c-8ab3-67029856d83b}',
  'admin_manual', 'manual', NULL,
  (SELECT id FROM public.brands WHERE slug = 'rehearsal-brand'), 'direct',
  'Set up to rehearse the reward page before a real brand is added.',
  'This reward exists so the page can be checked end to end in private.');

-- ─────────────────────────────────────────────────────────────────────────
-- 1f. Old sponsor columns on rewards: none dropped in this slice.
--     Each of the twelve still has a reader after this change (see report).
-- ─────────────────────────────────────────────────────────────────────────
