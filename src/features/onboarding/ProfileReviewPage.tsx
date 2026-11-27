import { useQuery, useQueryClient } from "@tanstack/react-query";
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from "firebase/firestore";
import { useEffect, useState } from "react";
import { diffProfiles, emptyProfile, organizationProfileSchema, profileIssues, type OrganizationProfile } from "@shared/profile";
import { canEditProfile } from "@shared/permissions";
import { Banner, Button, EmptyState, PageHeader, Spinner } from "@/components/ui";
import { ProfileEditor } from "@/features/org-profile/ProfileEditor";
import { useOrg } from "@/features/session/org";
import { useSession } from "@/features/session/session";
import { callFunction, errorMessage } from "@/lib/callables";
import { firestore } from "@/lib/firebase";

const REASONS: Record<string, string> = {
  unreachable: "The website could not be fetched. Enter the profile manually. Nothing was invented.",
  thin_content: "The website returned too little text. Pages that only render in a browser often look like this. Enter the profile manually.",
  gemini_not_configured: "Gemini is not configured. Set GEMINI_API_KEY and GEMINI_MODEL on the server. Fetched pages are listed below, and no profile was invented.",
  schema_rejected: "The model response did not match the profile schema, so it was discarded.",
  insufficient_evidence: "Some fields were kept because they had source evidence. Complete the rest before confirming.",
  manual: "This draft was entered manually.",
  cancelled: "The extraction was cancelled.",
};

type VersionDoc = {
  profile: OrganizationProfile;
  crawl?: { pages?: Array<{ url: string; title: string; excerpt: string }>; outcome?: string; reason?: string | null };
  extraction?: { mode?: string; model?: string | null; execution?: string };
  baseVersionId?: string | null;
};

export function ProfileReviewPage() {
  const org = useOrg();
  const { activeMembership, refreshMemberships } = useSession();
  const queryClient = useQueryClient();
  const canEdit = activeMembership ? canEditProfile(activeMembership.role) : false;
  const versionId = org.data?.draftVersionId;
  const version = useQuery({
    queryKey: ["profile", org.data?.id, versionId],
    enabled: Boolean(org.data?.id && versionId && firestore),
    queryFn: async () => {
      const snap = await getDoc(doc(firestore!, "organizations", org.data!.id, "profile", versionId!));
      if (!snap.exists()) throw new Error("The draft profile was not found.");
      const data = snap.data() as VersionDoc;
      const parsed = organizationProfileSchema.safeParse(data.profile);
      if (!parsed.success) throw new Error("The stored profile did not match the schema.");
      return { ...data, profile: parsed.data };
    },
  });
  const confirmed = useQuery({
    queryKey: ["profile", org.data?.id, org.data?.confirmedVersionId, "confirmed"],
    enabled: Boolean(org.data?.confirmedVersionId && org.data.confirmedVersionId !== versionId && firestore),
    queryFn: async () => {
      const snap = await getDoc(doc(firestore!, "organizations", org.data!.id, "profile", org.data!.confirmedVersionId!));
      const parsed = organizationProfileSchema.safeParse(snap.data()?.profile);
      if (!parsed.success) return null;
      return parsed.data;
    },
  });
  const jobs = useQuery({
    queryKey: ["jobs", org.data?.id],
    enabled: Boolean(org.data?.id && firestore),
    queryFn: async () => {
      const snap = await getDocs(query(collection(firestore!, "organizations", org.data!.id, "jobs"), orderBy("createdAt", "desc"), limit(5)));
      return snap.docs.map((item) => ({ id: item.id, ...(item.data() as { status?: string; executionNote?: string }) }));
    },
  });
  const [profile, setProfile] = useState<OrganizationProfile | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (version.data) setProfile(version.data.profile);
  }, [version.data]);

  async function save(confirm: boolean) {
    if (!org.data || !profile) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await callFunction(confirm ? "confirmProfile" : "saveProfileDraft", { orgId: org.data.id, profile });
      await queryClient.invalidateQueries({ queryKey: ["org", org.data.id] });
      await queryClient.invalidateQueries({ queryKey: ["profile", org.data.id] });
      await refreshMemberships();
      setMessage(confirm ? "Profile confirmed. Discovery routes are now open." : "Draft saved.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (org.isLoading || version.isLoading) return <Spinner />;
  if (org.isError) return <Banner tone="danger">{errorMessage(org.error)}</Banner>;
  if (!org.data) return <EmptyState title="No organisation selected" body="Create an organisation before reviewing a profile." />;

  const issues = profile ? profileIssues(profile) : ["Create a draft before confirming."];
  const reason = version.data?.crawl?.reason;
  const diff = confirmed.data && profile ? diffProfiles(confirmed.data, profile) : [];
  const running = jobs.data?.find((job) => job.status === "running");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Organisation profile"
        body="Inferred fields stay marked as AI-generated until you edit them. Discovery stays closed until an owner or admin confirms this profile."
        actions={
          canEdit ? (
            <div className="flex gap-2">
              <Button variant="secondary" disabled={busy || !profile} onClick={() => void save(false)}>Save draft</Button>
              <Button disabled={busy || !profile || issues.length > 0} onClick={() => void save(true)}>Confirm profile</Button>
            </div>
          ) : null
        }
      />
      {version.data?.extraction?.execution === "inline" ? (
        <Banner>Cloud Tasks is not configured. The last extraction ran inside the server request.</Banner>
      ) : null}
      {running ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <Banner tone="warning">{running.executionNote ?? "An extraction is running."}</Banner>
          {canEdit ? (
            <Button
              variant="secondary"
              onClick={() => void callFunction("cancelProfileExtraction", { orgId: org.data!.id, jobId: running.id }).then(() => jobs.refetch())}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}
      {reason && REASONS[reason] ? <div className="mt-3"><Banner tone="warning">{REASONS[reason]}</Banner></div> : null}
      {version.data?.extraction?.mode === "gemini" && version.data.extraction.model ? (
        <p className="mt-3 text-sm text-muted">Model used: {version.data.extraction.model}</p>
      ) : null}
      {version.data?.crawl?.pages && version.data.crawl.pages.length > 0 ? (
        <section className="mt-4 grid gap-2">
          <h2 className="text-sm font-semibold">Fetched pages</h2>
          {version.data.crawl.pages.map((page) => (
            <article key={page.url} className="border border-line p-3 text-sm">
              <a className="text-accent" href={page.url} target="_blank" rel="noreferrer">{page.title || page.url}</a>
              <p className="mt-1 text-muted">{page.excerpt}</p>
            </article>
          ))}
        </section>
      ) : null}
      {diff.length > 0 ? (
        <section className="mt-4 grid gap-2">
          <h2 className="text-sm font-semibold">Changes from the confirmed profile</h2>
          {diff.map((row) => (
            <p key={row.path} className="text-sm text-muted">
              <span className="text-ink">{row.path}.</span> Was: {row.before || "empty"}. Now: {row.after || "empty"}.
            </p>
          ))}
        </section>
      ) : null}
      {issues.length > 0 ? (
        <ul className="mt-4 grid gap-1 text-sm text-warning">
          {issues.map((issue) => <li key={issue}>{issue}</li>)}
        </ul>
      ) : null}
      {error ? <div className="mt-3"><Banner tone="danger">{error}</Banner></div> : null}
      {message ? <div className="mt-3"><Banner>{message}</Banner></div> : null}
      {!versionId ? (
        <div className="mt-4">
          <EmptyState title="No draft yet" body="Start a manual profile, or run extraction from the website already saved on the organisation." />
          {canEdit ? (
            <div className="mt-3 flex gap-2">
              <Button onClick={() => void callFunction("saveProfileDraft", { orgId: org.data!.id, profile: emptyProfile(new Date().toISOString()) }).then(() => org.refetch())}>Start manual profile</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void callFunction("startProfileExtraction", { orgId: org.data!.id }).then(() => Promise.all([org.refetch(), jobs.refetch()]))}>Read the website again</Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {version.isError ? <div className="mt-3"><Banner tone="danger">{errorMessage(version.error)}</Banner></div> : null}
      {profile ? (
        <div className="mt-6">
          <ProfileEditor profile={profile} disabled={!canEdit || busy} onChange={setProfile} />
          {canEdit ? (
            <div className="mt-4">
              <Button variant="secondary" disabled={busy} onClick={() => void callFunction("startProfileExtraction", { orgId: org.data!.id }).then(() => Promise.all([org.refetch(), version.refetch(), jobs.refetch()]))}>
                Re-read the website
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
