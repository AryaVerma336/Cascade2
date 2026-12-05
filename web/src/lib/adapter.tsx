"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ADAPTER_URL } from "./env";
import { parseStageEvent, type StageEvent } from "./stage-event";

export { parseStageEvent, type StageEvent };

interface AdapterEvents {
  events: StageEvent[];
  connected: boolean;
}

const AdapterContext = createContext<AdapterEvents>({ events: [], connected: false });

/** Enough history for the activity feed; older stages are dropped. */
const MAX_EVENTS = 200;

/** One SSE connection to the adapter for the whole app; EventSource reconnects on its own. */
export function AdapterEventsProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<StageEvent[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const es = new EventSource(`${ADAPTER_URL}/events`);
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.addEventListener("stage", (msg) => {
      const e = parseStageEvent(msg.data);
      if (!e) return;
      // The adapter replays its buffer on every reconnect: keep one copy of each stage.
      setEvents((prev) => (prev.some((p) => p.id === e.id && p.ts === e.ts) ? prev : [...prev, e].slice(-MAX_EVENTS)));
    });
    return () => es.close();
  }, []);

  const value = useMemo(() => ({ events, connected }), [events, connected]);
  return <AdapterContext.Provider value={value}>{children}</AdapterContext.Provider>;
}

export function useAdapterEvents(): AdapterEvents {
  return useContext(AdapterContext);
}
