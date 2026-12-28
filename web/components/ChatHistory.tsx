"use client";

import { ChatCircleText, ClockCounterClockwise, Plus, Trash, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHealthChat, type ChatThread } from "@/components/HealthChatProvider";

export function ChatHistory({ running, readOnly }: { running: boolean; readOnly: boolean }) {
  const { chat, loading, list, open, remove } = useHealthChat();
  const [visible, setVisible] = useState(false);
  const [threads, setThreads] = useState<ChatThread[] | null>(null);
  const [selected, setSelected] = useState<ChatThread | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!visible) return;
    const element = dialog.current!;
    const controller = new AbortController();
    element.showModal();
    setError("");
    setThreads(null);
    list(controller.signal).then(setThreads).catch(reason => {
      if (!controller.signal.aborted) setError(reason.message || "无法读取历史会话");
    });
    return () => { controller.abort(); element.close(); };
  }, [visible, list]);

  const confirmDelete = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await remove(selected.id);
      setThreads(rows => rows?.filter(row => row.id !== selected.id) ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法删除会话");
    } finally {
      setBusy(false);
      setSelected(null);
    }
  };

  return <div className="chat-thread-actions">
    <button className="button" disabled={running || loading} onClick={() => setVisible(true)}><ClockCounterClockwise />历史会话</button>
    {!readOnly && <button className="button" disabled={running || loading} onClick={() => void open(null)}><Plus />新对话</button>}
    {visible && <dialog ref={dialog} className="chat-history-dialog" aria-label="历史会话"
      onCancel={event => { event.preventDefault(); setVisible(false); }}
      onClick={event => { if (event.target === dialog.current) setVisible(false); }}>
      <div className="dialog-head">
        <h2>历史会话</h2>
        <button className="button button-icon" aria-label="关闭历史会话" onClick={() => setVisible(false)}><X /></button>
      </div>
      <div className="chat-history-list">
        {error && <p className="health-chat-error" role="alert">{error}</p>}
        {!threads && !error && <p>正在读取会话…</p>}
        {threads?.length === 0 && <p>暂无会话。发送第一条问题后，对话将保存在当前档案中。</p>}
        {threads?.map(thread => <div className="chat-history-row" key={thread.id}>
          <button aria-current={thread.id === chat?.id} onClick={() => {
            setVisible(false);
            if (thread.id !== chat?.id) void open(thread.id);
          }}>
            <ChatCircleText size={19} />
            <span><strong>{thread.title}</strong>
              <small>{new Date(thread.updated_at).toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" })} · {thread.turns} 轮{thread.id === chat?.id && " · 当前会话"}</small>
            </span>
          </button>
          <button aria-label={`删除会话 ${thread.title}`} onClick={() => setSelected(thread)}><Trash size={17} /></button>
        </div>)}
      </div>
    </dialog>}
    <ConfirmDialog open={!!selected} title="删除这段会话？" description={`「${selected?.title ?? ""}」的问答和图表将从本机删除，原始健康数据会保留。`}
      confirmLabel="删除会话" danger busy={busy} onCancel={() => setSelected(null)} onConfirm={() => void confirmDelete()} />
  </div>;
}
