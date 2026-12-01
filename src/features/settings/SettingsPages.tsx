import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { collection, getDocs } from "firebase/firestore";
import { useForm } from "react-hook-form";
import { NavLink, Outlet } from "react-router-dom";
import { z } from "zod";
import { ROLES, type Role } from "@shared/profile";
import { canManageTeam, canViewBilling } from "@shared/permissions";
import { Banner, Button, EmptyState, Field, PageHeader, Spinner, controlClass } from "@/components/ui";
import { ProfileReviewPage } from "@/features/onboarding/ProfileReviewPage";
import { useOrg } from "@/features/session/org";
import { useSession } from "@/features/session/session";
import { callFunction, errorMessage } from "@/lib/callables";
import { firestore } from "@/lib/firebase";

const links = [
  ["/settings/profile", "Profile"],
  ["/settings/team", "Team"],
  ["/settings/integrations", "Integrations"],
  ["/settings/billing", "Billing"],
] as const;

export function SettingsLayout() {
  return (
    <div>
      <PageHeader title="Settings" body="Organisation profile, team, and deployment credentials." />
      <div className="mb-6 flex flex-wrap gap-2">
        {links.map(([to, label]) => (
          <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "border border-accent px-3 py-1.5 text-sm" : "border border-line px-3 py-1.5 text-sm text-muted")}>
            {label}
          </NavLink>
        ))}
      </div>
      <Outlet />
    </div>
  );
}

export function SettingsProfilePage() {
  return <ProfileReviewPage />;
}

const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email."),
  role: z.enum(ROLES),
});

export function TeamPage() {
  const org = useOrg();
  const { activeMembership } = useSession();
  const queryClient = useQueryClient();
  const allowed = activeMembership ? canManageTeam(activeMembership.role) : false;
  const members = useQuery({
    queryKey: ["members", org.data?.id],
    enabled: Boolean(org.data && firestore && allowed),
    queryFn: async () => {
      const snap = await getDocs(collection(firestore!, "organizations", org.data!.id, "members"));
      return snap.docs.map((item) => ({ id: item.id, ...(item.data() as { email?: string; role?: Role; displayName?: string }) }));
    },
  });
  const invites = useQuery({
    queryKey: ["invites", org.data?.id],
    enabled: Boolean(org.data && firestore && allowed),
    queryFn: async () => {
      const snap = await getDocs(collection(firestore!, "organizations", org.data!.id, "invites"));
      return snap.docs.map((item) => ({ id: item.id, ...(item.data() as { email?: string; role?: Role; status?: string }) }));
    },
  });
  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { email: "", role: "member" } });
  if (!allowed) return <EmptyState title="Team management is limited" body="Only an owner or admin can invite or remove members." />;
  return (
    <div className="grid gap-6">
      <Banner>Invites are stored for 7 days and are not emailed. There is no invite link. Tell the person to register or sign in with this exact address. A different address cannot use the invite, and an accepted or expired invite cannot be used again.</Banner>
      <form
        className="grid gap-3 md:grid-cols-[1fr_10rem_auto]"
        onSubmit={form.handleSubmit(async (values) => {
          try {
            await callFunction("inviteMember", { orgId: org.data!.id, email: values.email, role: values.role });
            form.reset({ email: "", role: "member" });
            await queryClient.invalidateQueries({ queryKey: ["invites", org.data!.id] });
          } catch (error) {
            form.setError("root", { message: errorMessage(error) });
          }
        })}
      >
        <Field label="Email" error={form.formState.errors.email?.message}>
          <input className={controlClass} type="email" {...form.register("email")} />
        </Field>
        <Field label="Role">
          <select className={controlClass} {...form.register("role")}>
            {ROLES.map((role) => (
              <option key={role} value={role} disabled={activeMembership?.role === "admin" && role === "owner"}>
                {role}
              </option>
            ))}
          </select>
        </Field>
        <div className="self-end">
          <Button type="submit" disabled={form.formState.isSubmitting}>Save invite</Button>
        </div>
      </form>
      {form.formState.errors.root ? <Banner tone="danger">{form.formState.errors.root.message}</Banner> : null}
      {members.isLoading ? <Spinner /> : null}
      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">Members</h2>
        {members.data?.length === 0 ? <EmptyState title="No members" body="Membership records will appear here." /> : null}
        {members.data?.map((member) => (
          <div key={member.id} className="flex items-center justify-between border border-line px-3 py-2 text-sm">
            <span>{member.displayName || member.email} · {member.role}</span>
            <Button
              variant="danger"
              onClick={() => void callFunction("removeMember", { orgId: org.data!.id, memberId: member.id }).then(() => members.refetch())}
            >
              Remove
            </Button>
          </div>
        ))}
      </section>
      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">Invites</h2>
        {invites.data?.filter((invite) => invite.status === "pending").length === 0 ? <EmptyState title="No pending invites" body="Saved invites that have not been accepted appear here." /> : null}
        {invites.data?.filter((invite) => invite.status === "pending").map((invite) => (
          <div key={invite.id} className="flex items-center justify-between border border-line px-3 py-2 text-sm">
            <span>{invite.email} · {invite.role} · not emailed</span>
            <Button variant="secondary" onClick={() => void callFunction("revokeInvite", { orgId: org.data!.id, inviteId: invite.id }).then(() => invites.refetch())}>Revoke</Button>
          </div>
        ))}
      </section>
    </div>
  );
}

export function IntegrationsPage() {
  const org = useOrg();
  const { activeMembership } = useSession();
  const allowed = activeMembership ? canViewBilling(activeMembership.role) : false;
  const status = useQuery({
    queryKey: ["integrations", org.data?.id],
    enabled: Boolean(org.data && allowed),
    queryFn: () => callFunction<{ scope: string; note?: string; providers: Array<{ id: string; label: string; configured: boolean; tested: boolean }> }>("getIntegrationStatus", { orgId: org.data!.id }),
  });
  if (!allowed) return <EmptyState title="Integrations are limited" body="Only an owner or admin can view deployment credentials." />;
  if (status.isLoading) return <Spinner />;
  if (status.isError) return <Banner tone="danger">{errorMessage(status.error)}</Banner>;
  return (
    <div className="grid gap-3">
      <Banner>{status.data?.note}</Banner>
      {status.data?.providers.map((provider) => (
        <article key={provider.id} className="flex items-center justify-between border border-line px-3 py-3 text-sm">
          <span>{provider.label}</span>
          <span className="text-muted">{provider.configured ? "Credential present" : "Credential not set"} · {provider.tested ? "Tested" : "No live test"}</span>
        </article>
      ))}
    </div>
  );
}

export function BillingPage() {
  const { activeMembership } = useSession();
  if (!activeMembership || !canViewBilling(activeMembership.role)) {
    return <EmptyState title="Billing is limited" body="Only an owner or admin can view billing." />;
  }
  return <EmptyState title="Billing is not connected" body="No payment provider is configured. Nothing on this page charges a card." />;
}
