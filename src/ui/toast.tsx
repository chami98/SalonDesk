"use client";

import { Check, Info } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * A short confirmation that floats above the page and leaves on its own.
 * Give it a new `key` for each new message.
 */
export function Toast({ children, action, tone = "success", ms = 5000 }: { children: React.ReactNode; action?: React.ReactNode; tone?: "success" | "info"; ms?: number }) {
  const [shown, setShown] = useState(true);
  const held = useRef(false);
  useEffect(() => {
    // Waits while the pointer or keyboard is on it, so Undo is never pulled away.
    const timer = setInterval(() => !held.current && setShown(false), ms);
    return () => clearInterval(timer);
  }, [ms]);
  if (!shown) return null;
  const Icon = tone === "success" ? Check : Info;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-h)+1rem)] z-50 flex justify-center px-4 print:hidden">
      <div
        onPointerEnter={() => (held.current = true)}
        onPointerLeave={() => (held.current = false)}
        onFocus={() => (held.current = true)}
        onBlur={() => (held.current = false)}
        className="pointer-events-auto flex min-h-12 max-w-md items-center gap-3 rounded-xl border bg-card px-4 py-2 shadow-overlay"
      >
        <Icon className={tone === "success" ? "size-5 shrink-0 text-success" : "size-5 shrink-0 text-info"} aria-hidden />
        <p role="status">{children}</p>
        {action}
      </div>
    </div>
  );
}
