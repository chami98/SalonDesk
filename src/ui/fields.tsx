import { cn } from "@/lib/utils";
import { cardClass } from "./card";
import { Input, Select, Textarea } from "./input";

export { Badge } from "./badge";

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
      <Select {...select}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </Select>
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
      <Textarea {...props} />
    </label>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={cn(cardClass, "flex flex-col gap-3 p-4")}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Collapsed "add" or "edit" area. */
export function Disclosure({ summary, children, open }: { summary: React.ReactNode; children: React.ReactNode; open?: boolean }) {
  return (
    <details className={cardClass} open={open}>
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium text-primary">{summary}</summary>
      <div className="flex flex-col gap-3 border-t p-4">{children}</div>
    </details>
  );
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-3xl font-semibold">{children}</h1>;
}
