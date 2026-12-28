"use client";

import { ArrowClockwise, CaretDown, Sparkle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { AdviceContent } from "@/components/AdviceContent";
import { apiFetch, withProfile } from "@/lib/api";
import type { DailyAdvice } from "@/lib/types";

/**
 * The AI 洞察 page's advice, the one place that reads the checkup reports and the
 * last 30 days of Garmin together.
 */
export function CombinedAdvice({ profileId }: { profileId: string | null }) {
  const [advice, setAdvice] = useState<DailyAdvice | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!profileId) return;
    const controller = new AbortController();
    setAdvice(null); setError("");
    apiFetch<DailyAdvice | null>(withProfile("/ai/advice", profileId), { signal: controller.signal })
      .then(setAdvice)
      .catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "无法读取 AI 建议"); });
    return () => controller.abort();
  }, [profileId]);

  const generate = async () => {
    if (!profileId) return;
    setRunning(true); setError("");
    try {
      setAdvice(await apiFetch<DailyAdvice>("/ai/advice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile_id: profileId }) }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "AI 建议生成失败"); }
    finally { setRunning(false); }
  };

  return (
    <details className="combined-advice">
      <summary className="combined-toggle">
        <Sparkle weight="fill" />AI 综合建议
        <small>{running ? "分析中…" : error ? "请展开查看" : advice ? new Date(advice.created_at).toLocaleDateString("zh-CN") : "按需生成"}</small>
        <CaretDown className="advice-caret" aria-hidden="true" />
      </summary>
      <div className="combined-body">
        <div className="gd-advice-head">
          <p className="gd-advice-hint">结合健康档案和最近 30 天已同步的 Garmin 数据。</p>
          <button type="button" className="button" disabled={running} onClick={() => void generate()}>
            <ArrowClockwise className={running ? "batch-spinner" : ""} />{running ? "分析中…" : advice ? "重新分析" : "生成建议"}
          </button>
        </div>
        {error && <p className="gd-advice-error">{error}</p>}
        {running && <p className="gd-advice-hint">正在结合体检报告和最近 30 天的 Garmin 数据生成建议，约需 20–60 秒…</p>}
        {advice && <AdviceContent key={advice.id} advice={advice} collapsible />}
      </div>
    </details>
  );
}
