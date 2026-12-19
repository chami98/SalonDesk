import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "./button";

export function EmptyState(props: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: { href: string; label: string };
}) {
  const Icon = props.icon;
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card/50 p-8 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-7" aria-hidden />
      </span>
      <h2 className="text-lg font-semibold">{props.title}</h2>
      <p className="text-muted-foreground">{props.body}</p>
      {props.action && (
        <Button asChild>
          <Link href={props.action.href}>{props.action.label}</Link>
        </Button>
      )}
    </section>
  );
}
