import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { httpUrlSchema } from "@shared/profile";
import { Banner, Button, Field, PageHeader, controlClass } from "@/components/ui";
import { callFunction, errorMessage } from "@/lib/callables";
import { useSession } from "@/features/session/session";

const schema = z.object({
  name: z.string().trim().min(2, "Enter the organisation name.").max(80),
  websiteUrl: httpUrlSchema,
});

export function OnboardingPage() {
  const { user, memberships, refreshMemberships } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const creatingNew = params.get("new") === "1";
  const submitting = useRef(false);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { name: "", websiteUrl: "https://" } });

  if (!submitting.current && !creatingNew && memberships.length > 0) {
    const unconfirmed = memberships.some((item) => item.profileStatus !== "confirmed");
    return <Navigate to={unconfirmed ? "/onboarding/profile-review" : "/dashboard"} replace />;
  }

  return (
    <div className="mx-auto grid min-h-svh max-w-xl content-center gap-6 px-6 py-16">
      <PageHeader
        title="Create an organisation"
        body="Enter the organisation name and its website. The server fetches the site and, when Gemini is configured, proposes a profile with evidence. If the site cannot be read, you will enter the profile yourself."
      />
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit(async (values) => {
          submitting.current = true;
          try {
            const created = await callFunction<{ orgId: string }>("createOrganization", {
              name: values.name,
              websiteUrl: values.websiteUrl,
              displayName: user?.displayName ?? undefined,
            });
            await refreshMemberships();
            await callFunction("startProfileExtraction", { orgId: created.orgId });
            navigate("/onboarding/profile-review");
          } catch (error) {
            submitting.current = false;
            form.setError("root", { message: errorMessage(error) });
          }
        })}
      >
        <Field label="Organisation name" error={form.formState.errors.name?.message}>
          <input className={controlClass} {...form.register("name")} />
        </Field>
        <Field label="Website URL" error={form.formState.errors.websiteUrl?.message} hint="The crawler blocks private and local addresses.">
          <input className={controlClass} {...form.register("websiteUrl")} />
        </Field>
        {form.formState.errors.root ? <Banner tone="danger">{form.formState.errors.root.message}</Banner> : null}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Creating and reading the website" : "Continue"}
        </Button>
      </form>
      {!creatingNew && memberships.length > 0 ? (
        <Button variant="secondary" onClick={() => navigate("/onboarding/profile-review")}>
          Review the current profile
        </Button>
      ) : null}
    </div>
  );
}
