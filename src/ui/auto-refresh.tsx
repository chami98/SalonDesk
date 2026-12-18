"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-reads the page on a timer, for screens nobody touches. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (navigator.onLine) router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
