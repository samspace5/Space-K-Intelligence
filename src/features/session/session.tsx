import { onAuthStateChanged, type User } from "firebase/auth";
import { collection, getDocs } from "firebase/firestore";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Role } from "@shared/profile";
import { callFunction } from "@/lib/callables";
import { auth, firestore } from "@/lib/firebase";

export type Membership = {
  orgId: string;
  name: string;
  role: Role;
  profileStatus: string;
};

type SessionValue = {
  user: User | null;
  ready: boolean;
  memberships: Membership[];
  activeOrgId: string | null;
  activeMembership: Membership | null;
  setActiveOrgId: (orgId: string) => void;
  refreshMemberships: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

async function loadMemberships(uid: string) {
  if (!firestore) return [];
  const snap = await getDocs(collection(firestore, "users", uid, "memberships"));
  return snap.docs.map((item) => item.data() as Membership);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(null);

  async function refreshMemberships(uid = user?.uid) {
    if (!uid) return;
    const loaded = await loadMemberships(uid);
    setMemberships(loaded);
    setActiveOrgIdState((current) => {
      const stored = localStorage.getItem("ski.activeOrgId");
      const candidate = current ?? stored;
      const next = loaded.find((item) => item.orgId === candidate)?.orgId ?? loaded[0]?.orgId ?? null;
      if (next) localStorage.setItem("ski.activeOrgId", next);
      return next;
    });
  }

  useEffect(() => {
    if (!auth) {
      setReady(true);
      return;
    }
    return onAuthStateChanged(auth, async (next) => {
      setUser(next);
      if (!next) {
        setMemberships([]);
        setActiveOrgIdState(null);
        setReady(true);
        return;
      }
      try {
        await callFunction("bootstrapUser", { displayName: next.displayName ?? undefined });
      } catch (error) {
        console.error("bootstrap failed", error);
      }
      const loaded = await loadMemberships(next.uid);
      setMemberships(loaded);
      const stored = localStorage.getItem("ski.activeOrgId");
      const nextOrg = loaded.find((item) => item.orgId === stored)?.orgId ?? loaded[0]?.orgId ?? null;
      if (nextOrg) localStorage.setItem("ski.activeOrgId", nextOrg);
      setActiveOrgIdState(nextOrg);
      setReady(true);
    });
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      user,
      ready,
      memberships,
      activeOrgId,
      activeMembership: memberships.find((item) => item.orgId === activeOrgId) ?? null,
      setActiveOrgId: (orgId) => {
        localStorage.setItem("ski.activeOrgId", orgId);
        setActiveOrgIdState(orgId);
      },
      refreshMemberships: () => refreshMemberships(),
    }),
    [user, ready, memberships, activeOrgId],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("Session is unavailable.");
  return value;
}
