import { useQuery } from "@tanstack/react-query";
import { doc, getDoc } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import { useSession } from "./session";

export type OrgRecord = {
  id: string;
  name: string;
  websiteUrl: string;
  profileStatus: string;
  confirmedVersionId: string | null;
  draftVersionId: string | null;
  outreachScope: string;
};

export function useOrg() {
  const { activeOrgId } = useSession();
  return useQuery({
    queryKey: ["org", activeOrgId],
    enabled: Boolean(activeOrgId && firestore),
    queryFn: async () => {
      const snap = await getDoc(doc(firestore!, "organizations", activeOrgId!));
      if (!snap.exists()) throw new Error("That organisation was not found.");
      const data = snap.data();
      return {
        id: snap.id,
        name: String(data.name ?? ""),
        websiteUrl: String(data.websiteUrl ?? ""),
        profileStatus: String(data.profileStatus ?? "unconfirmed"),
        confirmedVersionId: (data.confirmedVersionId as string | null) ?? null,
        draftVersionId: (data.draftVersionId as string | null) ?? null,
        outreachScope: String(data.outreachScope ?? "b2b"),
      } satisfies OrgRecord;
    },
  });
}
