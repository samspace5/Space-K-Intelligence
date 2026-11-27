import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { FullScreenStatus } from "@/components/ui";
import { AppShell } from "@/components/navigation/AppShell";
import { LoginPage, RegisterPage } from "@/features/auth/AuthPages";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { UnavailableModulePage } from "@/features/modules/UnavailableModulePage";
import { OnboardingPage } from "@/features/onboarding/OnboardingPage";
import { ProfileReviewPage } from "@/features/onboarding/ProfileReviewPage";
import { useOrg } from "@/features/session/org";
import { useSession } from "@/features/session/session";
import { BillingPage, IntegrationsPage, SettingsLayout, SettingsProfilePage, TeamPage } from "@/features/settings/SettingsPages";
import { firebaseConfigured } from "@/lib/firebase";

function RequireAuth() {
  const { user, ready } = useSession();
  const location = useLocation();
  if (!firebaseConfigured) return <FullScreenStatus title="Firebase is not configured" body="Set the web configuration or enable the local emulators." />;
  if (!ready) return <FullScreenStatus title="Checking your session" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function RequireOrg() {
  const { memberships, ready } = useSession();
  if (!ready) return <FullScreenStatus title="Loading organisations" />;
  if (memberships.length === 0) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

function RequireConfirmed() {
  const org = useOrg();
  if (org.isLoading) return <FullScreenStatus title="Loading the organisation" />;
  if (org.isError) return <FullScreenStatus title="This organisation could not be opened" body="Your account may not be a member." />;
  if (org.data?.profileStatus !== "confirmed") return <Navigate to="/onboarding/profile-review" replace />;
  return <Outlet />;
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route element={<RequireOrg />}>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/onboarding/profile-review" element={<ProfileReviewPage />} />
            <Route path="/settings" element={<SettingsLayout />}>
              <Route index element={<Navigate to="profile" replace />} />
              <Route path="profile" element={<SettingsProfilePage />} />
              <Route path="team" element={<TeamPage />} />
              <Route path="integrations" element={<IntegrationsPage />} />
              <Route path="billing" element={<BillingPage />} />
            </Route>
            <Route element={<RequireConfirmed />}>
              <Route path="/discover" element={<UnavailableModulePage moduleId="discover" />} />
              <Route path="/opportunities" element={<UnavailableModulePage moduleId="opportunities" />} />
              <Route path="/companies/:companyId" element={<UnavailableModulePage moduleId="discover" />} />
              <Route path="/signals" element={<UnavailableModulePage moduleId="signals" />} />
              <Route path="/signals/:signalRunId" element={<UnavailableModulePage moduleId="signals" />} />
              <Route path="/contacts" element={<UnavailableModulePage moduleId="contacts" />} />
              <Route path="/contacts/:contactId" element={<UnavailableModulePage moduleId="contacts" />} />
              <Route path="/campaigns" element={<UnavailableModulePage moduleId="campaigns" />} />
              <Route path="/campaigns/new" element={<UnavailableModulePage moduleId="campaigns" />} />
              <Route path="/campaigns/:campaignId" element={<UnavailableModulePage moduleId="campaigns" />} />
              <Route path="/conversations" element={<UnavailableModulePage moduleId="conversations" />} />
              <Route path="/conversations/:conversationId" element={<UnavailableModulePage moduleId="conversations" />} />
              <Route path="/pipeline" element={<UnavailableModulePage moduleId="pipeline" />} />
              <Route path="/deals/:dealId" element={<UnavailableModulePage moduleId="pipeline" />} />
              <Route path="/assistant" element={<UnavailableModulePage moduleId="assistant" />} />
              <Route path="/analytics" element={<UnavailableModulePage moduleId="analytics" />} />
            </Route>
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<FullScreenStatus title="That page does not exist" body="Return to the overview." />} />
    </Routes>
  );
}
