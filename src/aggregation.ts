import type { LocalDatabase } from './database.ts'
import { METRICS, METRIC_BY_ID, RISK_DOMAINS, ORGAN_LABELS, type HealthStatus } from './metrics.ts'
import { NORMAL_FINDING_RE, EXPLANATORY_FINDING_RE } from './parser.ts'
import { collapseDoubledPhrases } from './report-layout.ts'
import { ANATOMY_BY_ID, organOfAnatomy } from '../web/lib/anatomy.ts'
import { recordSourceLabel, type RecordCategory } from './records.ts'
import { examLabels } from '../web/lib/exam-labels.ts'
import type { Exam, ReportSummary, Measurement, Finding, OrganEvidence } from '../web/lib/types.ts'

/** Columns the health_* views add: which document a row came from. `report_id` is that document, a report or a medical record. */
type SourceColumns = { source_created_at: string; origin: 'report' | 'record'; file_id: string | null; source_category: string; source_title: string | null }
export type DbReport = ReportSummary & { stored_path: string; owner_id: string } & Record<string, unknown>
export type DbMeasurement = Measurement & { report_id: string; year: number; exam_date: string | null } & Partial<SourceColumns> & Record<string, unknown>
export type DbFinding = Finding & { report_id: string; year: number; exam_date: string | null } & Partial<SourceColumns> & Record<string, unknown>

/** Where a piece of evidence links back to, for the risk atlas, organ timeline and trends. */
export const sourceOf = (row: Partial<SourceColumns>) => ({ origin: row.origin ?? 'report', file_id: row.file_id ?? null,
  source_label: row.origin === 'record' ? recordSourceLabel(row.source_category as RecordCategory, row.source_title ?? null) : '体检报告' })
type Evidence = OrganEvidence & { risk_key: string }
export const RULES_VERSION = '2026.09.2'
const severity: Record<HealthStatus, number> = { insufficient: 0, normal: 1, attention: 2, abnormal: 3 }
const concepts = [['fatty_liver', '脂肪肝'], ['liver_calcification', '肝内钙化灶'], ['prostate_calcification', '前列腺钙化灶'], ['cervical_straightening', '颈椎生理曲度变直']]
/** 去掉标签、数值括号、措辞后缀，得到可跨来源比较的“发现概念”。 */
function conceptOf(value: string): string {
  const text = collapseDoubledPhrases(value).replace(/^★\s*/, '').replace(/^\d+\s*[、.．]\s*/, '')
  const label = /^([^:：]{1,16})[:：]\s*(.*)$/.exec(text)
  // “检查名:结论”取结论；“指标增高:26.1µmol/L(参考区间…)”冒号后只剩数值，取标签。
  const core = label && /[\u4e00-\u9fa5]{2,}/.test(label[2]!.replace(/参考区间?|结果|范围/g, '')) ? label[2]! : label ? label[1]! : text
  return core.replace(/[(（][^)）]*[)）]?/g, '')
    .replace(/[\s:：;；,.，。、()（）\[\]【】★]/g, '').replace(/^血清/, '').replace(/(?:测定|检测|检查)/g, '')
    .replace(/(?:增高|降低|偏高|偏低|减低|升高|增多|减少|异常|阳性|趋势|待查|可能)+$/, '')
}

function findingKey(item: DbFinding): string {
  const text = conceptOf(item.title)
  const whole = collapseDoubledPhrases(item.title).replace(/\s+/g, '')
  for (const metric of METRICS) {
    const names = [metric.display_name, ...metric.aliases].map(conceptOf).filter((name) => name.length >= 3)
    if (names.some((name) => [text, whole].some((value) => value.includes(name) && !value.includes(`尿${name}`)))) return `metric:${metric.canonical_id}`
  }
  for (const [id, phrase] of concepts) if (phrase && text.includes(phrase)) return `finding:${id}`
  return `finding:${text || item.title}`
}

/** 同一发现在主检结论、章节小结里常以长短不同的措辞重复出现。 */
function sameConcept(a: string, b: string): boolean {
  if (a === b) return true
  if (!a.startsWith('finding:') || !b.startsWith('finding:')) return false
  const left = a.slice(8); const right = b.slice(8)
  return Math.min(left.length, right.length) >= 3 && (left.includes(right) || right.includes(left))
}

const anatomyLabel = (id: string | null | undefined) => (id && ANATOMY_BY_ID.get(id)?.label) || null

export function overallStatus(statuses: HealthStatus[]): HealthStatus {
  return statuses.reduce<HealthStatus>((best, current) => severity[current] > severity[best] ? current : best, 'insufficient')
}

export function selectEvidence(evidence: Evidence[]) {
  const seen = new Set<string>()
  const selected = evidence.filter((item) => ['abnormal', 'attention'].includes(item.status))
    .sort((a, b) => severity[b.status] - severity[a.status] || b.confidence - a.confidence || Number(b.kind === 'measurement') - Number(a.kind === 'measurement') || a.title.length - b.title.length)
    .filter((item) => { if ([...seen].some((key) => sameConcept(key, item.risk_key))) return false; seen.add(item.risk_key); return true })
  return { abnormal_count: selected.filter((item) => item.status === 'abnormal').length,
    attention_count: selected.filter((item) => item.status === 'attention').length,
    evidence: selected.map(({ risk_key: _, ...item }) => item) }
}

export const reportSummary = (report: DbReport): ReportSummary => {
  const { id, profile_id, filename, sha256, size_bytes, page_count, exam_date, year, institution, template_type, parse_status, parser_version, created_at } = report
  return { id, profile_id, filename, sha256, size_bytes, page_count, exam_date, year, institution, template_type, parse_status, parser_version, created_at }
}

export class Aggregation {
  constructor(private db: LocalDatabase) {}

  reports(profile: string): DbReport[] {
    return this.db.rows<DbReport>('SELECT * FROM reports WHERE profile_id = :profile ORDER BY year DESC, exam_date DESC, created_at DESC, id DESC', { profile })
  }

  private collect(profile: string) {
    const reports = this.reports(profile)
    // Group only within one document. A visit can have several recognized attachments.
    const visits = new Map<string, {
      exam: Omit<Exam, 'date_label'>
      created: string
      organs: Map<string, Evidence[]>
    }>()
    for (const report of reports) {
      if (report.year === null) continue
      const exam_key = `report:${report.id}`
      visits.set(exam_key, { exam: { exam_key, year: report.year, exam_date: report.exam_date, source_label: report.institution || '体检报告' },
        created: report.created_at, organs: new Map() })
    }
    const add = (row: DbMeasurement | DbFinding, organ: string, item: Evidence) => {
      const exam_key = `${row.origin}:${row.report_id}`
      let visit = visits.get(exam_key)
      if (!visit) {
        visit = { exam: { exam_key, year: row.year, exam_date: row.exam_date, source_label: item.source_label || '就医记录' },
          created: row.source_created_at ?? '', organs: new Map() }
        visits.set(exam_key, visit)
      }
      const list = visit.organs.get(organ) ?? []
      list.push(item)
      visit.organs.set(organ, list)
    }
    for (const item of this.db.rows<DbMeasurement>(`SELECT * FROM health_measurements
      WHERE profile_id=:profile AND year IS NOT NULL AND confidence>=0.8`, { profile })) {
      const anatomy = (item.anatomy_id as string | null) || METRIC_BY_ID.get(item.canonical_id)?.anatomy || null
      const organ = anatomy ? organOfAnatomy(anatomy) : item.organ
      if (!organ) continue
      let reason = '缺少可靠判定依据'
      if (item.flag) reason = `原报告标记 ${item.flag}`
      else if (item.value_numeric !== null && item.ref_low !== null && item.value_numeric < item.ref_low) reason = `低于参考下限 ${item.ref_low}`
      else if (item.value_numeric !== null && item.ref_high !== null && item.value_numeric > item.ref_high) reason = `高于参考上限 ${item.ref_high}`
      else if (item.value_numeric !== null && (item.ref_low !== null || item.ref_high !== null)) reason = '结果位于参考范围内'
      else if (item.value_text) reason = `报告结果：${item.value_text}`
      add(item, organ, { kind: 'measurement', title: METRIC_BY_ID.get(item.canonical_id)?.display_name ?? item.raw_name,
        value: item.value_text ?? (item.value_numeric === null ? null : `${item.value_numeric} ${item.unit ?? ''}`.trim()),
        reference: item.ref_text, status: item.status, flag: item.flag, status_reason: reason, confidence: item.confidence,
        report_id: item.report_id, page: item.page, ...sourceOf(item), anatomy_id: anatomy, anatomy_label: anatomyLabel(anatomy), risk_key: `metric:${item.canonical_id}` })
    }
    const sourceReasons: Record<string, string> = { conclusion: '来自主检结论', summary: '来自分项小结', item: '明细表异常标记' }
    for (const item of this.db.rows<DbFinding>(`SELECT * FROM health_findings
      WHERE profile_id=:profile AND year IS NOT NULL AND confidence>=0.8`, { profile })) {
      const anatomy = (item.anatomy_id as string | null) || null
      const organ = anatomy ? organOfAnatomy(anatomy) : item.organ
      const text = `${item.title} ${item.content}`
      if (!organ || (item.severity !== 'normal' && (NORMAL_FINDING_RE.test(text) || EXPLANATORY_FINDING_RE.test(text)))) continue
      const reason = item.origin === 'record' ? (item.source === 'item' ? '化验单异常标记' : `来自${item.section ?? '诊断'}`) : sourceReasons[String(item.source)] ?? '来自报告结论'
      add(item, organ, { kind: 'finding', title: item.title, value: item.content, reference: null, status: item.severity,
        flag: null, status_reason: reason, confidence: item.confidence, report_id: item.report_id, page: item.page, ...sourceOf(item),
        anatomy_id: anatomy, anatomy_label: anatomyLabel(anatomy), risk_key: findingKey(item) })
    }
    const sorted = [...visits.values()].sort((a, b) => a.exam.year - b.exam.year
      || (a.exam.exam_date ?? '').localeCompare(b.exam.exam_date ?? '')
      || a.created.localeCompare(b.created) || a.exam.exam_key.localeCompare(b.exam.exam_key))
    const labels = examLabels(sorted.map(({ exam }) => exam))
    return { reports, visits: sorted.map(({ exam, organs }, index) => ({
      exam: { ...exam, date_label: labels[index]! }, organs,
    })) }
  }

  dashboard(profile: string) {
    const { reports, visits } = this.collect(profile)
    const cell = (exam: Exam, items: Evidence[]) => {
      const { abnormal_count, attention_count } = selectEvidence(items)
      return { ...exam, status: overallStatus(items.map((item) => item.status)), abnormal_count, attention_count, evidence_count: abnormal_count + attention_count }
    }
    return { report_count: reports.length, year_from: visits[0]?.exam.year ?? null, year_to: visits.at(-1)?.exam.year ?? null,
      years: visits.map(({ exam, organs }) => cell(exam, [...organs.values()].flat())),
      latest_reports: reports.slice(0, 8).map(reportSummary),
      recent_findings: this.db.rows(`SELECT id,title,content,severity,year,exam_date,report_id,page,origin,file_id FROM health_findings WHERE profile_id=:profile AND severity IN ('abnormal','attention') ORDER BY year DESC,exam_date DESC,source_created_at DESC,severity DESC LIMIT 8`, { profile }),
      risk_matrix: RISK_DOMAINS.map(([id, label, targets]) => ({ id, label,
        years: visits.map(({ exam, organs }) => cell(exam, targets.flatMap((organ) => organs.get(organ) ?? []))) })) }
  }

  riskDetail(profile: string, domain: string, year: number, examKey?: string | null) {
    const entry = RISK_DOMAINS.find(([id]) => id === domain)
    if (!entry) return null
    const { visits } = this.collect(profile)
    const matches = visits.filter(({ exam }) => exam.year === year && (examKey == null || exam.exam_key === examKey))
    // Older clients can request a year alone only when that identifies one visit.
    const visit = matches.length === 1 ? matches[0] : null
    if (!visit) return null
    return { domain_id: domain, label: entry[1], ...visit.exam, ...selectEvidence(entry[2].flatMap((organ) => visit.organs.get(organ) ?? [])) }
  }

  timeline(profile: string, organ: string) {
    if (!ORGAN_LABELS[organ]) return null
    const { visits } = this.collect(profile)
    return { organ, label: ORGAN_LABELS[organ], rules_version: RULES_VERSION, years: visits.map(({ exam, organs }) => {
      const items = organs.get(organ) ?? []
      return { ...exam, status: overallStatus(items.map((item) => item.status)), ...selectEvidence(items) }
    }) }
  }

  trendRows(profile: string, canonical?: string) {
    return this.db.rows<DbMeasurement>(`SELECT * FROM health_measurements
      WHERE profile_id=:profile AND year IS NOT NULL AND confidence>=0.8 AND (value_numeric IS NOT NULL OR value_text IS NOT NULL)
      ${canonical ? 'AND canonical_id=:canonical' : ''} ORDER BY year,exam_date,source_created_at,origin,report_id,file_id,page,id`, { profile, ...(canonical ? { canonical } : {}) })
  }

  trend(profile: string, canonical: string, unit: string | null) {
    const metric = METRIC_BY_ID.get(canonical)
    if (!metric) return null
    const rows = this.trendRows(profile, canonical)
    const units = [...new Set(rows.map((item) => item.unit).filter((item): item is string => Boolean(item)))].sort()
    if (unit && !units.includes(unit)) throw new Error('该指标不存在指定单位的趋势序列')
    const selected = unit || [...units].sort((a, b) => rows.filter((item) => item.unit === b).length - rows.filter((item) => item.unit === a).length)[0] || null
    return { canonical_id: canonical, display_name: metric.display_name, category: metric.category, organ: metric.organ,
      selected_unit: selected, available_units: units, points: rows.filter((item) => item.unit === selected).map((item) => {
        const { report_id, year, exam_date, value_numeric, value_text, unit, ref_low, ref_high, ref_text, status, confidence, page } = item
        return { report_id, year, exam_date, value_numeric, value_text, unit, ref_low, ref_high, ref_text, status, confidence, page, ...sourceOf(item) }
      }) }
  }
}
