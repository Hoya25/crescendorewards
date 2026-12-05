import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

serve(async (req) => {
  // Handle CORS preflight
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;
  
  const corsHeaders = getCorsHeaders(req);

  // Claims sales switch: fail closed unless admin_settings.claims_purchase_enabled is exactly JSON true.
  let salesEnabled = false;
  try {
    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );
    const { data: switchRow, error: switchError } = await adminClient
      .from('admin_settings')
      .select('setting_value')
      .eq('setting_key', 'claims_purchase_enabled')
      .maybeSingle();
    salesEnabled = !switchError && switchRow?.setting_value === true;
  } catch (_e) {
    salesEnabled = false;
  }
  if (!salesEnabled) {
    console.log("create-checkout-session refused: claims_sales_off");
    return new Response(JSON.stringify({ error: "claims_sales_off" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 403,
    });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data } = await supabaseClient.auth.getUser(token);
    const user = data.user;
    
    if (!user?.email) {
      throw new Error("User not authenticated or email not available");
    }

    const { priceId, packageId, successUrl, cancelUrl, customAmount, customClaims } = await req.json();
    
    // Either priceId (for predefined packages) or customAmount (for custom purchases) is required
    if (!priceId && !customAmount) {
      throw new Error("Price ID or custom amount is required");
    }

    // Fetch price floor setting from database
    let priceFloor = 4; // Default $4 per claim
    try {
      const { data: settingData } = await supabaseClient
        .from('admin_settings')
        .select('setting_value')
        .eq('setting_key', 'claim_price_floor')
        .single();
      
      if (settingData?.setting_value) {
        const value = typeof settingData.setting_value === 'string'
          ? parseFloat(settingData.setting_value.replace(/"/g, ''))
          : Number(settingData.setting_value);
        if (!isNaN(value) && value > 0) {
          priceFloor = value;
        }
      }
    } catch (e) {
      console.log('Using default price floor:', priceFloor);
    }

    const origin = req.headers.get("origin") || "https://crescendo-nctr-live.lovable.app";

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    // Check if customer exists
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    let customerId;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
    }

    // Build line items based on whether it's a predefined package or custom amount
    let lineItems;
    let metadata;

    if (customAmount && customClaims) {
      // Validate price floor for custom purchases
      const minRequiredAmount = customClaims * priceFloor;
      if (customAmount < minRequiredAmount) {
        throw new Error(`Price floor violation: $${customAmount} is below minimum $${minRequiredAmount} for ${customClaims} claims (floor: $${priceFloor}/claim)`);
      }

      // Custom amount purchase using price_data
      lineItems = [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `Custom Pack - ${customClaims} Claims`,
              description: `${customClaims} Claim Passes + ${customAmount * 3} Bonus NCTR (360LOCK)`,
            },
            unit_amount: customAmount * 100, // Convert dollars to cents
          },
          quantity: 1,
        },
      ];
      metadata = {
        user_id: user.id,
        package_id: 'custom',
        custom_amount: customAmount.toString(),
        custom_claims: customClaims.toString(),
        price_floor: priceFloor.toString(),
      };
    } else {
      // Predefined package
      lineItems = [
        {
          price: priceId,
          quantity: 1,
        },
      ];
      metadata = {
        user_id: user.id,
        package_id: packageId,
      };
    }

    // Create checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      payment_method_types: ['card'],
      line_items: lineItems,
      mode: "payment",
      success_url: successUrl || `${origin}/?payment=success`,
      cancel_url: cancelUrl || `${origin}/?payment=canceled`,
      metadata,
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("Error creating checkout session:", error);
    const errorMessage = error instanceof Error ? error.message : "An error occurred";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
