import Link from "next/link";
import { cn } from "@/lib/utils";

const group = "flex gap-1 overflow-x-auto rounded-xl bg-secondary p-1";
const item = (active: boolean) =>
  cn(
    "flex min-h-12 flex-1 items-center justify-center rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150",
    active ? "bg-card text-primary shadow-card" : "text-muted-foreground hover:text-foreground",
  );

/** A tab-like choice of views. With `href` the options are links, otherwise buttons. */
export function Segmented({ label, options, value, onChange }: {
  label: string;
  options: { value: string; label: React.ReactNode; href?: string }[];
  value: string;
  onChange?: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className={group}>
      {options.map((o) =>
        o.href ? (
          <Link key={o.value} href={o.href} aria-current={o.value === value ? "page" : undefined} className={item(o.value === value)}>{o.label}</Link>
        ) : (
          <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange?.(o.value)} className={item(o.value === value)}>{o.label}</button>
        ),
      )}
    </div>
  );
}
