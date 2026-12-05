import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
import { pushToGodview } from "../_shared/push-to-godview.ts";
import { getAuthUserId, isAdminUser, isInternalCaller, safeText, unauthorized } from "../_shared/auth.ts";
import { MEMBER_FROM, ADMIN_FROM, REPLY_TO, MEMBER_FOOTER_HTML } from "../_shared/emailSender.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

interface SubmissionNotificationRequest {
  submissionId: string;
  userId: string;
  rewardTitle: string;
  status: "pending" | "approved" | "rejected" | "needs_changes";
  rejectionReason?: string;
  adminNotes?: string;
  rewardId?: string; // For approved submissions
  category?: string;
}

const STATUS_CONFIG: Record<string, { emoji: string; subject: string; headline: string; message: string; color: string; cta?: { text: string; url: string } }> = {
  pending: {
    emoji: "",
    subject: "Submission Received",
    headline: "Submission Received!",
    message: "We've received your reward submission and it's now in our review queue.",
    color: "#f59e0b",
    cta: { text: "View My Submissions", url: "https://crescendo-nctr-live.lovable.app/my-submissions" }
  },
  approved: {
    emoji: "",
    subject: "Submission Approved!",
    headline: "Congratulations!",
    message: "Your reward submission has been approved and is now live in the marketplace! Members can now claim your reward.",
    color: "#10b981",
    cta: { text: "View in Marketplace", url: "https://crescendo-nctr-live.lovable.app/rewards" }
  },
  rejected: {
    emoji: "",
    subject: "Submission Needs Work",
    headline: "Submission Declined",
    message: "Your reward submission was not approved. You can resubmit with changes.",
    color: "#ef4444",
    cta: { text: "Edit and resubmit", url: "https://crescendo-nctr-live.lovable.app/my-submissions" }
  },
  needs_changes: {
    emoji: "",
    subject: "Changes Requested",
    headline: "Almost There!",
    message: "Your submission is close, but our team has requested a few changes before it can be approved.",
    color: "#f59e0b",
    cta: { text: "Make Changes", url: "https://crescendo-nctr-live.lovable.app/my-submissions" }
  },
};

serve(async (req: Request): Promise<Response> => {
  const corsHeaders = getCorsHeaders(req);
  
  const preflightResponse = handleCorsPreflightRequest(req);
  if (preflightResponse) return preflightResponse;

  try {
    const body: SubmissionNotificationRequest = await req.json();
    const { submissionId, status, rejectionReason, rewardId } = body;

    if (!submissionId || !status) {
      return new Response(
        JSON.stringify({ error: "submissionId and status are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Recipient and reward details are read from the submission row — never from
    // the request body — so a caller cannot pick who gets emailed or what it says.
    const { data: submission, error: submissionError } = await supabaseClient
      .from("reward_submissions")
      .select("id, user_id, title, category, change_request_reason, rejection_reason")
      .eq("id", submissionId)
      .maybeSingle();

    if (submissionError || !submission) {
      return new Response(
        JSON.stringify({ error: "Submission not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userId = submission.user_id as string;
    const rewardTitle = (submission.title as string) || "Your submission";
    const category = (submission.category as string) || undefined;
    // Reasons come from the recorded columns, never admin_notes (internal text such as reward ids).
    const changeReason = (submission.change_request_reason as string) || undefined;
    const declineReason = (submission.rejection_reason as string) || rejectionReason || undefined;

    // Authorization: internal callers pass through; the contributor may only
    // trigger their own "submission received" email; status decisions are admin-only.
    if (!isInternalCaller(req)) {
      const callerId = await getAuthUserId(req);
      if (!callerId) return unauthorized(corsHeaders);

      const callerIsAdmin = await isAdminUser(callerId);
      const callerIsOwner = callerId === userId;

      if (status === "pending") {
        if (!callerIsOwner && !callerIsAdmin) return unauthorized(corsHeaders);
      } else if (!callerIsAdmin) {
        return unauthorized(corsHeaders);
      }
    }

    console.log("Processing submission notification:", { submissionId, userId, status });

    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("email, full_name")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.email) {
      console.error("Could not find user email:", profileError);
      return new Response(
        JSON.stringify({ error: "User email not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userName = profile.full_name || "Crescendo Contributor";
    const statusConfig = STATUS_CONFIG[status] || STATUS_CONFIG.pending;

    // Build rejection details HTML if applicable
    let rejectionDetailsHtml = "";
    if (status === "rejected" && declineReason) {
      rejectionDetailsHtml = `
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
          <h3 style="margin: 0 0 12px 0; font-size: 16px; color: #dc2626;">Why it was declined</h3>
          <p style="margin: 0; color: #7f1d1d; font-size: 14px;">${safeText(declineReason, 2000)}</p>
        </div>
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
          <h3 style="margin: 0 0 12px 0; font-size: 16px; color: #16a34a;">How to Resubmit</h3>
          <ol style="margin: 0; padding-left: 20px; color: #166534; font-size: 14px;">
            <li style="margin-bottom: 8px;">Go to My Submissions</li>
            <li style="margin-bottom: 8px;">Find the listing</li>
            <li style="margin-bottom: 8px;">Choose "Edit and resubmit"</li>
            <li style="margin-bottom: 8px;">Make your changes</li>
            <li>Choose "Resubmit"</li>
          </ol>
        </div>
      `;
    }

    // Build approval details HTML if applicable
    let approvalDetailsHtml = "";
    if (status === "approved" && rewardId) {
      approvalDetailsHtml = `
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
          <h3 style="margin: 0 0 12px 0; font-size: 16px; color: #16a34a;">What's Next?</h3>
          <ul style="margin: 0; padding-left: 20px; color: #166534; font-size: 14px;">
            <li style="margin-bottom: 8px;">Your reward is now visible in the marketplace</li>
            <li style="margin-bottom: 8px;">Members can claim it using their claims balance</li>
            <li>You'll be notified when someone claims your reward</li>
          </ul>
        </div>
      `;
    }

    // Submitter emails are off: the sender is Resend's test address, which only delivers to the Resend account owner.
    const SEND_SUBMITTER_EMAIL = false;
    if (!SEND_SUBMITTER_EMAIL) {
      console.log("submitter email skipped: sender not verified", { submissionId });
    } else {
    const emailResponse = await resend.emails.send({
      from: MEMBER_FROM,
      reply_to: REPLY_TO,
      to: [profile.email],
      subject: `${statusConfig.emoji}${statusConfig.subject} - ${rewardTitle}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5;">
          <div style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <div style="background: linear-gradient(135deg, ${statusConfig.color} 0%, ${statusConfig.color}cc 100%); border-radius: 16px 16px 0 0; padding: 32px; text-align: center;">
              <h1 style="color: white; margin: 0; font-size: 28px; font-weight: 700;">${statusConfig.emoji}${statusConfig.headline}</h1>
            </div>
            
            <div style="background: white; border-radius: 0 0 16px 16px; padding: 32px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
              <p style="font-size: 16px; color: #374151; margin-bottom: 24px;">
                Hi ${safeText(userName, 80)},
              </p>
              
              <p style="font-size: 16px; color: #374151; margin-bottom: 24px;">
                ${statusConfig.message}
              </p>
              
              <div style="background: #f9fafb; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
                <h2 style="margin: 0 0 16px 0; font-size: 18px; color: #111827;">Submission Details</h2>
                
                <div style="display: flex; justify-content: space-between; margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid #e5e7eb;">
                  <span style="color: #6b7280;">Reward Title</span>
                  <span style="color: #111827; font-weight: 600;">${safeText(rewardTitle, 160)}</span>
                </div>
                
                <div style="display: flex; justify-content: space-between;">
                  <span style="color: #6b7280;">Status</span>
                  <span style="color: ${statusConfig.color}; font-weight: 600; text-transform: capitalize;">${status.replace('_', ' ')}</span>
                </div>
              </div>
              
              ${rejectionDetailsHtml}
              ${approvalDetailsHtml}
              
              ${statusConfig.cta ? `
              <div style="text-align: center;">
                <a href="${statusConfig.cta.url}" 
                   style="display: inline-block; background: linear-gradient(135deg, #7c3aed 0%, #a855f7 100%); color: white; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                  ${statusConfig.cta.text}
                </a>
              </div>
              ` : ''}
              
              <p style="font-size: 14px; color: #6b7280; margin-top: 32px; text-align: center;">
                Questions about your submission? Reply to this email and we'll help you out.
              </p>
            </div>
            
            <p style="text-align: center; font-size: 12px; color: #9ca3af; margin-top: 24px;">
              © 2026 Crescendo. All rights reserved.
            </p>
            ${MEMBER_FOOTER_HTML}
          </div>
        </body>
        </html>
      `,
    });

    console.log("Submission notification email sent:", emailResponse);
    }

    let adminSend: { id?: string; error?: unknown; skipped?: string } = { skipped: "not_pending" };

    if (status === "pending") {
      let categoryLabel = category || "Not set";
      if (!category) {
        const { data: sub } = await supabaseClient
          .from("reward_submissions")
          .select("category")
          .eq("id", submissionId)
          .maybeSingle();
        if (sub?.category) categoryLabel = sub.category;
      }

      try {
        const adminEmail = Deno.env.get("ADMIN_EMAIL");
        if (!adminEmail) {
          console.log("ADMIN_EMAIL not set — skipping admin notification");
          adminSend = { skipped: "no_admin_email" };
        } else {
          const adminUrl = "https://crescendo.nctr.live/admin/submissions";
          const contributorLine = `${safeText(userName, 80)} (${safeText(profile.email, 200)})`;

          const adminResp = await resend.emails.send({
            from: ADMIN_FROM,
            reply_to: REPLY_TO,
            to: [adminEmail],
            subject: `New reward submission awaiting review: ${rewardTitle}`,
            html: `
              <!DOCTYPE html>
              <html><body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:#f4f4f5;">
                <div style="max-width:600px;margin:0 auto;padding:40px 20px;">
                  <div style="background:#111827;border-radius:16px 16px 0 0;padding:28px 32px;">
                    <h1 style="color:#E2FF6D;margin:0;font-size:22px;font-weight:700;">New submission awaiting review</h1>
                  </div>
                  <div style="background:white;border-radius:0 0 16px 16px;padding:28px 32px;box-shadow:0 4px 6px rgba(0,0,0,0.08);">
                    <p style="font-size:15px;color:#374151;margin:0 0 20px;">A new reward submission has been received and is pending review.</p>
                    <div style="background:#f9fafb;border-radius:12px;padding:20px;margin-bottom:24px;font-size:14px;color:#111827;">
                      <div style="margin-bottom:10px;"><strong>Reward:</strong> ${safeText(rewardTitle, 160)}</div>
                      <div style="margin-bottom:10px;"><strong>Category:</strong> ${safeText(categoryLabel, 80)}</div>
                      <div style="margin-bottom:10px;"><strong>Contributor:</strong> ${contributorLine}</div>
                      <div><strong>Submission ID:</strong> <code>${submissionId}</code></div>
                    </div>
                    <div style="text-align:center;">
                      <a href="${adminUrl}" style="display:inline-block;background:#111827;color:#E2FF6D;text-decoration:none;padding:14px 32px;border-radius:8px;font-weight:600;font-size:15px;">Review in Admin</a>
                    </div>
                  </div>
                </div>
              </body></html>
            `,
          });
          if (adminResp.error) {
            console.error("Admin submission alert rejected by Resend:", { submissionId, error: adminResp.error });
            adminSend = { error: adminResp.error };
          } else {
            console.log("Admin submission notification sent:", { submissionId, id: adminResp.data?.id });
            adminSend = { id: adminResp.data?.id };
          }
        }
      } catch (e) {
        console.error("Admin notification failed (non-fatal):", e);
        adminSend = { error: String(e) };
      }

      try {
        pushToGodview("submission_created", {
          submission_id: submissionId,
          reward_title: rewardTitle,
          category: categoryLabel,
          contributor_email: profile.email,
          contributor_name: userName,
          user_id: userId,
          actor_email: profile.email,
          actor_name: userName,
        });
      } catch (e) {
        console.error("Godview submission_created push failed (non-fatal):", e);
      }
    }

    if (status === "approved") {
      try {
        pushToGodview("submission_approved", {
          submission_id: submissionId,
          reward_id: rewardId,
          reward_title: rewardTitle,
          contributor_email: profile.email,
          contributor_name: userName,
          user_id: userId,
          actor_email: profile.email,
          actor_name: userName,
        });
      } catch (e) {
        console.error("Godview submission_approved push failed (non-fatal):", e);
      }
    }

    if (status === "rejected") {
      try {
        pushToGodview("submission_rejected", {
          submission_id: submissionId,
          reward_title: rewardTitle,
          reason: declineReason,
          contributor_email: profile.email,
          contributor_name: userName,
          user_id: userId,
          actor_email: profile.email,
          actor_name: userName,
        });
      } catch (e) {
        console.error("Godview submission_rejected push failed (non-fatal):", e);
      }
    }


    // Write in-app notification row server-side (RLS restricts to service_role)
    if (status === "approved" || status === "rejected" || status === "needs_changes") {
      try {
        const title = status === "approved"
          ? `Submission approved: ${rewardTitle}`
          : status === "needs_changes"
          ? `Changes requested: ${rewardTitle}`
          : `Submission declined: ${rewardTitle}`;
        const message = status === "approved"
          ? `Your reward "${rewardTitle}" is now live in the marketplace.`
          : status === "needs_changes"
          ? `Your reward "${rewardTitle}" needs changes.${changeReason ? " What to change: " + changeReason : ""}`
          : `Your reward "${rewardTitle}" was declined.${declineReason ? " Reason: " + declineReason : ""} You can edit and resubmit.`;
        const metadata: Record<string, unknown> = { submission_id: submissionId };
        if (rewardId) metadata.reward_id = rewardId;

        const { error: notifError } = await supabaseClient
          .from("notifications")
          .insert({
            user_id: userId,
            type: "submission_status",
            title,
            message,
            is_read: false,
            metadata,
          });
        if (notifError) console.error("In-app notification insert failed:", notifError);
      } catch (e) {
        console.error("In-app notification insert threw:", e);
      }
    }

    return new Response(
      JSON.stringify({ success: true, admin: adminSend }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("Error sending submission notification:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
