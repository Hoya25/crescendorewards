-- 0022: Rad, the first joined brand. Backward compatible: additive only.

-- Part 1: one optional reward field. 'contain' keeps the picture whole on its mat; 'cover' fills the frame.
ALTER TABLE public.rewards
  ADD COLUMN image_fit text NOT NULL DEFAULT 'contain'
  CONSTRAINT rewards_image_fit_check CHECK (image_fit IN ('contain', 'cover'));

-- Part 2: three optional brand fields.
ALTER TABLE public.brands ADD COLUMN image_url text, ADD COLUMN tagline text, ADD COLUMN logo_url text;

-- Part 3: the reward page read also returns image_fit, and the brand's hidden value and logo.
CREATE OR REPLACE FUNCTION public.get_reward_page(p_reward_id uuid)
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
    'image_fit', r.image_fit,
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
      'consent', b.consent,
      'hidden', b.hidden,
      'logo_url', b.logo_url) END,
    'backer_count', (SELECT count(*) FROM public.reward_backing rb WHERE rb.reward_id = r.id)
  )
  FROM public.rewards r
  LEFT JOIN public.brands b ON b.id = r.brand_id
  WHERE r.id = p_reward_id
    AND ((r.is_active AND NOT r.is_rehearsal)
      OR (r.is_rehearsal AND auth.uid() IS NOT NULL AND auth.uid() = ANY (r.rehearsal_user_ids)))
$function$;

-- Part 4: the rewards list read also returns image_fit. Nothing else changes.
CREATE OR REPLACE FUNCTION public.get_rewards_list()
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'id', r.id,
    'title', r.title,
    'category', r.category,
    'image_url', r.image_url,
    'image_fit', r.image_fit,
    'cost', r.cost,
    'claims_required', r.claims_required,
    'status_tier_claims_cost', r.status_tier_claims_cost,
    'stock_quantity', r.stock_quantity,
    'claim_limit', r.claim_limit,
    'total_claims', r.total_claims,
    'min_tier_required', r.min_tier_required,
    'early_access_statuses', to_jsonb(r.early_access_statuses),
    'opens_to_all_at', r.opens_to_all_at,
    'publish_at', r.publish_at,
    'unpublish_at', r.unpublish_at,
    'is_preview', r.is_preview,
    'sponsor_name', r.sponsor_name,
    'credit_kind', r.credit_kind,
    'brand', CASE WHEN b.id IS NULL THEN NULL ELSE jsonb_build_object(
      'name', b.name,
      'slug', b.slug,
      'accent_color', b.accent_color) END
  )
  FROM public.rewards r
  LEFT JOIN public.brands b
    ON b.id = r.brand_id
   AND b.hidden = false
   -- a direct credit names its brand only with that brand's consent (same rule as the reward page)
   AND (r.credit_kind IS DISTINCT FROM 'direct' OR b.consent = true)
  WHERE r.is_active = true
    AND r.is_rehearsal = false
    AND (r.publish_at IS NULL OR r.publish_at <= now())
    AND (r.unpublish_at IS NULL OR r.unpublish_at > now())
  ORDER BY r.display_order NULLS LAST, r.created_at DESC
$function$;

-- Part 5: Rad's row.
INSERT INTO public.brands (slug, name, accent_color, link, tagline, story, logo_url, image_url, consent, hidden)
VALUES ('rad', 'Rad', '#EE4485', 'https://rad.live',
  'Streaming and creator platform.',
  'Rad TV is a streaming service and a creator platform. Creators upload, distribute and earn from their work, and members watch on the screens they already own.',
  'https://yhwcaodofmbusjurawhp.supabase.co/storage/v1/object/public/reward-assets/brands/rad-logo.svg',
  'https://yhwcaodofmbusjurawhp.supabase.co/storage/v1/object/public/reward-assets/brands/rad-image.jpg',
  true, false);

-- Part 6: one Rad reward, in the preview state (shown, not claimable).
-- The five values below are PROVISIONAL (ruled 2026-12-10) and OPEN until ruled again
-- before is_preview is set to false:
--   1. status: none            2. Claims cost: 5        3. quantity: no limit (NULL)
--   4. pass length: not stored 5. delivery: instant_code
INSERT INTO public.rewards (
  title, description, category, brand_id, credit_kind, credit_line, story, image_url, image_fit,
  min_tier_required, cost, claims_required, stock_quantity, delivery_method,
  is_active, is_preview, is_rehearsal, reward_origin)
VALUES (
  'Rad Premium Pass',
  'Premium streaming on Rad TV, on your TV, phone, console and headset.',
  'subscriptions',
  (SELECT id FROM public.brands WHERE slug = 'rad'),
  'direct', NULL, NULL,
  'https://yhwcaodofmbusjurawhp.supabase.co/storage/v1/object/public/reward-assets/rewards/rad-premium-pass.png',
  'cover',
  NULL, 5, 5, NULL, 'instant_code',
  true, true, false, 'admin_manual');