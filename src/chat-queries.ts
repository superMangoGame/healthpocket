import { localDate, shiftDay, type GarminMetric, type Granularity } from './garmin-query.ts'

type Range = { from: string; to: string }
export type ChartLookup = Lookup | { name: 'health_metric_trend'; input: { title: string } }
type Lookup =
  | { name: 'garmin_daily_metrics'; input: Range & { metrics: GarminMetric[]; granularity?: Granularity } }
  | { name: 'garmin_activities' | 'daily_health_insights'; input: Range }

const keywords: Array<[RegExp, GarminMetric[]]> = [
  [/HRV.*(?:峰值|最高)|最高.*HRV/i, ['hrv_5min_high']],
  [/HRV|心率变异/i, ['hrv_last_night', 'hrv_weekly_avg']],
  [/深睡|睡眠阶段/, ['deep_sleep_hours', 'light_sleep_hours', 'rem_sleep_hours']],
  [/浅睡|清醒时间|REM/i, ['light_sleep_hours', 'awake_sleep_hours', 'rem_sleep_hours']],
  [/睡眠分|睡眠评分/, ['sleep_score']],
  [/睡眠|睡了|睡得|睡觉|睡多久|熬夜|入睡/, ['sleep_hours', 'sleep_score']],
  [/最高心率|最大心率/, ['max_hr']],
  [/最低心率/, ['min_hr']],
  [/心率(?!变异)|心跳|静息/, ['resting_hr', 'min_hr', 'max_hr']],
  [/压力/, ['average_stress', 'max_stress']],
  [/电量|身体能量/, ['body_battery_high', 'body_battery_low']],
  [/步数|走了|多少步|每天几步/, ['steps']],
  [/里程|距离|公里/, ['distance_km']],
  [/消耗|卡路里|热量/, ['active_calories', 'total_calories']],
  [/血氧/, ['spo2_avg', 'spo2_low']],
  [/呼吸/, ['respiration_avg', 'respiration_sleep']],
  [/强度|活动分钟/, ['intensity_minutes', 'moderate_intensity_minutes', 'vigorous_intensity_minutes']],
  [/准备度|恢复情况|恢复得/, ['training_readiness', 'hrv_last_night', 'resting_hr']],
  [/身体年龄|体能年龄/, ['fitness_age']],
  [/摄氧|VO2/i, ['vo2_max']],
]

function calendarMonth(date: string, offset: number): Range {
  const first = new Date(date.slice(0, 7) + '-01T12:00:00')
  first.setMonth(first.getMonth() + offset)
  const from = localDate(first)
  first.setMonth(first.getMonth() + 1, 0)
  return { from, to: localDate(first) }
}

// Resolve common requests even for models without function calling. Leave
// ambiguous calendar expressions to the model instead of showing a wrong chart.
function dates(text: string, today: string, focus?: Range): Range | null {
  text = text.replace(/\s+/g, '')
  const explicit = [...text.matchAll(/(\d{4})[-年/](\d{1,2})[-月/](\d{1,2})/g)]
    .map(([, y, m, d]) => [y, m!.padStart(2, '0'), d!.padStart(2, '0')].join('-'))
  if (explicit.length) {
    if (explicit.length > 2 || explicit.some(date => !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) return null
    const [from, to = from] = explicit.sort()
    return { from: from!, to: to! }
  }
  const month = text.match(/(\d{4})[-年/](\d{1,2})月?/)
  if (month) {
    if (Number(month[2]) < 1 || Number(month[2]) > 12) return null
    return calendarMonth(month[1] + '-' + month[2]!.padStart(2, '0'), 0)
  }
  if (/今天|今日|昨天|昨日|前天/.test(text)) {
    const date = shiftDay(today, /前天/.test(text) ? -2 : /昨天|昨日/.test(text) ? -1 : 0)
    return { from: date, to: date }
  }
  const duration = text.match(/(?:近|过去|最近的)(\d{1,3}|一|两|二|三|四|七|半)个?(天|日|周|星期|月|年)/)
  if (duration) {
    const n = Number(duration[1]) || ({ 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 七: 7, 半: 0.5 } as Record<string, number>)[duration[1]!]
    if (!n || n > 365) return null
    const unit = duration[2]!
    if (n === 0.5 && unit === '月') return { from: shiftDay(today, -14), to: today }
    if (unit === '月' || unit === '年') {
      const prev = calendarMonth(today, -n * (unit === '年' ? 12 : 1))
      const start = Math.min(Number(today.slice(-2)), Number(prev.to.slice(-2)))
      return { from: shiftDay(prev.from, start), to: today }
    }
    return { from: shiftDay(today, 1 - Math.round(n * (unit === '周' || unit === '星期' ? 7 : 1))), to: today }
  }
  if (/上个?月/.test(text)) return calendarMonth(today, -1)
  if (/本月|这个月/.test(text)) return { from: today.slice(0, 7) + '-01', to: today }
  if (/[上本这]周/.test(text)) {
    const start = shiftDay(today, -((new Date(today + 'T12:00:00').getDay() + 6) % 7))
    return text.includes('上周') ? { from: shiftDay(start, -7), to: shiftDay(start, -1) } : { from: start, to: today }
  }
  if (/去年|今年|前年|\d{4}年/.test(text)) {
    const year = text.match(/(\d{4})年/)?.[1] ?? String(Number(today.slice(0, 4)) - (text.includes('去年') ? 1 : text.includes('前年') ? 2 : 0))
    return { from: year + '-01-01', to: year === today.slice(0, 4) ? today : year + '-12-31' }
  }
  if (/\d+[年月日号周天]|[一二三四五六七八九十]+月/.test(text)) return null
  return focus ?? { from: shiftDay(today, -29), to: today }
}

export function excludesDaily(question: string): boolean {
  return /(不要|无需|不用|别).{0,8}(手表|运动|日常|佳明|Garmin|数据)/i.test(question.slice(0, 500))
}

export function dailyLookups(question: string, previous: string, today: string, focus?: Range): Lookup[] {
  const text = question.slice(0, 500)
  const followUp = /那|呢|换成|对比|画图|图表|趋势|上周|上个月/.test(text)
  const inherited = followUp && previous && !focus && !/最近|近期|这段/.test(text) ? dates(previous.slice(0, 500), today) : null
  const range = dates(text, today, focus ?? inherited ?? undefined)
  if (!range) return []
  const matches = (s: string) => ({
    metrics: [...new Set(keywords.flatMap(([pattern, ids]) => pattern.test(s) ? ids : []))],
    workouts: /运动|跑步|跑了|骑行|骑车|游泳|锻炼|训练(?!准备度)|健身/.test(s),
    summary: /日常健康|日常数据|身体年龄|体能年龄|恢复|健康概览|佳明|Garmin/i.test(s),
  })
  let intent = matches(text)
  if (!intent.metrics.length && !intent.workouts && !intent.summary && followUp) intent = matches(previous.slice(0, 500))
  const ranges = [range]
  if (/上个?月/.test(text) && /本月|这个月|(?:近|过去)\s*(?:1|一)个?月/.test(text)) {
    ranges.push(text.includes('本月') || text.includes('这个月') ? { from: today.slice(0, 7) + '-01', to: today } : calendarMonth(today, -1))
  } else if (/上周/.test(text) && /本周|这周/.test(text)) {
    ranges.push({ from: shiftDay(range.to, 1), to: today })
  }
  const lookups: Lookup[] = []
  const granularity = /按周|每周|周均/.test(text) ? 'week' : /按月|每月|月均/.test(text) ? 'month' : /每天|逐日|每日/.test(text) ? 'day' : undefined
  for (const period of ranges) {
    if (intent.metrics.length) lookups.push({ name: 'garmin_daily_metrics', input: { ...period, metrics: intent.metrics, granularity } })
    if (intent.workouts) lookups.push({ name: 'garmin_activities', input: period })
    if (intent.summary) lookups.push({ name: 'daily_health_insights', input: period })
  }
  return lookups
}
