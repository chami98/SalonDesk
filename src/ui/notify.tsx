"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Toast } from "./toast";

const Ctx = createContext<(message: string) => void>(() => {});

/** Says that something was saved. It outlives the panel or screen that did the saving. */
export const useNotify = () => useContext(Ctx);

export function NotifyProvider({ children }: { children: React.ReactNode }) {
  const [note, setNote] = useState<{ id: number; message: string }>();
  const notify = useCallback((message: string) => setNote((last) => ({ id: (last?.id ?? 0) + 1, message })), []);
  return (
    <Ctx.Provider value={notify}>
      {children}
      {note && <Toast key={note.id}>{note.message}</Toast>}
    </Ctx.Provider>
  );
}
