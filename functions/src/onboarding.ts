import { Timestamp, type DocumentReference, type DocumentSnapshot } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import {
  EXTRACTION_SYSTEM_INSTRUCTION,
  acceptConfirmedProfile,
  buildExtractionUserText,
  emptyProfile,
  extractionHasSubstance,
  mergeProfileEdit,
  modelOutputSchema,
  organizationProfileSchema,
  profileIssues,
  sanitizeExtraction,
  type OrganizationProfile,
} from "../../shared/src/index";
import { canEditProfile } from "../../shared/src/permissions";
import { audit, callableOptions, db, parseInput, requireUser } from "./admin";
import { combinedTextLength, crawlWebsite, type CrawlPage } from "./crawl";
import { membershipRole, orgIdSchema } from "./members";
import { SsrfError } from "./ssrf";

const profileInput = z.object({
  orgId: orgIdSchema,
  profile: organizationProfileSchema,
});

function userMessage(error: unknown): never {
  if (error instanceof HttpsError) throw error;
  if (error instanceof z.ZodError) throw new HttpsError("invalid-argument", error.issues[0]?.message ?? "That profile is not valid.");
  console.error("profile request failed", error instanceof Error ? error.name : "error");
  throw new HttpsError("internal", "The request failed.");
}

async function assertEditor(orgId: string, uid: string) {
  const role = await membershipRole(orgId, uid);
  if (!canEditProfile(role)) throw new HttpsError("permission-denied", "Only an owner or admin can change the organisation profile.");
  return role;
}

export const startProfileExtraction = onCall({ ...callableOptions(), timeoutSeconds: 120 }, async (request) => {
  const user = requireUser(request);
  const input = parseInput(z.object({ orgId: orgIdSchema }), request.data);
  try {
    await assertEditor(input.orgId, user.uid);
    const orgRef = db.collection("organizations").doc(input.orgId);
    const org = await orgRef.get();
    if (!org.exists) throw new HttpsError("not-found", "That organisation was not found.");
    const websiteUrl = String(org.data()?.websiteUrl ?? "");
    const recent = await orgRef.collection("jobs").orderBy("createdAt", "desc").limit(10).get();
    const hourAgo = Date.now() - 60 * 60 * 1000;
    const extractions = recent.docs.filter((doc) => doc.data().type === "profile_extraction");
    const inHour = extractions.filter((doc) => {
      const created = doc.data().createdAt;
      const millis = typeof created?.toMillis === "function" ? created.toMillis() : 0;
      return millis >= hourAgo;
    });
    if (inHour.length >= 5) throw new HttpsError("resource-exhausted", "Too many profile extractions. Wait an hour and try again.");
    const running = extractions.find((doc) => {
      const data = doc.data();
      const started = typeof data.startedAt?.toMillis === "function" ? data.startedAt.toMillis() : 0;
      return data.status === "running" && Date.now() - started < 3 * 60 * 1000;
    });
    if (running) throw new HttpsError("already-exists", "A profile extraction is already running.");

    const jobRef = orgRef.collection("jobs").doc();
    await jobRef.set({
      type: "profile_extraction",
      status: "running",
      execution: "inline",
      executionNote: "Cloud Tasks is not configured. This job runs inside the function request.",
      orgId: input.orgId,
      retryCount: 0,
      error: null,
      createdAt: Timestamp.now(),
      startedAt: Timestamp.now(),
    });
    const cancelled = async () => (await jobRef.get()).data()?.status === "cancelled";

    let pages: CrawlPage[] = [];
    try {
      pages = await crawlWebsite(websiteUrl, cancelled);
    } catch (error) {
      if (await cancelled()) return finishCancelled(jobRef);
      const reason = error instanceof SsrfError ? "unreachable" : "unreachable";
      console.error("crawl failed", error instanceof Error ? error.message : "error");
      return storeDraft({
        orgRef,
        org,
        jobRef,
        actorId: user.uid,
        pages,
        profile: emptyProfile(new Date().toISOString()),
        outcome: "manual_required",
        reason,
        mode: "not_run",
        model: null,
      });
    }

    if (await cancelled()) return finishCancelled(jobRef);
    if (combinedTextLength(pages) < 200) {
      return storeDraft({
        orgRef,
        org,
        jobRef,
        actorId: user.uid,
        pages,
        profile: emptyProfile(new Date().toISOString()),
        outcome: "manual_required",
        reason: "thin_content",
        mode: "not_run",
        model: null,
      });
    }

    const gemini = await runGemini(pages);
    if (await cancelled()) return finishCancelled(jobRef);
    if (gemini.kind === "not_configured") {
      return storeDraft({
        orgRef,
        org,
        jobRef,
        actorId: user.uid,
        pages,
        profile: emptyProfile(new Date().toISOString()),
        outcome: "manual_required",
        reason: "gemini_not_configured",
        mode: "not_run",
        model: null,
      });
    }
    if (gemini.kind !== "ok") {
      return storeDraft({
        orgRef,
        org,
        jobRef,
        actorId: user.uid,
        pages,
        profile: emptyProfile(new Date().toISOString()),
        outcome: "manual_required",
        reason: "schema_rejected",
        mode: "gemini",
        model: null,
      });
    }

    const extractedAt = new Date().toISOString();
    const profile = sanitizeExtraction(gemini.output, pages.map((page) => page.url), extractedAt);
    const substance = extractionHasSubstance(profile);
    return storeDraft({
      orgRef,
      org,
      jobRef,
      actorId: user.uid,
      pages,
      profile,
      outcome: substance ? "draft" : "manual_required",
      reason: substance ? null : "insufficient_evidence",
      mode: "gemini",
      model: gemini.model,
    });
  } catch (error) {
    userMessage(error);
  }
});

export const cancelProfileExtraction = onCall(callableOptions(), async (request) => {
  const user = requireUser(request);
  const input = parseInput(z.object({ orgId: orgIdSchema, jobId: orgIdSchema }), request.data);
  await assertEditor(input.orgId, user.uid);
  const ref = db.collection("organizations").doc(input.orgId).collection("jobs").doc(input.jobId);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.status !== "running") throw new HttpsError("failed-precondition", "That extraction is not running.");
  await ref.set({ status: "cancelled", completedAt: Timestamp.now() }, { merge: true });
  return { ok: true };
});

export const saveProfileDraft = onCall(callableOptions(), async (request) => {
  const user = requireUser(request);
  try {
    const ids = parseInput(z.object({ orgId: orgIdSchema }), request.data ?? {});
    await assertEditor(ids.orgId, user.uid);
    const input = parseInput(profileInput, request.data);
    const orgRef = db.collection("organizations").doc(input.orgId);
    const org = await orgRef.get();
    if (!org.exists) throw new HttpsError("not-found", "That organisation was not found.");
    const stored = await readProfile(orgRef, org.data()?.draftVersionId);
    const merged = mergeProfileEdit(stored, input.profile, new Date().toISOString());
    const existingDraft = org.data()?.draftVersionId;
    const versionRef = existingDraft ? orgRef.collection("profile").doc(String(existingDraft)) : orgRef.collection("profile").doc();
    await versionRef.set(
      {
        status: "draft",
        source: "manual",
        baseVersionId: org.data()?.confirmedVersionId ?? null,
        profile: merged,
        updatedAt: new Date().toISOString(),
        ...(existingDraft
          ? {}
          : {
              createdAt: new Date().toISOString(),
              crawl: { pages: [], outcome: "manual_required", reason: "manual" },
              extraction: { mode: "not_run", model: null, execution: "inline" },
            }),
      },
      { merge: true },
    );
    await orgRef.set({ draftVersionId: versionRef.id }, { merge: true });
    await audit(input.orgId, user.uid, "profile.draft_saved", "Organisation profile draft saved.");
    return { versionId: versionRef.id };
  } catch (error) {
    userMessage(error);
  }
});

export const confirmProfile = onCall(callableOptions(), async (request) => {
  const user = requireUser(request);
  try {
    const ids = parseInput(z.object({ orgId: orgIdSchema }), request.data ?? {});
    await assertEditor(ids.orgId, user.uid);
    const input = parseInput(profileInput, request.data);
    const orgRef = db.collection("organizations").doc(input.orgId);
    const org = await orgRef.get();
    if (!org.exists) throw new HttpsError("not-found", "That organisation was not found.");
    const stored = await readProfile(orgRef, org.data()?.draftVersionId);
    const merged = acceptConfirmedProfile(mergeProfileEdit(stored, input.profile, new Date().toISOString()));
    const issues = profileIssues(merged);
    if (issues.length > 0) throw new HttpsError("failed-precondition", issues[0] ?? "The profile is incomplete.");
    const versionRef = org.data()?.draftVersionId
      ? orgRef.collection("profile").doc(String(org.data()?.draftVersionId))
      : orgRef.collection("profile").doc();
    const previousConfirmed = org.data()?.confirmedVersionId ? String(org.data()?.confirmedVersionId) : null;
    if (previousConfirmed && previousConfirmed !== versionRef.id) {
      await orgRef.collection("profile").doc(previousConfirmed).set({ status: "archived" }, { merge: true });
    }
    await versionRef.set(
      {
        status: "confirmed",
        profile: merged,
        confirmedAt: new Date().toISOString(),
        confirmedBy: user.uid,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    await orgRef.set(
      {
        profileStatus: "confirmed",
        confirmedVersionId: versionRef.id,
        draftVersionId: versionRef.id,
      },
      { merge: true },
    );
    const members = await orgRef.collection("members").get();
    const batch = db.batch();
    for (const member of members.docs) {
      batch.set(
        db.collection("users").doc(member.id).collection("memberships").doc(input.orgId),
        { profileStatus: "confirmed" },
        { merge: true },
      );
    }
    await batch.commit();
    await audit(input.orgId, user.uid, "profile.confirmed", "Organisation profile confirmed.");
    return { versionId: versionRef.id };
  } catch (error) {
    userMessage(error);
  }
});

async function readProfile(orgRef: DocumentReference, versionId: unknown): Promise<OrganizationProfile | null> {
  if (typeof versionId !== "string" || !versionId) return null;
  const snap = await orgRef.collection("profile").doc(versionId).get();
  const parsed = organizationProfileSchema.safeParse(snap.data()?.profile);
  return parsed.success ? parsed.data : null;
}

async function finishCancelled(jobRef: DocumentReference) {
  await jobRef.set({ status: "cancelled", completedAt: Timestamp.now() }, { merge: true });
  return { outcome: "cancelled" as const, reason: "cancelled", versionId: null, pagesFetched: 0, execution: "inline" as const };
}

async function storeDraft(args: {
  orgRef: DocumentReference;
  org: DocumentSnapshot;
  jobRef: DocumentReference;
  actorId: string;
  pages: CrawlPage[];
  profile: OrganizationProfile;
  outcome: "draft" | "manual_required";
  reason: string | null;
  mode: "gemini" | "not_run";
  model: string | null;
}) {
  const previousDraft = args.org.data()?.draftVersionId;
  if (typeof previousDraft === "string" && previousDraft) {
    await args.orgRef.collection("profile").doc(previousDraft).set({ status: "archived" }, { merge: true });
  }
  const versionRef = args.orgRef.collection("profile").doc();
  await versionRef.set({
    status: "draft",
    source: args.org.data()?.profileStatus === "confirmed" ? "reanalysis" : "crawl",
    baseVersionId: args.org.data()?.confirmedVersionId ?? null,
    crawl: {
      pages: args.pages.map((page) => ({ url: page.url, title: page.title, excerpt: page.excerpt, fetchedAt: page.fetchedAt })),
      outcome: args.outcome,
      reason: args.reason,
    },
    extraction: { mode: args.mode, model: args.model, execution: "inline" },
    profile: args.profile,
    createdAt: new Date().toISOString(),
  });
  await args.orgRef.set({ draftVersionId: versionRef.id }, { merge: true });
  await args.jobRef.set(
    {
      status: "succeeded",
      completedAt: Timestamp.now(),
      payloadRef: versionRef.id,
      result: { outcome: args.outcome, reason: args.reason, pagesFetched: args.pages.length },
    },
    { merge: true },
  );
  await audit(args.orgRef.id, args.actorId, "profile.extraction_finished", `Profile extraction finished with outcome ${args.outcome}.`);
  return {
    outcome: args.outcome,
    reason: args.reason,
    versionId: versionRef.id,
    pagesFetched: args.pages.length,
    execution: "inline" as const,
    jobId: args.jobRef.id,
  };
}

async function runGemini(pages: CrawlPage[]) {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const model = process.env.GEMINI_MODEL?.trim() ?? "";
  if (!apiKey || !model) return { kind: "not_configured" as const };
  try {
    const { GoogleGenAI } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: buildExtractionUserText(pages.map((page) => ({ url: page.url, text: page.text }))),
      config: {
        systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        temperature: 0,
      },
    });
    const parsed = modelOutputSchema.safeParse(JSON.parse(response.text ?? ""));
    if (!parsed.success) return { kind: "rejected" as const };
    return { kind: "ok" as const, model, output: parsed.data };
  } catch (error) {
    console.error("gemini extraction failed", error instanceof Error ? error.name : "error");
    return { kind: "rejected" as const };
  }
}
