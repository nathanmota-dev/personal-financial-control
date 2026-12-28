import { useEffect, useState } from "react";

import { AI_SETTINGS_CHANGED, CHAT_ENDPOINT } from "@/lib/chat/client";
import type { ChatConnection } from "@/lib/interfaces/components/chat";

async function loadConnection(): Promise<ChatConnection> {
  try {
    const response = await fetch(CHAT_ENDPOINT, { cache: "no-store" });
    if (!response.ok) return { availability: "unavailable", local: false };
    const { configured, local } = await response.json();
    return { availability: configured ? "ready" : "unconfigured", local: local === true };
  } catch {
    return { availability: "unavailable", local: false };
  }
}

/**
 * Asks the server on every opening and after the AI settings change, so the privacy notice never describes a provider
 * that is no longer in use. A failed check does not close a chat that was already working, but it stops claiming that
 * the data stays on this machine.
 */
export function useChatAvailability(open: boolean, demoMode: boolean): ChatConnection {
  const [connection, setConnection] = useState<ChatConnection>({ availability: demoMode ? "unconfigured" : "loading", local: false });

  useEffect(() => {
    if (demoMode || !open) return;
    let latest = 0;
    const refresh = async () => {
      const request = ++latest;
      const next = await loadConnection();
      if (request !== latest) return;
      setConnection((current) => next.availability === "unavailable" && current.availability === "ready" ? { ...current, local: false } : next);
    };
    void refresh();
    window.addEventListener(AI_SETTINGS_CHANGED, refresh);
    return () => { latest = -1; window.removeEventListener(AI_SETTINGS_CHANGED, refresh); };
  }, [demoMode, open]);

  return connection;
}
