import { useQuery } from "@tanstack/react-query";
import { collection, getDocs, limit, orderBy, query, Timestamp, where, type QueryDocumentSnapshot } from "firebase/firestore";
import { useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { bucketByDay, customRangeSchema, KPI_DEFINITIONS, POSITIVE_CLASSIFICATIONS, startOfRange, type DatePreset } from "@shared/metrics";
import { Banner, EmptyState, PageHeader, Spinner } from "@/components/ui";
import { useOrg } from "@/features/session/org";
import { errorMessage } from "@/lib/callables";
import { firestore } from "@/lib/firebase";

export function DashboardPage() {
  const org = useOrg();
  const [preset, setPreset] = useState<DatePreset>("30");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [rangeError, setRangeError] = useState("");
  const range = useMemo(() => resolveRange(preset, customStart, customEnd), [preset, customStart, customEnd]);
  const metrics = useQuery({
    queryKey: ["dashboard", org.data?.id, range?.start.toISOString(), range?.end.toISOString()],
    enabled: Boolean(org.data?.id && firestore && range),
    retry: 1,
    queryFn: () => loadDashboard(org.data!.id, range!.start, range!.end),
  });

  return (
    <div>
      <PageHeader
        title="Overview"
        body={org.data ? `${org.data.name}. Every number is a query against this organisation.` : "Select an organisation."}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {(["today", "7", "30", "90", "custom"] as const).map((item) => (
          <button key={item} className={item === preset ? "border border-accent px-3 py-1.5 text-sm" : "border border-line px-3 py-1.5 text-sm text-muted"} onClick={() => setPreset(item)}>
            {item === "today" ? "Today" : item === "custom" ? "Custom" : `${item} days`}
          </button>
        ))}
        {preset === "custom" ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const parsed = customRangeSchema.safeParse({ start: customStart, end: customEnd });
              setRangeError(parsed.success ? "" : parsed.error.issues[0]?.message ?? "Enter a valid range.");
            }}
          >
            <input className="border border-line bg-bg px-2 py-1 text-sm" type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} />
            <input className="border border-line bg-bg px-2 py-1 text-sm" type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} />
            <button className="border border-line px-3 text-sm" type="submit">Apply</button>
          </form>
        ) : null}
      </div>
      {rangeError ? <Banner tone="danger">{rangeError}</Banner> : null}
      {preset === "custom" && !range ? <p className="text-sm text-muted">Choose a start and end date, then apply.</p> : null}
      {metrics.isLoading ? <Spinner /> : null}
      {metrics.isError ? <Banner tone="danger">{errorMessage(metrics.error)}</Banner> : null}
      {metrics.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {KPI_DEFINITIONS.map((kpi) => (
              <article key={kpi.id} className="border border-line bg-surface p-3">
                <p className="text-xs text-muted">{kpi.label}</p>
                <p className="mt-2 text-2xl font-semibold">{formatKpi(metrics.data.values[kpi.id])}</p>
                <p className="mt-2 text-xs text-muted">{kpi.detail}</p>
              </article>
            ))}
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <ChartCard title="Discovery activity" points={metrics.data.discovery} empty="No companies were created in this range." />
            <ChartCard title="Sales activity" points={metrics.data.sales} empty="No deals were created in this range." />
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <ListCard title="Recent opportunities" rows={metrics.data.recentDeals} empty="No deals are stored." />
            <ListCard title="Recent conversations" rows={metrics.data.recentConversations} empty="No conversations are stored." />
            <ListCard title="Upcoming follow-ups" rows={metrics.data.followUps} empty="No tasks are stored." />
            <ListCard title="Recent agent activity" rows={metrics.data.agentRuns} empty="No agent runs are stored." />
            <ListCard title="AI recommendations" rows={metrics.data.recommendations} empty="No recommendations have been stored." />
            <ListCard title="Campaigns" rows={metrics.data.campaigns} empty="No campaigns are stored." />
          </div>
        </>
      ) : null}
    </div>
  );
}

function ChartCard({ title, points, empty }: { title: string; points: Array<{ date: string; count: number }>; empty: string }) {
  return (
    <section className="border border-line bg-surface p-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {points.length === 0 ? <div className="mt-3"><EmptyState title="No activity" body={empty} /></div> : (
        <div className="mt-3 h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={points}>
              <XAxis dataKey="date" stroke="#A1A1AA" fontSize={12} />
              <YAxis allowDecimals={false} stroke="#A1A1AA" fontSize={12} />
              <Tooltip />
              <Bar dataKey="count" fill="#E8112D" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function ListCard({ title, rows, empty }: { title: string; rows: string[]; empty: string }) {
  return (
    <section className="border border-line bg-surface p-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.length === 0 ? <div className="mt-3"><EmptyState title="Nothing here" body={empty} /></div> : (
        <ul className="mt-3 grid gap-2 text-sm">{rows.map((row) => <li key={row}>{row}</li>)}</ul>
      )}
    </section>
  );
}

function resolveRange(preset: DatePreset, customStart: string, customEnd: string) {
  if (preset !== "custom") {
    const start = startOfRange(preset);
    const end = new Date();
    end.setSeconds(0, 0);
    return { start, end };
  }
  const parsed = customRangeSchema.safeParse({ start: customStart, end: customEnd });
  if (!parsed.success) return null;
  return { start: new Date(`${parsed.data.start}T00:00:00`), end: new Date(`${parsed.data.end}T23:59:59`) };
}

function formatKpi(value: number | string | undefined) {
  if (value === undefined) return "—";
  return value;
}

const READ_CAP = 200;

async function readSince(orgId: string, path: string, start: Date) {
  const snap = await getDocs(
    query(
      collection(firestore!, "organizations", orgId, path),
      where("createdAt", ">=", Timestamp.fromDate(start)),
      orderBy("createdAt", "desc"),
      limit(READ_CAP),
    ),
  );
  return snap.docs;
}

function fieldEquals(docs: QueryDocumentSnapshot[], field: string, value: string) {
  return docs.filter((item) => item.data()[field] === value).length;
}

function counted(count: number, capped: boolean) {
  return capped ? `${count}+` : count;
}

async function loadDashboard(orgId: string, start: Date, end: Date) {
  const companies = await readSince(orgId, "companies", start);
  const deals = await readSince(orgId, "deals", start);
  const contacts = await readSince(orgId, "contacts", start);
  const messages = await readSince(orgId, "messages", start);
  const conversations = await readSince(orgId, "conversations", start);
  const followUps = await upcomingFollowUps(orgId);
  const agentRuns = await readSince(orgId, "agentRuns", start);
  const recommendations = await readSince(orgId, "recommendations", start);
  const campaigns = await readSince(orgId, "campaigns", start);
  const companiesCapped = companies.length === READ_CAP;
  const dealsCapped = deals.length === READ_CAP;
  const contactsCapped = contacts.length === READ_CAP;
  const messagesCapped = messages.length === READ_CAP;
  const positiveReplies = messages.filter((item) => {
    const data = item.data();
    return data.direction === "inbound" && POSITIVE_CLASSIFICATIONS.includes(data.classification);
  }).length;
  return {
    values: {
      businessesDiscovered: counted(companies.length, companiesCapped),
      qualifiedProspects: counted(fieldEquals(companies, "qualification", "qualified"), companiesCapped),
      highPriorityOpportunities: counted(fieldEquals(deals, "priority", "high"), dealsCapped),
      contactsDiscovered: counted(contacts.length, contactsCapped),
      verifiedEmails: counted(fieldEquals(contacts, "verificationStatus", "verified"), contactsCapped),
      emailsSent: counted(fieldEquals(messages, "status", "sent"), messagesCapped),
      emailsDelivered: counted(fieldEquals(messages, "status", "delivered"), messagesCapped),
      replies: counted(fieldEquals(messages, "direction", "inbound"), messagesCapped),
      positiveReplies: counted(positiveReplies, messagesCapped),
      meetingsBooked: counted(fieldEquals(deals, "stage", "meeting_booked"), dealsCapped),
      dealsWon: counted(fieldEquals(deals, "stage", "won"), dealsCapped),
      pipelineValue: pipelineValue(deals),
    } as Record<string, number | string>,
    discovery: bucketByDay(datesOf(companies), start, end),
    sales: bucketByDay(datesOf(deals), start, end),
    recentDeals: labels(deals, "name"),
    recentConversations: labels(conversations, "subject"),
    followUps,
    agentRuns: labels(agentRuns, "objective"),
    recommendations: labels(recommendations, "title"),
    campaigns: labels(campaigns, "name"),
  };
}

function labels(docs: QueryDocumentSnapshot[], field: string) {
  return docs.slice(0, 5).map((item) => String(item.data()[field] ?? item.id));
}

function datesOf(docs: QueryDocumentSnapshot[]) {
  return docs.map((item) => {
    const value = item.data().createdAt;
    return typeof value?.toDate === "function" ? value.toDate() : new Date();
  });
}

async function upcomingFollowUps(orgId: string) {
  const snap = await getDocs(
    query(
      collection(firestore!, "organizations", orgId, "tasks"),
      where("dueAt", ">=", Timestamp.fromDate(new Date())),
      orderBy("dueAt", "asc"),
      limit(5),
    ),
  );
  return snap.docs.map((item) => String(item.data().title ?? item.id));
}

function pipelineValue(docs: QueryDocumentSnapshot[]) {
  const open = docs.map((item) => item.data()).filter((deal) => deal.stage !== "won" && deal.stage !== "lost");
  const currencies = new Set(open.map((deal) => deal.currency).filter((currency) => typeof currency === "string" && currency));
  if (currencies.size > 1) return "Mixed currencies";
  const total = open.reduce((sum, deal) => sum + (typeof deal.estimatedValue === "number" ? deal.estimatedValue : 0), 0);
  const currency = [...currencies][0] ?? "";
  const suffix = docs.length === READ_CAP ? " (first 200 deals)" : "";
  return `${currency ? `${currency} ` : ""}${total}${suffix}`.trim();
}
