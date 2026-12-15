import type { XAxisTickContentProps } from "recharts";

/** Keep the readable date available to assistive technology when stacking the digits. */
export function ExamDate({ label }: { label: string }) {
  const [date, sequence] = label.split("·");
  const [year, month, day] = date.split("-");
  if (!month && !sequence) return <>{label}</>;

  return (
    <span className="exam-date mono" role="img" aria-label={label}>
      <span className="exam-date-year">{year}</span>
      {month && (
        <span className="exam-date-parts">
          <span>{month}</span>
          {day && <span>{day}</span>}
        </span>
      )}
      {sequence && <sup>{sequence}</sup>}
    </span>
  );
}

export function ExamDateTick({ x, y, payload }: XAxisTickContentProps) {
  return (
    <foreignObject x={Number(x) - 24} y={y} width={48} height={24}>
      <span className="exam-date-tick mono"><ExamDate label={String(payload.value)} /></span>
    </foreignObject>
  );
}
