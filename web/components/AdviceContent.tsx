"use client";

import { Barbell, CaretDown, FileText, Heart, MoonStars, PersonSimpleRun, Sparkle } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { DailyAdvice } from "@/lib/types";

export const CATEGORY_ICON: Record<string, ReactNode> = {
  body_age: <PersonSimpleRun weight="fill" />,
  sleep: <MoonStars weight="fill" />,
  activity: <Barbell weight="fill" />,
  recovery: <Heart weight="fill" />,
  checkup: <FileText weight="fill" />,
  nutrition: <Sparkle weight="fill" />,
};
const PRIORITY_LABEL = { high: "优先", medium: "建议", low: "可选" } as const;

export function AdviceContent({ advice, collapsible = false }: { advice: DailyAdvice; collapsible?: boolean }) {
  const summary = <p className="gd-advice-summary">{advice.content.summary}</p>;
  const notes = <>
    {advice.content.cautions.length > 0 && <div className="gd-advice-cautions">{advice.content.cautions.map((text, i) => <p key={i}>{text}</p>)}</div>}
    <small className="gd-advice-meta">{advice.model} · {new Date(advice.created_at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}{advice.range ? ` · Garmin 数据 ${advice.range.from} 至 ${advice.range.to}` : ""}</small>
  </>;

  return <>
    {!collapsible && summary}
    <ol className="gd-advice-list">
      {advice.content.recommendations.map((item, index) => {
        const heading = <h4>
          <span className="gd-icon">{CATEGORY_ICON[item.category] ?? <Sparkle weight="fill" />}</span>
          <span>{item.title}</span>
          <em className={`priority-${item.priority}`}>{PRIORITY_LABEL[item.priority]}</em>
          {collapsible && <CaretDown className="advice-caret" aria-hidden="true" />}
        </h4>;
        const actions = <ul>{item.actions.map((action, i) => <li key={i}>{action}</li>)}</ul>;

        return <li key={index}>
          {collapsible ? (
            <details className="advice-item">
              <summary>{heading}</summary>
              <div className="advice-details">
                {actions}
                <p><b>依据</b> {item.why}</p>
              </div>
            </details>
          ) : <>
            {heading}
            {actions}
            <details><summary>依据</summary><p>{item.why}</p></details>
          </>}
        </li>;
      })}
    </ol>
    {collapsible ? (
      <details className="advice-notes">
        <summary>综合摘要{advice.content.cautions.length > 0 && "与注意事项"}<CaretDown className="advice-caret" aria-hidden="true" /></summary>
        <div className="advice-details">{summary}{notes}</div>
      </details>
    ) : notes}
  </>;
}
