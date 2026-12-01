import { z } from "zod";

export const DATE_PRESETS = ["today", "7", "30", "90", "custom"] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export const customRangeSchema = z
  .object({
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((value) => value.start <= value.end, { message: "The start date must be on or before the end date." });

export function startOfRange(preset: Exclude<DatePreset, "custom">, now = new Date()) {
  const start = new Date(now);
  if (preset === "today") {
    start.setHours(0, 0, 0, 0);
    return start;
  }
  const days = preset === "7" ? 7 : preset === "30" ? 30 : 90;
  start.setDate(start.getDate() - days);
  start.setHours(0, 0, 0, 0);
  return start;
}

export function bucketByDay(dates: Date[], start: Date, end: Date) {
  const counts = new Map<string, number>();
  for (const date of dates) {
    if (date < start || date > end) continue;
    const key = date.toISOString().slice(0, 10);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }));
}

export const KPI_DEFINITIONS = [
  { id: "businessesDiscovered", label: "Businesses discovered", detail: "Company records created in the selected range." },
  { id: "qualifiedProspects", label: "Qualified prospects", detail: "Companies whose qualification field is qualified. This is a count, not a rate." },
  { id: "highPriorityOpportunities", label: "High-priority opportunities", detail: "Deals whose priority field is high." },
  { id: "contactsDiscovered", label: "Contacts discovered", detail: "Contact records created in the selected range." },
  { id: "verifiedEmails", label: "Verified emails", detail: "Contacts whose verification status is verified. An address is never counted here unless a provider marked it verified." },
  { id: "emailsSent", label: "Emails sent", detail: "Messages whose status is sent." },
  { id: "emailsDelivered", label: "Emails delivered", detail: "Messages whose status is delivered." },
  { id: "replies", label: "Replies", detail: "Inbound messages. Bounces are not included." },
  { id: "positiveReplies", label: "Positive replies", detail: "Inbound messages classified as interested, meeting request, or pricing inquiry." },
  { id: "meetingsBooked", label: "Meetings booked", detail: "Deals whose stage is meeting booked. This is a count, not a conversion rate." },
  { id: "dealsWon", label: "Deals won", detail: "Deals whose stage is won." },
  { id: "pipelineValue", label: "Open pipeline value", detail: "Sum of estimated value for open deals in the range, and only when every deal read uses the same currency. Limited to 200 deals." },
] as const;

export const POSITIVE_CLASSIFICATIONS = ["interested", "meeting_request", "pricing_inquiry"] as const;
