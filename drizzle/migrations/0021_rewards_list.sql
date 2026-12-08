-- 0021_rewards_list: the /rewards list read, and one copy fix.
-- No table, column, policy, balance or claim change.

-- a. The rewards list. SECURITY INVOKER: the caller's row security still applies,
--    so a rehearsal reward and a hidden brand are filtered twice (here and by policy).
--    No contributor, payout, dollar_value or floor_usd_amount fields.
CREATE OR REPLACE FUNCTION public.get_rewards_list()
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', r.id,
    'title', r.title,
    'category', r.category,
    'image_url', r.image_url,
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
$$;

REVOKE ALL ON FUNCTION public.get_rewards_list() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rewards_list() TO anon, authenticated, service_role;

-- b. Kroma Super Ramen: the description loses one sentence (108 -> 69 characters).
UPDATE public.rewards
   SET description = replace(description, ' From Lisa Odenweller''s wellness lineup.', '')
 WHERE title = 'Kroma · Super Ramen';