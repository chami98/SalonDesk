"use client";

import { useEffect } from "react";

export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const dev = process.env.NODE_ENV !== "production";
    void navigator.serviceWorker
      .register(dev ? "/sw.js?dev=1" : "/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((r) => r.active?.postMessage("warm"))
      .catch(() => {});
  }, []);
  return null;
}
