import { z } from "zod";

export const ROLES = ["owner", "admin", "manager", "member"] as const;
export type Role = (typeof ROLES)[number];

export const BUSINESS_MODELS = ["B2B", "B2C", "B2B2C", "marketplace", "other"] as const;
export type BusinessModel = (typeof BUSINESS_MODELS)[number];

export const TONES = ["professional", "conversational", "consultative", "concise"] as const;
export const CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;
export const FIELD_ORIGINS = ["ai", "user", "template"] as const;
export const SEGMENT_PRIORITIES = ["high", "medium", "low"] as const;

export const SIGNAL_DETECTORS = [
  {
    id: "website-audit",
    name: "Website audit",
    description: "Performance, accessibility, SEO, UX, and conversion findings. Enable this only when the organisation's offerings make a website audit useful.",
  },
  {
    id: "website-presence",
    name: "Website presence",
    description: "Whether a business has a site, HTTPS, and a resolvable domain.",
  },
  {
    id: "technology-detection",
    name: "Technology detection",
    description: "Public platform and stack signals, such as an e-commerce platform or analytics tag.",
  },
  {
    id: "hiring-signals",
    name: "Hiring signals",
    description: "Relevant job postings from public sources.",
  },
  {
    id: "business-activity",
    name: "Business activity",
    description: "New locations, funding, press, or expansion from permitted public sources.",
  },
  {
    id: "custom-keywords",
    name: "Custom keywords",
    description: "Terms this organisation defines and searches for on public pages.",
  },
] as const;

export type DetectorId = (typeof SIGNAL_DETECTORS)[number]["id"];

export const SCORING_FACTORS = [
  { id: "clear_need", label: "Clear need for an offering", defaultWeight: 25 },
  { id: "business_activity", label: "Business activity", defaultWeight: 15 },
  { id: "icp_fit", label: "Company fit with ICP", defaultWeight: 20 },
  { id: "decision_maker_access", label: "Decision-maker accessibility", defaultWeight: 15 },
  { id: "purchasing_capacity", label: "Estimated purchasing capacity", defaultWeight: 15 },
  { id: "growth_signals", label: "Recent growth signals", defaultWeight: 10 },
] as const;

export const httpUrlSchema = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}, "Enter an http or https URL.");

const provenanceShape = {
  sourceUrls: z.array(httpUrlSchema).max(8),
  evidence: z.string().max(500),
  confidence: z.enum(CONFIDENCE_LEVELS),
  extractedAt: z.string().min(1).max(40),
  userConfirmed: z.boolean(),
  origin: z.enum(FIELD_ORIGINS),
};

export function provenanceSchema<T extends z.ZodTypeAny>(value: T) {
  return z.object({ value, ...provenanceShape });
}

export const textFieldSchema = provenanceSchema(z.string().max(2000));
export const modelFieldSchema = provenanceSchema(z.enum(BUSINESS_MODELS).or(z.literal("")));

export const offeringValueSchema = z.object({
  name: z.string().max(160),
  description: z.string().max(1000),
  problemsSolved: z.string().max(1000),
  typicalBuyerRole: z.string().max(160),
  dealSizeMin: z.number().nonnegative().nullable(),
  dealSizeMax: z.number().nonnegative().nullable(),
  currency: z.string().max(8),
});

export const icpValueSchema = z.object({
  industries: z.array(z.string().max(80)).max(16),
  companySizes: z.array(z.string().max(80)).max(12),
  geographies: z.array(z.string().max(80)).max(16),
  businessModels: z.array(z.string().max(40)).max(8),
  buyerRoles: z.array(z.string().max(80)).max(16),
  painPoints: z.array(z.string().max(160)).max(16),
});

export const exclusionValueSchema = z.object({
  industries: z.array(z.string().max(80)).max(16),
  regions: z.array(z.string().max(80)).max(16),
  companyTypes: z.array(z.string().max(80)).max(16),
});

export const segmentValueSchema = z.object({
  name: z.string().max(120),
  priority: z.enum(SEGMENT_PRIORITIES),
});

export const scoringSchema = z
  .object({
    factors: z
      .array(
        z.object({
          id: z.string().min(1).max(60),
          label: z.string().min(1).max(120),
          weight: z.number().int().min(0).max(100),
        }),
      )
      .length(SCORING_FACTORS.length),
    thresholds: z.object({
      high: z.number().int().min(1).max(100),
      medium: z.number().int().min(1).max(99),
      low: z.number().int().min(0).max(98),
    }),
    origin: z.enum(FIELD_ORIGINS),
    userConfirmed: z.boolean(),
  })
  .refine((value) => value.factors.reduce((sum, factor) => sum + factor.weight, 0) === 100, {
    message: "Scoring weights must sum to 100.",
    path: ["factors"],
  })
  .refine((value) => value.thresholds.high > value.thresholds.medium && value.thresholds.medium > value.thresholds.low, {
    message: "Score thresholds must descend from high to low.",
    path: ["thresholds"],
  })
  .refine(
    (value) => SCORING_FACTORS.every((factor, index) => value.factors[index]?.id === factor.id),
    { message: "Scoring factors are in the wrong order.", path: ["factors"] },
  );

export const signalConfigSchema = z.object({
  detectors: z
    .array(
      z.object({
        id: z.enum(SIGNAL_DETECTORS.map((detector) => detector.id) as [DetectorId, ...DetectorId[]]),
        enabled: z.boolean(),
        suggested: z.boolean(),
      }),
    )
    .length(SIGNAL_DETECTORS.length),
  userConfirmed: z.boolean(),
});

export const outreachSchema = z.object({
  senderName: z.string().max(120),
  senderTitle: z.string().max(120),
  tone: z.enum(TONES),
  permittedClaims: z.array(z.string().max(300)).max(20),
  forbiddenClaims: z.array(z.string().max(300)).max(20),
  origin: z.enum(FIELD_ORIGINS),
  userConfirmed: z.boolean(),
});

export const organizationProfileSchema = z.object({
  businessSummary: textFieldSchema,
  industry: textFieldSchema,
  businessModel: modelFieldSchema,
  offerings: z.array(provenanceSchema(offeringValueSchema)).max(12),
  valueProposition: textFieldSchema,
  competitivePositioning: textFieldSchema,
  icp: provenanceSchema(icpValueSchema),
  segments: z.array(provenanceSchema(segmentValueSchema)).max(12),
  exclusions: provenanceSchema(exclusionValueSchema),
  signalConfig: signalConfigSchema,
  scoring: scoringSchema,
  outreach: outreachSchema,
});

export type OrganizationProfile = z.infer<typeof organizationProfileSchema>;
export type TextField = z.infer<typeof textFieldSchema>;
export type Offering = z.infer<typeof offeringValueSchema>;

const nowIso = () => new Date(0).toISOString();

export function blankText(extractedAt = nowIso()): TextField {
  return {
    value: "",
    sourceUrls: [],
    evidence: "",
    confidence: "low",
    extractedAt,
    userConfirmed: false,
    origin: "user",
  };
}

export function templateScoring(): OrganizationProfile["scoring"] {
  return {
    factors: SCORING_FACTORS.map((factor) => ({
      id: factor.id,
      label: factor.label,
      weight: factor.defaultWeight,
    })),
    thresholds: { high: 75, medium: 45, low: 20 },
    origin: "template",
    userConfirmed: false,
  };
}

export function defaultSignalConfig(): OrganizationProfile["signalConfig"] {
  return {
    detectors: SIGNAL_DETECTORS.map((detector) => ({
      id: detector.id,
      enabled: false,
      suggested: false,
    })),
    userConfirmed: false,
  };
}

export function emptyProfile(extractedAt = nowIso()): OrganizationProfile {
  return {
    businessSummary: blankText(extractedAt),
    industry: blankText(extractedAt),
    businessModel: { ...blankText(extractedAt), value: "" },
    offerings: [],
    valueProposition: blankText(extractedAt),
    competitivePositioning: blankText(extractedAt),
    icp: {
      ...blankText(extractedAt),
      value: {
        industries: [],
        companySizes: [],
        geographies: [],
        businessModels: [],
        buyerRoles: [],
        painPoints: [],
      },
    },
    segments: [],
    exclusions: {
      ...blankText(extractedAt),
      value: { industries: [], regions: [], companyTypes: [] },
    },
    signalConfig: defaultSignalConfig(),
    scoring: templateScoring(),
    outreach: {
      senderName: "",
      senderTitle: "",
      tone: "professional",
      permittedClaims: [],
      forbiddenClaims: [],
      origin: "user",
      userConfirmed: false,
    },
  };
}

export function blankOffering(): Offering {
  return {
    name: "",
    description: "",
    problemsSolved: "",
    typicalBuyerRole: "",
    dealSizeMin: null,
    dealSizeMax: null,
    currency: "",
  };
}

function sameJson(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

type Provenance<T> = {
  value: T;
  sourceUrls: string[];
  evidence: string;
  confidence: "low" | "medium" | "high";
  extractedAt: string;
  userConfirmed: boolean;
  origin: "ai" | "user" | "template";
};

export function lockProvenance<T>(stored: Provenance<T> | undefined, incoming: Provenance<T>, extractedAt: string): Provenance<T> {
  if (!stored || !sameJson(stored.value, incoming.value)) {
    return {
      value: incoming.value,
      sourceUrls: stored && sameJson(stored.value, incoming.value) ? stored.sourceUrls : [],
      evidence: "",
      confidence: "high",
      extractedAt,
      userConfirmed: true,
      origin: "user",
    };
  }
  return {
    ...stored,
    userConfirmed: stored.userConfirmed || incoming.userConfirmed,
  };
}

export function mergeProfileEdit(stored: OrganizationProfile | null, incoming: OrganizationProfile, extractedAt: string): OrganizationProfile {
  const base = stored ?? emptyProfile(extractedAt);
  const scoringChanged = !sameJson(base.scoring.factors, incoming.scoring.factors) || !sameJson(base.scoring.thresholds, incoming.scoring.thresholds);
  const signalsChanged = !sameJson(base.signalConfig.detectors, incoming.signalConfig.detectors);
  const outreachChanged =
    base.outreach.senderName !== incoming.outreach.senderName ||
    base.outreach.senderTitle !== incoming.outreach.senderTitle ||
    base.outreach.tone !== incoming.outreach.tone ||
    !sameJson(base.outreach.permittedClaims, incoming.outreach.permittedClaims) ||
    !sameJson(base.outreach.forbiddenClaims, incoming.outreach.forbiddenClaims);

  return organizationProfileSchema.parse({
    businessSummary: lockProvenance(base.businessSummary, incoming.businessSummary, extractedAt),
    industry: lockProvenance(base.industry, incoming.industry, extractedAt),
    businessModel: lockProvenance(base.businessModel, incoming.businessModel, extractedAt),
    offerings: incoming.offerings.map((offering, index) => lockProvenance(base.offerings[index], offering, extractedAt)),
    valueProposition: lockProvenance(base.valueProposition, incoming.valueProposition, extractedAt),
    competitivePositioning: lockProvenance(base.competitivePositioning, incoming.competitivePositioning, extractedAt),
    icp: lockProvenance(base.icp, incoming.icp, extractedAt),
    segments: incoming.segments.map((segment, index) => lockProvenance(base.segments[index], segment, extractedAt)),
    exclusions: lockProvenance(base.exclusions, incoming.exclusions, extractedAt),
    signalConfig: {
      detectors: incoming.signalConfig.detectors.map((detector) => ({
        id: detector.id,
        enabled: detector.enabled,
        suggested: base.signalConfig.detectors.find((item) => item.id === detector.id)?.suggested ?? detector.suggested,
      })),
      userConfirmed: base.signalConfig.userConfirmed || signalsChanged || incoming.signalConfig.userConfirmed,
    },
    scoring: scoringChanged
      ? { ...incoming.scoring, origin: "user" as const, userConfirmed: true }
      : { ...base.scoring, userConfirmed: base.scoring.userConfirmed || incoming.scoring.userConfirmed },
    outreach: outreachChanged
      ? { ...incoming.outreach, origin: "user" as const, userConfirmed: true }
      : { ...base.outreach, userConfirmed: base.outreach.userConfirmed || incoming.outreach.userConfirmed },
  });
}

export function profileIssues(profile: OrganizationProfile): string[] {
  const issues: string[] = [];
  if (profile.businessSummary.value.trim().length < 20) issues.push("Business summary needs at least 20 characters.");
  if (profile.industry.value.trim().length < 2) issues.push("Industry is required.");
  if (!profile.businessModel.value) issues.push("Business model is required.");
  if (!profile.offerings.some((offering) => offering.value.name.trim().length > 1)) {
    issues.push("Add at least one offering with a name.");
  }
  const weight = profile.scoring.factors.reduce((sum, factor) => sum + factor.weight, 0);
  if (weight !== 100) issues.push("Scoring weights must sum to 100.");
  if (!(profile.scoring.thresholds.high > profile.scoring.thresholds.medium && profile.scoring.thresholds.medium > profile.scoring.thresholds.low)) {
    issues.push("Score thresholds must descend from high to low.");
  }
  return issues;
}

export function acceptConfirmedProfile(profile: OrganizationProfile): OrganizationProfile {
  return {
    ...profile,
    signalConfig: { ...profile.signalConfig, userConfirmed: true },
    scoring: { ...profile.scoring, userConfirmed: true },
    outreach: { ...profile.outreach, userConfirmed: true },
  };
}

function display(value: unknown): string {
  if (typeof value === "string") return value.trim();
  return JSON.stringify(value);
}

export function diffProfiles(base: OrganizationProfile, next: OrganizationProfile): Array<{ path: string; before: string; after: string }> {
  const rows: Array<{ path: string; before: string; after: string }> = [];
  const fields: Array<[string, unknown, unknown]> = [
    ["Business summary", base.businessSummary.value, next.businessSummary.value],
    ["Industry", base.industry.value, next.industry.value],
    ["Business model", base.businessModel.value, next.businessModel.value],
    ["Value proposition", base.valueProposition.value, next.valueProposition.value],
    ["Positioning", base.competitivePositioning.value, next.competitivePositioning.value],
    ["Offerings", base.offerings.map((item) => item.value.name), next.offerings.map((item) => item.value.name)],
    ["ICP industries", base.icp.value.industries, next.icp.value.industries],
    ["Buyer roles", base.icp.value.buyerRoles, next.icp.value.buyerRoles],
    ["Geographies", base.icp.value.geographies, next.icp.value.geographies],
    ["Exclusions", base.exclusions.value, next.exclusions.value],
    ["Enabled signals", base.signalConfig.detectors.filter((item) => item.enabled).map((item) => item.id), next.signalConfig.detectors.filter((item) => item.enabled).map((item) => item.id)],
    ["Scoring weights", base.scoring.factors.map((item) => `${item.id}:${item.weight}`), next.scoring.factors.map((item) => `${item.id}:${item.weight}`)],
  ];
  for (const [path, before, after] of fields) {
    if (!sameJson(before, after)) rows.push({ path, before: display(before), after: display(after) });
  }
  return rows;
}
