import type { Role } from "./profile";

export function canConfirmProfile(role: Role) {
  return role === "owner" || role === "admin";
}

export function canEditProfile(role: Role) {
  return canConfirmProfile(role);
}

export function canManageTeam(role: Role) {
  return role === "owner" || role === "admin";
}

export function canViewBilling(role: Role) {
  return role === "owner" || role === "admin";
}

export function canInvite(actor: Role, target: Role) {
  if (actor === "owner") return true;
  if (actor === "admin") return target !== "owner";
  return false;
}

export function canRemoveMember(actor: Role, target: Role, samePerson: boolean) {
  if (samePerson) return false;
  if (actor === "owner") return true;
  if (actor === "admin") return target === "manager" || target === "member";
  return false;
}

export function removalKeepsOwner(ownerCount: number, targetRole: Role) {
  return !(targetRole === "owner" && ownerCount <= 1);
}

export function canUseDiscovery(profileStatus: string) {
  return profileStatus === "confirmed";
}
