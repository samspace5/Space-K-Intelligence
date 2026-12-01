import type { CallContext } from "./admin";
import { getIntegrationStatus } from "./integrations";
import { cancelProfileExtraction, confirmProfile, saveProfileDraft, startProfileExtraction } from "./onboarding";
import { bootstrapUser, createOrganization, inviteMember, removeMember, revokeInvite } from "./org";

export type Handler = (request: CallContext) => Promise<unknown>;

export const handlers: Record<string, Handler> = {
  bootstrapUser,
  cancelProfileExtraction,
  confirmProfile,
  createOrganization,
  getIntegrationStatus,
  inviteMember,
  removeMember,
  revokeInvite,
  saveProfileDraft,
  startProfileExtraction,
};
