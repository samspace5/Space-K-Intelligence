import { z } from "zod";
import { canViewBilling } from "../../shared/src/permissions";
import { parseInput, requireUser, type CallContext } from "./admin";
import { ApiError } from "./errors";
import { membershipRole, orgIdSchema } from "./members";

const PROVIDERS = [
  { id: "gemini", label: "Gemini profile extraction", env: ["GEMINI_API_KEY", "GEMINI_MODEL"] },
  { id: "google-places", label: "Google Places", env: ["GOOGLE_PLACES_API_KEY"] },
  { id: "search", label: "Search provider", env: ["SEARCH_API_KEY"] },
  { id: "pagespeed", label: "PageSpeed Insights", env: ["PAGESPEED_API_KEY"] },
  { id: "b2b-data", label: "Licensed B2B data provider", env: ["B2B_DATA_API_KEY"] },
  { id: "email-verification", label: "Email verification", env: ["EMAIL_VERIFICATION_API_KEY"] },
  { id: "resend", label: "Resend", env: ["RESEND_API_KEY"] },
  { id: "gmail", label: "Gmail", env: ["GMAIL_CLIENT_ID"] },
  { id: "microsoft", label: "Microsoft 365", env: ["MICROSOFT_CLIENT_ID"] },
] as const;

export async function getIntegrationStatus(request: CallContext) {
  const user = requireUser(request);
  const input = parseInput(z.object({ orgId: orgIdSchema }), request.data);
  const role = await membershipRole(input.orgId, user.uid);
  if (!canViewBilling(role)) {
    throw new ApiError("permission-denied", "Only an owner or admin can view integration status.");
  }
  return {
    scope: "deployment" as const,
    note: "These flags describe server environment variables for this deployment. They are not per-tenant secrets, and no provider call has been made.",
    providers: PROVIDERS.map((provider) => ({
      id: provider.id,
      label: provider.label,
      configured: provider.env.every((name) => Boolean(process.env[name]?.trim())),
      tested: false,
    })),
  };
}
