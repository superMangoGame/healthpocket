"use client";

import {
  AttachmentPrimitive,
  ComposerPrimitive,
  MessagePartPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAuiState,
} from "@assistant-ui/react";
import { MarkdownTextPrimitive } from "@assistant-ui/react-markdown";
import { FileText, Gear, Paperclip, PaperPlaneRight, Sparkle, Stop, X } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import remarkGfm from "remark-gfm";
import { ChatData } from "@/components/ChatData";
import { ChatHistory } from "@/components/ChatHistory";
import { ChatRuntime, useHealthChat } from "@/components/HealthChatProvider";
import { apiFetch } from "@/lib/api";
import type { AiSettings } from "@/lib/types";

type ChatVariant = "reports" | "daily";

const COPY: Record<ChatVariant, { title: string; placeholder: (name: string) => string; suggestions: string[]; disabled: string }> = {
  reports: {
    title: "问问你的健康数据",
    placeholder: (name) => `询问${name}的体检报告或日常健康数据…`,
    suggestions: ["近几年哪些体检异常持续出现？", "画出最近 30 天的睡眠和 HRV 趋势", "最近一个月做了哪些运动？"],
    disabled: "完成模型配置后，可在这里输入问题和数据文件。",
  },
  daily: {
    title: "问问你的日常健康数据",
    placeholder: (name) => `询问 ${name} 的睡眠、HRV、运动等 Garmin 数据…`,
    suggestions: ["这段时间我的睡眠和 HRV 有什么变化？", "最近一个月运动量和上个月比怎么样？", "静息心率和压力有没有异常波动？"],
    disabled: "完成模型配置后，可在这里询问 Garmin 同步的睡眠、HRV 和运动数据。",
  },
};

function ReasoningPart() {
  return <details className="chat-reasoning"><summary><Sparkle /> 模型思考过程</summary><MessagePartPrimitive.Text component="div" smooth={false} /></details>;
}

function MarkdownTable({ children, ...props }: ComponentPropsWithoutRef<"table">) {
  return <div className="aui-markdown-table-wrap"><table {...props}>{children}</table></div>;
}

function AssistantMessage() {
  return <MessagePrimitive.Root className="aui-message aui-assistant-message">
    <MessagePrimitive.Parts components={{ Text: () => <MarkdownTextPrimitive className="aui-markdown" remarkPlugins={[remarkGfm]} components={{ table: MarkdownTable }} />, Reasoning: ReasoningPart, tools: { Fallback: ChatData } }} />
    <MessagePrimitive.Error><div className="health-chat-error">回答生成失败，请检查模型配置后重试。</div></MessagePrimitive.Error>
  </MessagePrimitive.Root>;
}

function UserMessage() {
  return <MessagePrimitive.Root className="aui-message aui-user-message">
    <div className="chat-message-files"><MessagePrimitive.Attachments>{({ attachment }) => <span className="chat-file-chip"><FileText />{attachment.name}</span>}</MessagePrimitive.Attachments></div>
    <MessagePrimitive.Parts components={{ Text: () => <MessagePartPrimitive.Text component="div" smooth={false} /> }} />
  </MessagePrimitive.Root>;
}

function ComposerAttachment() {
  return <AttachmentPrimitive.Root className="chat-file-chip"><FileText /><AttachmentPrimitive.Name /><AttachmentPrimitive.Remove aria-label="移除附件"><X /></AttachmentPrimitive.Remove></AttachmentPrimitive.Root>;
}

type ChatProps = { profileName: string; variant?: ChatVariant; aboveThread?: ReactNode };

function HealthChatRuntime({ profileName, settings, variant = "reports", aboveThread }: ChatProps & { settings: AiSettings }) {
  const copy = COPY[variant];
  const running = useAuiState(state => state.thread.isRunning);
  const { loading, error } = useHealthChat();
  return <section className="health-chat panel has-assistant-ui">
    <header className="chat-toolbar">
      {variant === "daily" ? <h2>AI 问答</h2> : <h1 className="page-title">AI 洞察</h1>}
      <span title={settings.model}>{profileName} · {settings.enabled ? settings.model : "仅查看"}</span>
      <ChatHistory running={running} readOnly={!settings.enabled} />
    </header>
    {settings.enabled && aboveThread}
    {error && <div className="health-chat-error" role="alert">{error}</div>}
    <ThreadPrimitive.Root className="aui-thread">
      <ThreadPrimitive.Viewport className="aui-thread-viewport">
        <ThreadPrimitive.Messages components={{ UserMessage, AssistantMessage }} />
        <ThreadPrimitive.Empty>
          <div className="chat-welcome">
            <h2>{copy.title}</h2>
            {settings.enabled ? <div className="chat-suggestions">{copy.suggestions.map(item => <ThreadPrimitive.Suggestion key={item} prompt={item} send>{item}</ThreadPrimitive.Suggestion>)}</div> : <p className="health-chat-disabled">{copy.disabled}</p>}
          </div>
        </ThreadPrimitive.Empty>
        <ThreadPrimitive.If running><div className="chat-thinking"><Sparkle /> 正在核对数据并生成回答…</div></ThreadPrimitive.If>
      </ThreadPrimitive.Viewport>
      {settings.enabled ? <ComposerPrimitive.Root className="health-chat-composer">
        <div className="chat-composer-files"><ComposerPrimitive.Attachments components={{ Attachment: ComposerAttachment }} /></div>
        <ComposerPrimitive.Input rows={2} disabled={loading} placeholder={copy.placeholder(profileName)} aria-label={copy.title} />
        <div className="chat-composer-actions">
          <ComposerPrimitive.AddAttachment multiple aria-label="附加数据文件" title="附加 CSV、JSON、Markdown 或 TXT 文件"><Paperclip /></ComposerPrimitive.AddAttachment>
          <ThreadPrimitive.If running><ComposerPrimitive.Cancel aria-label="停止生成"><Stop weight="fill" /></ComposerPrimitive.Cancel></ThreadPrimitive.If>
          <ThreadPrimitive.If running={false}><ComposerPrimitive.Send disabled={loading || undefined} aria-label="发送问题"><PaperPlaneRight weight="fill" /></ComposerPrimitive.Send></ThreadPrimitive.If>
        </div>
      </ComposerPrimitive.Root> : <Link className="button" href="/settings"><Gear /> 配置模型</Link>}
    </ThreadPrimitive.Root>
    <p className="health-chat-footnote">会话保存在本机。提问和附件文本会发给所选模型，回答不能替代医生诊断。</p>
  </section>;
}

export function HealthChat({ profileId, profileName, variant = "reports", aboveThread }: ChatProps & { profileId: string | null }) {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [error, setError] = useState("");
  const { chat, open, error: historyError } = useHealthChat();
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<AiSettings>("/ai/settings", { signal: controller.signal }).then(setSettings)
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [profileId]);
  useEffect(() => {
    if (settings && profileId && !chat) void open();
  }, [settings, profileId, chat, open]);
  if (error || (!chat && historyError)) return <section className="health-chat panel">
    <div className="health-chat-error" role="alert">{error || historyError}</div>
    {!error && <button className="button" onClick={() => void open()}>重试</button>}
  </section>;
  if (!settings || !chat) return <section className="health-chat panel"><div className="chat-thinking"><Sparkle /> 正在读取会话…</div></section>;
  return <ChatRuntime key={chat.id} chat={chat}>
    <HealthChatRuntime profileName={profileName} settings={settings} variant={variant} aboveThread={aboveThread} />
  </ChatRuntime>;
}
