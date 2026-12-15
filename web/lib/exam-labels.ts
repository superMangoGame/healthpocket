/** Labels follow the input order (oldest first). Dates are display values, never identifiers. */
export function examLabels(exams: ReadonlyArray<{ year: number | null; exam_date: string | null }>): string[] {
  const counts = new Map<string, number>();
  for (const { year, exam_date } of exams) {
    const keys = [String(year)];
    if (exam_date) keys.push(exam_date.slice(0, 7), exam_date);
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const sequence = new Map<string, number>();
  return exams.map(({ year, exam_date }) => {
    if (!year) return "待识别";
    if (counts.get(String(year)) === 1) return String(year);
    const month = exam_date?.slice(0, 7);
    if (month && counts.get(month) === 1) return month.slice(2);
    if (exam_date && counts.get(exam_date) === 1) return exam_date.slice(2);
    const label = exam_date?.slice(2) ?? String(year);
    const index = (sequence.get(label) ?? 0) + 1;
    sequence.set(label, index);
    return `${label}·${index}`;
  });
}

/** Native select options and running text cannot stack the date digits. */
export function examDateText({ exam_date, date_label }: { exam_date: string | null; date_label: string }): string {
  const [date, sequence] = date_label.split("·");
  return (exam_date ?? date) + (sequence ? `（第 ${sequence} 份）` : "");
}
