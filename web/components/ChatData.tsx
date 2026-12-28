"use client";

import { ChartLine, MagnifyingGlass } from "@phosphor-icons/react";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { activityLabels, dateList } from "@/lib/garmin-dashboard";
import { GARMIN_METRICS, type GarminMetric } from "@/lib/garmin-metrics";

type Point = { date: string } & Record<string, string | number | null>;
type Activity = { count: number; minutes: number };
type QueryResult = {
  granularity?: "day" | "week" | "month";
  title?: string;
  unit?: string;
  points?: Point[];
  summary?: { count: number; by_type: Record<string, Activity> };
  context?: { days_with_data: number };
  error?: string;
};
const TOOL_LABELS: Record<string, string> = {
  garmin_daily_metrics: "每日指标", garmin_activities: "运动记录", daily_health_insights: "日常健康",
  medical_record_detail: "就医记录", health_metric_trend: "体检与就医指标",
};

function TrendChart({ points, result }: { points: Point[]; result: QueryResult }) {
  const [selected, setSelected] = useState("");
  const keys = Object.keys(points[0]).filter(key =>
    (key === "value" || Object.hasOwn(GARMIN_METRICS, key)) && points.some(point => Number.isFinite(point[key])));
  if (!keys.length) return <p className="gd-advice-hint">这段时间没有可用的指标数值。</p>;
  const metric = keys.includes(selected) ? selected : keys[0];
  const label = (key: string) => key === "value" ? [result.title, result.unit].filter(Boolean).join(" · ") : GARMIN_METRICS[key as GarminMetric];
  const valid = points.filter(point => Number.isFinite(point[metric]));
  const latest = valid.at(-1)!;
  // Preserve gaps for days without a row. Never connect or zero-fill missing values.
  const byDay = new Map(points.map(point => [point.date, point]));
  const rows = result.granularity === "day" ? dateList(points[0].date, points.at(-1)!.date).map(date => byDay.get(date) ?? { date }) : points;
  return <figure className="chat-chart">
    <figcaption>
      <ChartLine size={18} />
      {keys.length > 1 ? <select aria-label="切换图表指标" value={metric} onChange={event => setSelected(event.target.value)}>
        {keys.map(key => <option value={key} key={key}>{label(key)}</option>)}
      </select> : <strong>{label(metric)}</strong>}
      <span>{latest.date} · <b>{latest[metric]}</b></span>
    </figcaption>
    {valid.length > 1 && <ResponsiveContainer width="100%" height={175}>
      <LineChart data={rows} margin={{ top: 12, bottom: 0, left: 2, right: 16 }}>
        <CartesianGrid vertical={false} stroke="var(--line-strong)" strokeDasharray="3 4" />
        <XAxis dataKey="date" minTickGap={26} tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }}
          tickFormatter={date => date.length === 10 && rows[0].date.slice(0, 4) === rows.at(-1)!.date.slice(0, 4) ? date.slice(5) : date} />
        <YAxis width="auto" domain={["auto", "auto"]} tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} />
        <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }} />
        <Line dataKey={metric} name={label(metric)} type="linear" stroke="var(--accent)" strokeWidth={2}
          dot={rows.length < 45 || rows.length !== valid.length ? { r: 2, fill: "var(--accent)" } : false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>}
  </figure>;
}

function ActivityChart({ types }: { types: Record<string, Activity> }) {
  const entries = Object.entries(types);
  const max = Math.max(1, ...entries.map(([, item]) => item.minutes));
  return <figure className="chat-chart chat-activities">
    <figcaption>各类运动时长</figcaption>
    {entries.map(([type, item]) => <div key={type}>
      <span>{Object.hasOwn(activityLabels, type) ? activityLabels[type] : type}</span>
      <meter min={0} max={max} value={item.minutes} aria-label={`${type} 运动分钟数`} />
      <span>{item.count} 次 · {item.minutes} 分钟</span>
    </div>)}
  </figure>;
}

/** Only local read-only tools provide data. Model prose stays Markdown. */
export function ChatData({ toolName, args, result, isError }: { toolName: string; args: unknown; result?: unknown; isError?: boolean }) {
  const input = (args ?? {}) as { from?: string; to?: string };
  const data = result as QueryResult | undefined;
  const points = data?.points;
  const count = data?.summary?.count;
  const period = data?.granularity === "week" ? "周均值" : data?.granularity === "month" ? "月均值" : "记录";
  const status = isError || data?.error ? "查询失败" : !data ? "正在查询…"
    : points ? points.length ? `${points.length} 条${period}` : "暂无数据"
    : count !== undefined ? `${count} 次运动` : data.context ? `${data.context.days_with_data} 天有记录` : "已读取";
  return <div className="chat-data">
    <div className="chat-tool-call"><MagnifyingGlass />{TOOL_LABELS[toolName] ?? "查询数据"}
      {input.from && input.to && <time>{input.from} 至 {input.to}</time>}<span>{status}</span>
    </div>
    {data && points && points.length > 0 && <TrendChart result={data} points={points} />}
    {data?.summary?.by_type && data.summary.count > 0 && <ActivityChart types={data.summary.by_type} />}
  </div>;
}
