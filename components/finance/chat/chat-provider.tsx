"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useCallback, useMemo, useState } from "react";

import { ChatContext } from "@/components/finance/chat/chat-context";
import { useChatAvailability } from "@/hooks/use-chat-availability";
import { CHAT_ENDPOINT } from "@/lib/chat/client";
import type { ChatPanelState, ChatProviderProps } from "@/lib/interfaces/components/chat";

const transport = new DefaultChatTransport({ api: CHAT_ENDPOINT });

/**
 * Conversation state lives only in memory: reloading the page starts a new one, so no financial text is stored.
 * Mounted inside the shell, which only renders after sign-in and PIN. Demo mode has no AI provider, so the chat opens
 * straight on the setup notice and never calls the API.
 */
export function ChatProvider({ demoMode, children }: ChatProviderProps) {
  const [open, setOpen] = useState(false);
  const { availability, local } = useChatAvailability(open, demoMode);
  const { messages, sendMessage, status, stop, setMessages, error, clearError } = useChat({ transport });

  const send = useCallback((text: string) => {
    const trimmed = text.trim();
    if (trimmed) void sendMessage({ text: trimmed });
  }, [sendMessage]);
  const reset = useCallback(() => { stop(); setMessages([]); clearError(); }, [stop, setMessages, clearError]);

  const value = useMemo<ChatPanelState>(() => ({
    open, setOpen, availability, local, messages, send, stop, reset,
    busy: status === "submitted" || status === "streaming",
    error: error ? "Não foi possível obter a resposta. Tente novamente." : null,
  }), [open, availability, local, messages, send, stop, reset, status, error]);

  return <ChatContext value={value}>{children}</ChatContext>;
}
