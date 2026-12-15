"use client";

import { examDateText } from "@/lib/exam-labels";
import { ExamDate } from "@/components/ExamDate";
import { CursorClick, X } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, withProfile } from "@/lib/api";
import { evidenceHref, evidenceLink } from "@/lib/records";
import type {
  DashboardData,
  HealthStatus,
  RiskDetail,
  RiskDomain,
} from "@/lib/types";

const statusLabels: Record<HealthStatus, string> = {
  normal: "正常",
  attention: "关注",
  abnormal: "异常",
  insufficient: "无数据",
};

function cellCount(
  status: HealthStatus,
  abnormal: number,
  attention: number,
): string {
  if (status === "abnormal") return String(abnormal);
  if (status === "attention") return String(attention);
  if (status === "normal") return "0";
  return "—";
}

export function RiskAtlas({
  exams,
  rows,
  profileId,
}: {
  exams: DashboardData["years"];
  rows: RiskDomain[];
  profileId: string | null;
}) {
  const latestKey = exams.at(-1)?.exam_key;
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = scrollRef.current;
    if (track) track.scrollLeft = track.scrollWidth;
  }, [latestKey]);
  const scores = exams.map((item) => item.abnormal_count * 3 + item.attention_count);
  const peak = Math.max(...scores);
  const peakExam = peak > 0 && scores.indexOf(peak) === scores.lastIndexOf(peak) ? exams[scores.indexOf(peak)] : null;

  const [selected, setSelected] = useState<{
    domainId: string;
    year: number;
    examKey: string;
  } | null>(null);
  const [detail, setDetail] = useState<RiskDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestVersion = useRef(0);

  useEffect(() => {
    if (!selected || !profileId) return;
    const request = ++requestVersion.current;
    setLoading(true);
    setError("");
    setDetail(null);
    apiFetch<RiskDetail>(
      withProfile(
        `/dashboard/risk-detail?domain_id=${selected.domainId}&year=${selected.year}&exam_key=${encodeURIComponent(selected.examKey)}`,
        profileId,
      ),
    )
      .then((data) => {
        if (request === requestVersion.current) setDetail(data);
      })
      .catch((reason) => {
        if (request === requestVersion.current) {
          setError(reason instanceof Error ? reason.message : "无法加载风险明细");
        }
      })
      .finally(() => {
        if (request === requestVersion.current) setLoading(false);
      });
  }, [selected, profileId]);

  const clearSelection = () => setSelected(null);

  return (
    <div className="risk-atlas">
      <div className="risk-atlas-heading">
        <div>
          <h2 className="section-title">检查风险图谱</h2>
          <p>
            每列对应一份体检报告或就医记录，点击异常或关注项查看原文。{peakExam ? `风险最集中的检查为 ${examDateText(peakExam)}。` : ""}
          </p>
        </div>
        <div className="risk-atlas-legend" aria-label="风险图谱图例">
          {(["normal", "attention", "abnormal", "insufficient"] as const).map(
            (status) => (
              <span key={status} className={`tone-${status}`}>
                <i aria-hidden="true" />
                {statusLabels[status]}
              </span>
            ),
          )}
        </div>
      </div>

      <div className="risk-atlas-main">
        <div className="risk-atlas-scroll" ref={scrollRef}>
          <table className="risk-atlas-table">
            <thead>
              <tr>
                <th>系统 / 检查</th>
                {exams.map((item) => (
                  <th
                    key={item.exam_key}
                    title={`${item.exam_date ?? item.year} · ${item.source_label}`}
                    className={item.exam_key === latestKey ? "latest" : ""}
                  >
                    <span className="risk-date mono"><ExamDate label={item.date_label} /></span>
                    {item.exam_key === latestKey && <small>最新</small>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th>{row.label}</th>
                  {exams.map((exam, index) => {
                    const cell = row.years[index];
                    const status = cell?.status || "insufficient";
                    const count = cellCount(
                      status,
                      cell?.abnormal_count || 0,
                      cell?.attention_count || 0,
                    );
                    const risky =
                      (cell?.abnormal_count || 0) +
                        (cell?.attention_count || 0) >
                      0;
                    const isSelected =
                      selected?.domainId === row.id &&
                      selected.examKey === exam.exam_key;
                    const title = `${row.label} ${exam.exam_date ?? exam.year} · ${exam.source_label}：${statusLabels[status]}，异常 ${cell?.abnormal_count || 0} 项，关注 ${cell?.attention_count || 0} 项`;
                    const cellClass = `risk-cell tone-${status}${isSelected ? " selected" : ""}`;
                    return (
                      <td
                        key={exam.exam_key}
                        className={exam.exam_key === latestKey ? "latest" : ""}
                      >
                        {risky ? (
                          <button
                            type="button"
                            className={cellClass}
                            title={title}
                            aria-label={`${row.label}${exam.date_label}，${statusLabels[status]}${count}项，点击查看明细`}
                            aria-pressed={isSelected}
                            onClick={() =>
                              setSelected(
                                isSelected
                                  ? null
                                  : { domainId: row.id, year: exam.year, examKey: exam.exam_key },
                              )
                            }
                          >
                            <strong className="mono">{count}</strong>
                          </button>
                        ) : (
                          <span
                            className={cellClass}
                            title={title}
                            aria-label={`${row.label}${exam.date_label}，${statusLabels[status]}${count}项`}
                          >
                            <strong className="mono">{count}</strong>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <aside className="risk-detail" aria-live="polite">
          {selected ? (
            loading ? (
              <div className="skeleton risk-detail-skeleton" />
            ) : error ? (
              <div className="risk-detail-error">
                <p>{error}</p>
                <button
                  type="button"
                  className="link"
                  onClick={() => setSelected({ ...selected })}
                >
                  重试
                </button>
              </div>
            ) : detail?.exam_key === selected.examKey && detail.domain_id === selected.domainId ? (
              <>
                <div className="risk-detail-head">
                  <h3>{detail.label}</h3>
                  <span className="mono" title={`${detail.exam_date ?? detail.year} · ${detail.source_label}`}><ExamDate label={detail.date_label} /></span>
                  <button
                    type="button"
                    className="risk-detail-close"
                    aria-label="关闭风险明细"
                    onClick={clearSelection}
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="risk-detail-counts">
                  <span className="tone-abnormal">
                    异常 {detail.abnormal_count}
                  </span>
                  <span className="tone-attention">
                    关注 {detail.attention_count}
                  </span>
                </div>
                <div className="risk-detail-list">
                  {detail.evidence.length === 0 ? (
                    <div className="risk-detail-nothing">
                      本次检查没有可展示的风险明细。
                    </div>
                  ) : (
                    detail.evidence.map((item, index) => (
                      <div
                        className="risk-detail-row"
                        key={`${item.report_id}-${item.kind}-${index}`}
                      >
                        <div className="risk-detail-headline">
                          <strong>{item.title}</strong>
                          <StatusBadge status={item.status} compact />
                        </div>
                        <div
                          className={
                            item.kind === "finding"
                              ? "risk-detail-copy"
                              : "risk-detail-copy mono"
                          }
                        >
                          {item.value || "—"}
                        </div>
                        <div className="risk-detail-meta">
                          {item.reference && (
                            <span className="muted mono">{item.reference}</span>
                          )}
                          <small>{item.status_reason}</small>
                          <Link className="link" href={evidenceHref(item)}>
                            {evidenceLink(item)}
                          </Link>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : null
          ) : (
            <div className="risk-detail-empty">
              <CursorClick size={28} weight="duotone" aria-hidden="true" />
              <p>
                点击左侧有风险的检查色块，
                <br />
                查看对应的异常指标与原文结论。
              </p>
            </div>
          )}
        </aside>
      </div>
      <p className="risk-atlas-note">
        数量来自体检报告和已识别病历、化验单中的异常指标与诊断，仅用于健康管理，不构成医学诊断。
      </p>
    </div>
  );
}
