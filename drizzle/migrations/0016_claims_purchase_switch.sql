INSERT INTO public.admin_settings (setting_key, setting_value, description)
VALUES ('claims_purchase_enabled', 'false'::jsonb, 'When true, create-checkout-session may open a Claims checkout. Default false (Claims are earned-only, ruling 2026-12-05).')
ON CONFLICT (setting_key) DO NOTHING;