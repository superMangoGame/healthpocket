import type { GarminActivity, GarminDailyPoint } from './types';

export const activityLabels: Record<string, string> = {
  running: '跑步', treadmill_running: '跑步机', trail_running: '越野跑', track_running: '操场跑',
  cycling: '骑行', indoor_cycling: '室内骑行', road_biking: '公路骑行', mountain_biking: '山地骑行',
  walking: '步行', hiking: '徒步',
  swimming: '游泳', lap_swimming: '泳池游泳', open_water_swimming: '公开水域',
  strength_training: '力量训练', fitness_equipment: '器械训练',
  cardio: '有氧', indoor_cardio: '室内有氧', hiit: 'HIIT', elliptical: '椭圆机', stair_climbing: '爬楼',
  yoga: '瑜伽', pilates: '普拉提', breathwork: '呼吸训练',
  rowing: '划船', indoor_rowing: '划船机',
  tennis: '网球', badminton: '羽毛球', basketball: '篮球', soccer: '足球', multi_sport: '综合运动',
  other: '其他',
};
export const activityColors = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)'];
export function dateKey(value: Date): string { return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`; }
export function shiftDay(date: string, offset: number): string { const value = new Date(`${date}T12:00:00`); value.setDate(value.getDate() + offset); return dateKey(value); }
export function average(values: Array<number | null>): number | null { const valid = values.filter((v): v is number => v !== null && Number.isFinite(v)); return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null; }
export function change(current: number | null, previous: number | null): string { return current === null || previous === null || previous === 0 ? '暂无对比' : `${current >= previous ? '↑' : '↓'} ${Math.abs((current - previous) / previous * 100).toFixed(0)}%`; }
export type RangePreset = 'month' | '3m' | '6m' | '1y' | '3y' | 'custom';
export interface DateRange { from: string; to: string; preset: RangePreset }
export const rangePresets: Array<{ id: Exclude<RangePreset, 'custom'>; label: string }> = [
  { id: 'month', label: '本月' }, { id: '3m', label: '近 3 月' }, { id: '6m', label: '近半年' }, { id: '1y', label: '近 1 年' }, { id: '3y', label: '近 3 年' },
];
/** Days before the range the page also loads, for 7-day comparisons and the 12-week activity bars. */
export const CONTEXT_DAYS = 90;
/** Beyond this many days the trend charts show weekly averages instead of daily points. */
export const WEEKLY_TREND_THRESHOLD = 120;

export function monthEnd(month: string): string { return dateKey(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0)); }
export function daysBetween(from: string, to: string): number { return Math.round((Date.parse(`${to}T12:00:00`) - Date.parse(`${from}T12:00:00`)) / 86_400_000) + 1; }
export function presetRange(preset: Exclude<RangePreset, 'custom'>, today: string): DateRange {
  if (preset === 'month') return { from: `${today.slice(0, 7)}-01`, to: today, preset };
  const start = new Date(`${today}T12:00:00`);
  const months = preset === '3m' ? 3 : preset === '6m' ? 6 : preset === '1y' ? 12 : 36;
  start.setMonth(start.getMonth() - months);
  return { from: shiftDay(dateKey(start), 1), to: today, preset };
}
/** The calendar month a range covers exactly, if it is one; such ranges keep the month calendar. */
export function singleMonth(range: DateRange, today: string): string | null {
  const month = range.from.slice(0, 7);
  return range.from === `${month}-01` && (range.to === monthEnd(month) || (range.to === today && today.slice(0, 7) === month)) ? month : null;
}
export function monthRange(month: string, today: string): DateRange {
  const end = monthEnd(month);
  return { from: `${month}-01`, to: end < today ? end : today, preset: month === today.slice(0, 7) ? 'month' : 'custom' };
}
export function rangeLabel(range: DateRange, today: string): string {
  const month = singleMonth(range, today);
  if (month) return `${month.slice(0, 4)}年 ${Number(month.slice(5))}月`;
  if (range.preset !== 'custom') return rangePresets.find(p => p.id === range.preset)!.label;
  const format = (date: string) => date.slice(0, 4) === today.slice(0, 4) ? `${Number(date.slice(5, 7))}/${Number(date.slice(8))}` : date.replaceAll('-', '/');
  return `${format(range.from)} – ${format(range.to)}`;
}
export function dateList(from: string, to: string): string[] { const dates: string[] = []; for (let date = from; date <= to; date = shiftDay(date, 1)) dates.push(date); return dates; }

export function dashboardPeriod(trends: GarminDailyPoint[], activities: GarminActivity[], from: string, to: string) {
  const end = to;
  const inRange = (date: string, start: string, finish: string) => date >= start && date <= finish;
  const recent = trends.filter(p => inRange(p.date, shiftDay(end, -6), end));
  const previous = trends.filter(p => inRange(p.date, shiftDay(end, -13), shiftDay(end, -7)));
  const weeklySum = (rows: GarminDailyPoint[]) => rows.some(p => p.intensity_minutes !== null) ? rows.reduce((n, p) => n + (p.intensity_minutes ?? 0), 0) : null;
  const rangeRows = trends.filter(p => inRange(p.date, from, end));
  const hrvRows = rangeRows.filter(p => p.hrv_last_night !== null || p.hrv_weekly_avg !== null);
  return { end, rangeRows, rangeActivities: activities.filter(a => inRange(a.date, from, end)), recent, previous,
    sleep: average(recent.map(p => p.sleep_score)), previousSleep: average(previous.map(p => p.sleep_score)),
    intensity: weeklySum(recent), previousIntensity: weeklySum(previous),
    fitness: trends.filter(p => p.date <= end && p.fitness_age !== null).at(-1) ?? null,
    hrvAverage: average(hrvRows.map(p => p.hrv_last_night ?? p.hrv_weekly_avg)),
    hrvRecords: hrvRows.length,
  };
}

export interface HeatmapCell { date: string; inRange: boolean; count: number; minutes: number; level: 0 | 1 | 2 | 3 | 4 }
/**
 * A year-style activity heatmap: one column per week (Sunday first), padded to
 * whole weeks so every column has seven cells. Level follows the day's total
 * activity minutes, not the session count, so one long ride outranks two walks.
 */
export function activityHeatmap(activities: GarminActivity[], from: string, to: string): { weeks: HeatmapCell[][]; months: Array<{ column: number; label: string }> } {
  const byDate = new Map<string, { count: number; minutes: number }>();
  for (const a of activities) { const day = byDate.get(a.date) ?? { count: 0, minutes: 0 }; day.count++; day.minutes += a.duration_seconds / 60; byDate.set(a.date, day); }
  const start = shiftDay(from, -new Date(`${from}T12:00:00`).getDay());
  const weeks: HeatmapCell[][] = [];
  const months: Array<{ column: number; label: string }> = [];
  for (let date = start; date <= to; date = shiftDay(date, 1)) {
    if (new Date(`${date}T12:00:00`).getDay() === 0) weeks.push([]);
    const day = byDate.get(date) ?? { count: 0, minutes: 0 };
    const inRange = date >= from && date <= to;
    const level = !inRange || !day.count ? 0 : day.minutes < 30 ? 1 : day.minutes < 60 ? 2 : day.minutes < 90 ? 3 : 4;
    weeks.at(-1)!.push({ date, inRange, count: inRange ? day.count : 0, minutes: inRange ? day.minutes : 0, level });
    if (inRange && (date === from || date.endsWith('-01'))) {
      const multiYear = from.slice(0, 4) !== to.slice(0, 4);
      const monthNum = Number(date.slice(5, 7));
      const text = multiYear && monthNum === 1 ? `${date.slice(0, 4)}年` : `${monthNum}月`;
      const label = { column: weeks.length - 1, label: text };
      const last = months.at(-1);
      // Labels need two columns of room. A range starting at a month's tail
      // yields to the next month, which owns most of those first columns.
      if (!last || label.column > last.column + 1) months.push(label);
      else if (months.length === 1 && !from.endsWith('-01')) months[0] = label;
    }
  }
  return { weeks, months };
}

/** Daily points for short ranges; weekly averages (labelled by week start) for long ones. */
export function trendSeries(data: GarminDailyPoint[], from: string, to: string, value: (row: GarminDailyPoint) => number | null): Array<{ date: string; value: number | null }> {
  const lookup = new Map(data.map(p => [p.date, p]));
  const dates = dateList(from, to);
  const showYear = dates.length > 366;
  const label = (date: string) => showYear ? date.slice(2).replaceAll('-', '/') : date.slice(5).replace('-', '/');
  if (dates.length <= WEEKLY_TREND_THRESHOLD) return dates.map(date => { const row = lookup.get(date); return { date: label(date), value: row ? value(row) : null }; });
  const series: Array<{ date: string; value: number | null }> = [];
  for (let i = 0; i < dates.length; i += 7) {
    const week = dates.slice(i, i + 7);
    const avg = average(week.map(date => { const row = lookup.get(date); return row ? value(row) : null; }));
    series.push({ date: label(week[0]!), value: avg === null ? null : Math.round(avg * 10) / 10 });
  }
  return series;
}

export type BucketGranularity = 'day' | 'week' | 'month';
interface DateBucket { start: string; end: string; date: string; periodLabel: string }

function nextMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5));
  return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, '0')}`;
}

function rangeBuckets(from: string, to: string): { granularity: BucketGranularity; granularityLabel: string; buckets: DateBucket[] } {
  const span = daysBetween(from, to);
  const multiYear = from.slice(0, 4) !== to.slice(0, 4);
  if (span <= 14) {
    const buckets = dateList(from, to).map(d => ({
      start: d, end: d,
      date: multiYear ? d.slice(2).replaceAll('-', '/') : d.slice(5).replace('-', '/'),
      periodLabel: d,
    }));
    return { granularity: 'day', granularityLabel: '按天', buckets };
  }
  if (span <= WEEKLY_TREND_THRESHOLD) {
    const dates = dateList(from, to);
    const buckets: DateBucket[] = [];
    for (let i = 0; i < dates.length; i += 7) {
      const slice = dates.slice(i, i + 7);
      const start = slice[0]!;
      const end = slice.at(-1)!;
      buckets.push({
        start, end,
        date: multiYear ? start.slice(2).replaceAll('-', '/') : start.slice(5).replace('-', '/'),
        periodLabel: start === end ? start : `${start} – ${end}`,
      });
    }
    return { granularity: 'week', granularityLabel: '按周', buckets };
  }
  const buckets: DateBucket[] = [];
  const lastMonth = to.slice(0, 7);
  for (let month = from.slice(0, 7); month <= lastMonth; month = nextMonth(month)) {
    const start = month === from.slice(0, 7) ? from : `${month}-01`;
    const end = month === lastMonth ? to : monthEnd(month);
    buckets.push({
      start, end,
      date: multiYear ? `${month.slice(2, 4)}/${month.slice(5)}` : `${Number(month.slice(5))}月`,
      periodLabel: `${month.slice(0, 4)}年${Number(month.slice(5))}月`,
    });
  }
  return { granularity: 'month', granularityLabel: '按月', buckets };
}

export interface ActivityBarPoint {
  date: string;
  periodLabel: string;
  count: number;
  minutes: number;
}

export interface ActivitySeriesResult {
  granularity: BucketGranularity;
  granularityLabel: string;
  points: ActivityBarPoint[];
  totalCount: number;
  totalMinutes: number;
}

/** Activity bar series synchronized with the selected date range (daily / weekly / monthly). */
export function activitySeries(activities: GarminActivity[], from: string, to: string): ActivitySeriesResult {
  const { granularity, granularityLabel, buckets } = rangeBuckets(from, to);
  const inRange = activities.filter(a => a.date >= from && a.date <= to);
  let totalMinutes = 0;
  const points = buckets.map(bucket => {
    let count = 0;
    let seconds = 0;
    for (const a of inRange) {
      if (a.date >= bucket.start && a.date <= bucket.end) {
        count += 1;
        seconds += a.duration_seconds;
      }
    }
    const minutes = Math.round(seconds / 60);
    totalMinutes += minutes;
    return { date: bucket.date, periodLabel: bucket.periodLabel, count, minutes };
  });
  return { granularity, granularityLabel, points, totalCount: inRange.length, totalMinutes };
}

export interface IntensityBarPoint {
  date: string;
  periodLabel: string;
  moderate: number;
  vigorous: number;
  vigorousWeighted: number;
  total: number;
  days: number;
}

export interface IntensityStatsResult {
  granularity: BucketGranularity;
  granularityLabel: string;
  points: IntensityBarPoint[];
  total: number;
  moderateTotal: number;
  vigorousTotal: number;
  weeklyAvg: number | null;
  recordedDays: number;
  activeDays: number;
  targetWeeks: number;
  totalWeeks: number;
  hasBreakdown: boolean;
}

export const WHO_WEEKLY_INTENSITY_TARGET = 150;

/** Moderate & vigorous intensity minutes statistics synchronized with the selected date range. */
export function intensityStats(trends: GarminDailyPoint[], from: string, to: string): IntensityStatsResult {
  const { granularity, granularityLabel, buckets } = rangeBuckets(from, to);
  const lookup = new Map(trends.map(row => [row.date, row]));
  let total = 0;
  let moderateTotal = 0;
  let vigorousTotal = 0;
  let recordedDays = 0;
  let activeDays = 0;
  let hasBreakdown = false;

  const extract = (row: GarminDailyPoint | undefined) => {
    if (!row) return null;
    const hasSplit = row.moderate_intensity_minutes != null || row.vigorous_intensity_minutes != null;
    if (!hasSplit && row.intensity_minutes === null) return null;
    if (hasSplit) {
      hasBreakdown = true;
      const moderate = Math.round(row.moderate_intensity_minutes ?? 0);
      const vigorous = Math.round(row.vigorous_intensity_minutes ?? 0);
      const vigorousWeighted = vigorous * 2;
      const dayTotal = row.intensity_minutes !== null ? Math.round(row.intensity_minutes) : moderate + vigorousWeighted;
      return { moderate, vigorous, vigorousWeighted, total: dayTotal };
    }
    const dayTotal = Math.round(row.intensity_minutes!);
    return { moderate: dayTotal, vigorous: 0, vigorousWeighted: 0, total: dayTotal };
  };

  const dates = dateList(from, to);
  const perDay = new Map<string, { moderate: number; vigorous: number; vigorousWeighted: number; total: number }>();
  for (const d of dates) {
    const item = extract(lookup.get(d));
    if (!item) continue;
    perDay.set(d, item);
    recordedDays += 1;
    if (item.total > 0) activeDays += 1;
    total += item.total;
    moderateTotal += item.moderate;
    vigorousTotal += item.vigorous;
  }

  let targetWeeks = 0;
  let totalWeeks = 0;
  for (let i = 0; i < dates.length; i += 7) {
    const slice = dates.slice(i, i + 7);
    let weekRecorded = 0;
    let weekTotal = 0;
    for (const d of slice) {
      const item = perDay.get(d);
      if (item) { weekRecorded += 1; weekTotal += item.total; }
    }
    if (weekRecorded > 0) {
      totalWeeks += 1;
      if (weekTotal >= WHO_WEEKLY_INTENSITY_TARGET) targetWeeks += 1;
    }
  }

  const points: IntensityBarPoint[] = buckets.map(bucket => {
    let moderate = 0;
    let vigorous = 0;
    let vigorousWeighted = 0;
    let bucketTotal = 0;
    let days = 0;
    for (const d of dateList(bucket.start, bucket.end)) {
      const item = perDay.get(d);
      if (!item) continue;
      moderate += item.moderate;
      vigorous += item.vigorous;
      vigorousWeighted += item.vigorousWeighted;
      bucketTotal += item.total;
      days += 1;
    }
    return { date: bucket.date, periodLabel: bucket.periodLabel, moderate, vigorous, vigorousWeighted, total: bucketTotal, days };
  });

  const weeklyAvg = recordedDays > 0 ? Math.round((total / recordedDays) * 7) : null;
  return {
    granularity, granularityLabel, points,
    total, moderateTotal, vigorousTotal,
    weeklyAvg, recordedDays, activeDays, targetWeeks, totalWeeks, hasBreakdown,
  };
}
