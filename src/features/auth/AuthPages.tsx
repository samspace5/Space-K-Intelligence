import { zodResolver } from "@hookform/resolvers/zod";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Banner, Button, Field, controlClass } from "@/components/ui";
import { errorMessage } from "@/lib/callables";
import { auth, firebaseConfigured, useEmulators } from "@/lib/firebase";
import { useSession } from "@/features/session/session";

const registerSchema = z.object({
  displayName: z.string().trim().min(2, "Enter your name.").max(80),
  email: z.string().trim().email("Enter a valid email."),
  password: z.string().min(8, "Use at least 8 characters.").max(200),
});

const loginSchema = registerSchema.pick({ email: true, password: true });

function AuthFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh bg-bg text-ink lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hidden border-r border-line px-12 py-16 lg:block">
        <p className="text-xs tracking-[0.16em] text-accent uppercase">Space K Intelligence</p>
        <h1 className="mt-6 max-w-md text-4xl font-semibold">Find businesses with a reason to buy.</h1>
        <p className="mt-4 max-w-md text-sm text-muted">
          Any B2B organisation starts by confirming a profile built from its own website. Space K is the first tenant, not the only market.
        </p>
      </section>
      <section className="px-6 py-16">
        <div className="mx-auto grid w-full max-w-md gap-6">
          {useEmulators ? <Banner tone="warning">Local emulator sign-in. These accounts are not production users.</Banner> : null}
          {!firebaseConfigured ? <Banner tone="danger">Firebase is not configured. Add the web config or run the emulators.</Banner> : null}
          <h2 className="text-2xl font-semibold">{title}</h2>
          {children}
        </div>
      </section>
    </div>
  );
}

export function LoginPage() {
  const { user, memberships, ready } = useSession();
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  if (ready && user) return <Navigate to={memberships.length ? "/dashboard" : "/onboarding"} replace />;
  return (
    <AuthFrame title="Sign in">
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit(async (values) => {
          if (!auth) return;
          try {
            await signInWithEmailAndPassword(auth, values.email, values.password);
            navigate("/dashboard");
          } catch (error) {
            form.setError("root", { message: authError(error) });
          }
        })}
      >
        <Field label="Email" error={form.formState.errors.email?.message}>
          <input className={controlClass} type="email" autoComplete="email" {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          <input className={controlClass} type="password" autoComplete="current-password" {...form.register("password")} />
        </Field>
        {form.formState.errors.root ? <Banner tone="danger">{form.formState.errors.root.message}</Banner> : null}
        <Button type="submit" disabled={form.formState.isSubmitting || !firebaseConfigured}>
          {form.formState.isSubmitting ? "Signing in" : "Sign in"}
        </Button>
      </form>
      <p className="text-sm text-muted">
        No account yet? <Link to="/register">Create one</Link>
      </p>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const { user, ready } = useSession();
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: "", email: "", password: "" },
  });
  if (ready && user) return <Navigate to="/onboarding" replace />;
  return (
    <AuthFrame title="Create an account">
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit(async (values) => {
          if (!auth) return;
          try {
            const credential = await createUserWithEmailAndPassword(auth, values.email, values.password);
            await updateProfile(credential.user, { displayName: values.displayName });
            navigate("/onboarding");
          } catch (error) {
            form.setError("root", { message: authError(error) });
          }
        })}
      >
        <Field label="Name" error={form.formState.errors.displayName?.message}>
          <input className={controlClass} autoComplete="name" {...form.register("displayName")} />
        </Field>
        <Field label="Email" error={form.formState.errors.email?.message}>
          <input className={controlClass} type="email" autoComplete="email" {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          <input className={controlClass} type="password" autoComplete="new-password" {...form.register("password")} />
        </Field>
        {form.formState.errors.root ? <Banner tone="danger">{form.formState.errors.root.message}</Banner> : null}
        <Button type="submit" disabled={form.formState.isSubmitting || !firebaseConfigured}>
          {form.formState.isSubmitting ? "Creating account" : "Create account"}
        </Button>
      </form>
      <p className="text-sm text-muted">
        Already registered? <Link to="/login">Sign in</Link>
      </p>
    </AuthFrame>
  );
}

function authError(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? String((error as { code: string }).code) : "";
  if (code.includes("email-already-in-use")) return "That email is already registered.";
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) return "Those credentials do not match.";
  if (code.includes("weak-password")) return "Use at least 8 characters.";
  if (code.includes("invalid-email")) return "Enter a valid email.";
  return errorMessage(error);
}
