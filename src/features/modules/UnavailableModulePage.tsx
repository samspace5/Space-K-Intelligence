import { EmptyState, PageHeader } from "@/components/ui";

const COPY: Record<string, { title: string; body: string }> = {
  discover: {
    title: "Discover is not in this release",
    body: "No search provider is connected. Company search will be added when a provider adapter is tested. Nothing on this page is a live search.",
  },
  opportunities: {
    title: "Opportunities are not in this release",
    body: "Scoring has a confirmed configuration, but no opportunity records are being produced yet.",
  },
  signals: {
    title: "Signal detectors are not running",
    body: "Enabled detectors are stored on the organisation profile. None of them have been executed.",
  },
  contacts: {
    title: "Contact enrichment is not connected",
    body: "No contact data provider is configured. No email address will be marked verified from this screen.",
  },
  campaigns: {
    title: "Campaigns are not in this release",
    body: "No email can be generated or sent. Approval and delivery arrive in a later phase.",
  },
  conversations: {
    title: "Conversations are not in this release",
    body: "There is no mailbox connection, so this inbox has no messages to classify.",
  },
  pipeline: {
    title: "Pipeline is not in this release",
    body: "Deal stages are defined, but deal management is not available yet.",
  },
  assistant: {
    title: "The assistant has no tools yet",
    body: "The assistant will not answer with invented statistics. Tool execution is not connected in this release.",
  },
  analytics: {
    title: "Analytics reports are not in this release",
    body: "The overview dashboard already queries live counts. Campaign and revenue reports come later.",
  },
};

export function UnavailableModulePage({ moduleId }: { moduleId: keyof typeof COPY }) {
  const copy = COPY[moduleId];
  return (
    <div>
      <PageHeader title={copy.title} />
      <EmptyState title="Not available" body={copy.body} />
    </div>
  );
}
