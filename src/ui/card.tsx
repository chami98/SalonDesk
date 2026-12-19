import * as React from "react";
import { cn } from "@/lib/utils";

export const cardClass = "rounded-xl border bg-card shadow-card";

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn(cardClass, "p-4", className)} {...props} />;
}
