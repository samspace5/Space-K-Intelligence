import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-accent text-white hover:brightness-110",
    secondary: "border border-line bg-surface text-ink hover:bg-elevated",
    ghost: "text-muted hover:bg-surface hover:text-ink",
    danger: "border border-danger text-danger hover:bg-danger/10",
  }[variant];
  return (
    <button
      type={type}
      className={cn("inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50", styles, className)}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {error ? <span className="text-danger">{error}</span> : hint ? <span className="text-muted">{hint}</span> : null}
    </label>
  );
}

export const controlClass = "w-full border border-line bg-bg px-3 py-2 text-sm text-ink placeholder:text-muted";

export function Banner({ tone = "info", children }: { tone?: "info" | "warning" | "danger"; children: ReactNode }) {
  const styles = {
    info: "border-line text-muted",
    warning: "border-warning text-warning",
    danger: "border-danger text-danger",
  }[tone];
  return <div className={cn("border px-3 py-2 text-sm", styles)}>{children}</div>;
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="border border-dashed border-line px-4 py-8">
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="mt-1 max-w-xl text-sm text-muted">{body}</p>
    </div>
  );
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin border-2 border-line border-t-accent" aria-label="Loading" />;
}

export function FullScreenStatus({ title, body }: { title: string; body?: string }) {
  return (
    <div className="grid min-h-svh place-items-center bg-bg px-6 text-ink">
      <div className="max-w-md">
        <p className="text-xs tracking-[0.16em] text-accent uppercase">Space K Intelligence</p>
        <h1 className="mt-3 text-2xl font-semibold">{title}</h1>
        {body ? <p className="mt-2 text-sm text-muted">{body}</p> : <Spinner />}
      </div>
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ai" | "ok" }) {
  const styles = {
    neutral: "border-line text-muted",
    ai: "border-warning text-warning",
    ok: "border-success text-success",
  }[tone];
  return <span className={cn("inline-flex border px-1.5 py-0.5 text-[11px] tracking-wide uppercase", styles)}>{children}</span>;
}

export function PageHeader({ title, body, actions }: { title: string; body?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {body ? <p className="mt-1 max-w-2xl text-sm text-muted">{body}</p> : null}
      </div>
      {actions}
    </div>
  );
}
