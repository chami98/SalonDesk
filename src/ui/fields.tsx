import { cn } from "@/lib/utils";
import { Input } from "./input";

export function Field({ label, hint, ...input }: { label: string; hint?: string; name: string } & React.ComponentProps<"input">) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      <Input {...input} />
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function SelectField({
  label,
  options,
  className,
  ...select
}: { label: string; options: { value: string; label: string }[] } & React.ComponentProps<"select">) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="text-sm font-medium">{label}</span>
      <select className="h-12 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base" {...select}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function CheckField({ label, ...input }: { label: React.ReactNode } & React.ComponentProps<"input">) {
  return (
    <label className="flex min-h-12 items-center gap-3">
      <input type="checkbox" className="size-6 shrink-0 accent-primary" {...input} />
      <span>{label}</span>
    </label>
  );
}

export function TextArea({ label, ...props }: { label: string } & React.ComponentProps<"textarea">) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      <textarea className="min-h-24 rounded-md border border-input bg-transparent p-3 text-base" {...props} />
    </label>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Collapsed "add" or "edit" area. */
export function Disclosure({ summary, children, open }: { summary: React.ReactNode; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="rounded-xl border bg-card" open={open}>
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium text-primary">{summary}</summary>
      <div className="flex flex-col gap-3 border-t p-4">{children}</div>
    </details>
  );
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-2xl font-semibold">{children}</h1>;
}

export function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">{children}</span>;
}
