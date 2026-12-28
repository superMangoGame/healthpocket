"use client";

import { Chat, useChat, type UIMessage } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { AssistantRuntimeProvider, SimpleTextAttachmentAdapter, type AttachmentAdapter } from "@assistant-ui/react";
import { useAISDKRuntime } from "@assistant-ui/ai-sdk";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiFetch, apiUrl, withProfile } from "@/lib/api";
import { useProfiles } from "@/components/ProfileProvider";

function createDataAttachmentAdapter(): AttachmentAdapter {
  const textAdapter = new SimpleTextAttachmentAdapter();
  return {
    accept: ".txt,.md,.csv,.json,text/plain,text/markdown,text/csv,application/json",
    async add({ file }) {
      if (file.size > 200 * 1024) throw new Error("单个数据文件不能超过 200 KB");
      return textAdapter.add({ file });
    },
    remove: () => textAdapter.remove(),
    send: (attachment) => textAdapter.send(attachment),
  };
}

export interface HealthChatScope {
  garmin_range?: { from: string; to: string } | null;
}

export type ChatThread = { id: string; title: string; updated_at: string; turns: number };

function useProfileChat(profileId: string | null) {
  const scope = useRef<HealthChatScope>({});
  const [chat, setChat] = useState<Chat<UIMessage> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  const list = useCallback(async (signal?: AbortSignal) => {
    if (!profileId) return [];
    return apiFetch<ChatThread[]>(withProfile("/ai/threads", profileId), { signal });
  }, [profileId]);

  // undefined restores the latest thread, null starts an unsaved blank one.
  const open = useCallback(async (target?: string | null) => {
    if (!profileId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setLoading(true);
    setError("");
    try {
      const id = target === undefined ? (await list(signal))[0]?.id : target;
      const messages = id ? await apiFetch<UIMessage[]>(withProfile(`/ai/threads/${id}`, profileId), { signal }) : [];
      if (signal.aborted) return;
      const thread = id || crypto.randomUUID();
      setChat(new Chat({
        id: thread,
        messages,
        transport: new DefaultChatTransport({
          api: apiUrl("/ai/chat"),
          prepareSendMessagesRequest: ({ messages }) => ({
            body: { profile_id: profileId, thread_id: thread, ...scope.current, messages: messages.slice(-1) },
          }),
        }),
      }));
    } catch (reason) {
      if (!signal.aborted) setError(reason instanceof Error ? reason.message : "会话读取失败");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [profileId, list]);

  const remove = async (id: string) => {
    if (!profileId) return;
    await apiFetch(withProfile(`/ai/threads/${id}`, profileId), { method: "DELETE" });
    if (chat?.id === id) await open(null);
  };

  useEffect(() => () => { void chat?.stop(); }, [chat]);
  useEffect(() => {
    const reset = () => { request.current?.abort(); setChat(null); setError(""); setLoading(false); };
    window.addEventListener("healthpocket:data-cleared", reset);
    return () => { request.current?.abort(); window.removeEventListener("healthpocket:data-cleared", reset); };
  }, []);
  return { chat, scope, open, list, remove, error, loading };
}

const ChatContext = createContext<ReturnType<typeof useProfileChat> | null>(null);
export function useHealthChat() {
  const value = useContext(ChatContext);
  if (!value) throw new Error("需要 HealthChatProvider");
  return value;
}

export function useHealthChatScope(scope: HealthChatScope) {
  const { scope: ref } = useHealthChat();
  const key = JSON.stringify(scope);
  useEffect(() => {
    ref.current = JSON.parse(key) as HealthChatScope;
    return () => { ref.current = {}; };
  }, [ref, key]);
}

// Keep the Chat instance above both entry points so closing the daily drawer
// or navigating away doesn't interrupt a reply. Remount just the UI on switch.
export function ChatRuntime({ chat, children }: { chat: Chat<UIMessage>; children: ReactNode }) {
  const attachments = useMemo(() => createDataAttachmentAdapter(), []);
  const helpers = useChat({ chat });
  const runtime = useAISDKRuntime(helpers, { adapters: { attachments } });
  return <AssistantRuntimeProvider runtime={runtime}>{children}</AssistantRuntimeProvider>;
}

function ProfileChat({ profileId, children }: { profileId: string | null; children: ReactNode }) {
  const value = useProfileChat(profileId);
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function HealthChatProvider({ children }: { children: ReactNode }) {
  const { activeProfileId } = useProfiles();
  return <ProfileChat key={activeProfileId} profileId={activeProfileId}>{children}</ProfileChat>;
}
