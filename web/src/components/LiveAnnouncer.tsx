"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Politeness = "polite" | "assertive";
type Announce = (message: string, politeness?: Politeness) => void;

/** Long enough for screen readers to notice the region was cleared, so a repeated message is read again. */
const REANNOUNCE_DELAY_MS = 100;

const AnnouncerContext = createContext<Announce>(() => undefined);

/**
 * Two visually hidden live regions (polite and assertive) that exist from the first render, which is what
 * makes screen readers reliably read what is put in them later. Components call `useAnnounce()` to report
 * the progress of things that happen out of view, such as a transaction confirming.
 */
export function LiveAnnouncerProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Record<Politeness, string>>({ polite: "", assertive: "" });
  const timers = useRef<Partial<Record<Politeness, ReturnType<typeof setTimeout>>>>({});

  const announce = useCallback<Announce>((message, politeness = "polite") => {
    setMessages((m) => ({ ...m, [politeness]: "" }));
    clearTimeout(timers.current[politeness]);
    timers.current[politeness] = setTimeout(() => setMessages((m) => ({ ...m, [politeness]: message })), REANNOUNCE_DELAY_MS);
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach((t) => clearTimeout(t));
  }, []);

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {messages.polite}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {messages.assertive}
      </div>
    </AnnouncerContext.Provider>
  );
}

/** `announce(message, "polite" | "assertive")` for screen-reader users. A no-op outside the provider. */
export function useAnnounce(): Announce {
  return useContext(AnnouncerContext);
}
