import { signOut } from "firebase/auth";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { Bell, BarChart3, Bot, ChevronLeft, Columns3, LogOut, Menu, MessagesSquare, Radar, Search, Send, Settings, Target, Users, LayoutDashboard } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { z } from "zod";
import { canUseDiscovery } from "@shared/permissions";
import { Badge, cn } from "@/components/ui";
import { auth, firestore, useEmulators } from "@/lib/firebase";
import { useOrg } from "@/features/session/org";
import { useSession } from "@/features/session/session";

const NAV = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard, gated: false },
  { to: "/discover", label: "Discover", icon: Search, gated: true },
  { to: "/opportunities", label: "Opportunities", icon: Target, gated: true },
  { to: "/signals", label: "Signals", icon: Radar, gated: true },
  { to: "/contacts", label: "Contacts", icon: Users, gated: true },
  { to: "/campaigns", label: "Campaigns", icon: Send, gated: true },
  { to: "/conversations", label: "Conversations", icon: MessagesSquare, gated: true },
  { to: "/pipeline", label: "Pipeline", icon: Columns3, gated: true },
  { to: "/assistant", label: "AI Assistant", icon: Bot, gated: true },
  { to: "/analytics", label: "Analytics", icon: BarChart3, gated: true },
  { to: "/settings", label: "Settings", icon: Settings, gated: false },
];

const searchSchema = z.string().trim().min(2).max(80);

export function AppShell() {
  const { user, memberships, activeOrgId, setActiveOrgId } = useSession();
  const org = useOrg();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Array<{ id: string; name: string }> | null>(null);
  const [searchNote, setSearchNote] = useState("");
  const confirmed = canUseDiscovery(org.data?.profileStatus ?? "");

  async function runSearch(value: string) {
    const parsed = searchSchema.safeParse(value);
    setResults(null);
    if (!parsed.success) {
      setSearchNote(value.trim() ? "Enter at least 2 characters." : "");
      return;
    }
    if (!confirmed || !firestore || !activeOrgId) {
      setSearchNote("Confirm the organisation profile before searching records.");
      return;
    }
    const companies = query(
      collection(firestore, "organizations", activeOrgId, "companies"),
      where("name", ">=", parsed.data),
      where("name", "<=", `${parsed.data}\uf8ff`),
      limit(8),
    );
    const snap = await getDocs(companies);
    const found = snap.docs.map((item) => ({ id: item.id, name: String(item.data().name ?? item.id) }));
    setResults(found);
    setSearchNote(found.length === 0 ? "No companies match that name." : "");
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-4 py-4">
        <span className="grid h-8 w-8 place-items-center bg-accent text-xs font-semibold text-white">SK</span>
        {collapsed ? null : (
          <div>
            <p className="text-sm font-semibold">Intelligence</p>
            <p className="text-xs text-muted">B2B prospecting</p>
          </div>
        )}
      </div>
      <nav className="grid gap-1 px-2">
        {NAV.map((item) => {
          const Icon = item.icon;
          const locked = item.gated && !confirmed;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              title={locked ? "Confirm the organisation profile first" : item.label}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 border-l-2 px-3 py-2 text-sm",
                  isActive && !locked ? "border-accent bg-surface text-ink" : "border-transparent text-muted hover:bg-surface hover:text-ink",
                )
              }
            >
              <Icon size={16} />
              {collapsed ? null : <span className="flex-1">{item.label}</span>}
              {locked && !collapsed ? <span className="text-[10px] tracking-wide uppercase">Locked</span> : null}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="min-h-svh bg-bg text-ink">
      {useEmulators ? (
        <div className="border-b border-warning bg-bg-secondary px-4 py-1.5 text-xs text-warning">
          Local emulators and local API. Records on this screen are not production data.
        </div>
      ) : null}
      <div className="flex min-h-svh">
        <aside className={cn("sticky top-0 hidden h-svh shrink-0 border-r border-line bg-bg-secondary md:block", collapsed ? "w-16" : "w-60")}>{sidebar}</aside>
        {mobileOpen ? (
          <div className="fixed inset-0 z-30 md:hidden">
            <button className="absolute inset-0 bg-black/70" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />
            <aside className="relative h-full w-72 border-r border-line bg-bg-secondary">{sidebar}</aside>
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <header className="flex items-center gap-3 border-b border-line px-4 py-3">
            <button className="md:hidden" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
              <Menu size={18} />
            </button>
            <button className="hidden text-muted md:inline" aria-label="Collapse navigation" onClick={() => setCollapsed((value) => !value)}>
              <ChevronLeft size={18} className={collapsed ? "rotate-180" : undefined} />
            </button>
            <label className="min-w-0">
              <span className="sr-only">Organisation</span>
              <select
                className="max-w-48 border border-line bg-bg px-2 py-1.5 text-sm"
                value={activeOrgId ?? ""}
                onChange={(event) => {
                  if (event.target.value === "new") navigate("/onboarding?new=1");
                  else setActiveOrgId(event.target.value);
                }}
              >
                {memberships.map((item) => (
                  <option key={item.orgId} value={item.orgId}>
                    {item.name}
                  </option>
                ))}
                <option value="new">New organisation</option>
              </select>
            </label>
            <form
              className="relative hidden min-w-0 flex-1 md:block"
              onSubmit={(event) => {
                event.preventDefault();
                void runSearch(search);
              }}
            >
              <Search size={14} className="pointer-events-none absolute top-2.5 left-2 text-muted" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search companies"
                className="w-full border border-line bg-bg py-2 pr-3 pl-7 text-sm"
              />
              {results || searchNote ? (
                <div className="absolute z-20 mt-1 w-full border border-line bg-elevated p-2 text-sm">
                  {searchNote ? <p className="text-muted">{searchNote}</p> : null}
                  {results?.map((item) => (
                    <p key={item.id}>{item.name}</p>
                  ))}
                </div>
              ) : null}
            </form>
            <button aria-label="Notifications" className="text-muted" onClick={() => setSearchNote("No notifications are stored.")}>
              <Bell size={18} />
            </button>
            <div className="relative">
              <button className="border border-line px-2 py-1 text-sm" onClick={() => setMenuOpen((value) => !value)}>
                {user?.email ?? "Account"}
              </button>
              {menuOpen ? (
                <div className="absolute right-0 z-20 mt-1 w-48 border border-line bg-elevated p-2 text-sm">
                  <p className="px-2 py-1 text-muted">{org.data?.profileStatus === "confirmed" ? "Profile confirmed" : "Profile unconfirmed"}</p>
                  <button
                    className="flex w-full items-center gap-2 px-2 py-2 hover:bg-surface"
                    onClick={() => {
                      if (auth) void signOut(auth);
                    }}
                  >
                    <LogOut size={14} /> Sign out
                  </button>
                </div>
              ) : null}
            </div>
          </header>
          <main className="px-4 py-6 md:px-8">
            {!confirmed && org.data ? (
              <div className="mb-4">
                <Badge tone="ai">Profile unconfirmed</Badge>
              </div>
            ) : null}
            <Outlet />
          </main>
        </div>
      </div>
      </div>
  );
}
