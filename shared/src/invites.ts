export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const INSTRUCTION_TEXT = /ignore\s+(?:all\s+|any\s+)?(?:previous\s+|prior\s+)?instructions|disregard\s+(?:all\s+|the\s+)?(?:previous|above|prior)\s+instructions|you are now|system prompt/i;

export function containsInstructionOverride(value: string) {
  return INSTRUCTION_TEXT.test(value);
}

export function inviteAcceptance(status: string, expiresAt: Date | null, now: Date) {
  if (status !== "pending") return "closed" as const;
  if (expiresAt && expiresAt.getTime() <= now.getTime()) return "expired" as const;
  return "accept" as const;
}
