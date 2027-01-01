import { useMemo, useState } from 'react';
import { getYearDates, formatReadableDate } from '@/lib/dates';
import { buildLogIndex, calculateDaySummary } from '@/lib/scoring';
import type { DailyLog, Habit, Supplement, SupplementLog } from '@/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function YearHeatmap({
  year = 2027,
  habits,
  logs,
  supplements,
  supplementLogs,
  onSelectDate,
}: {
  year?: number;
  habits: Habit[];
  logs: DailyLog[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  onSelectDate: (date: string) => void;
}) {
  const [hovered, setHovered] = useState<{ date: string; text: string } | null>(null);

  const { columns, monthMarkers } = useMemo(() => {
    const dates = getYearDates(year);
    const logIndex = buildLogIndex(logs);
    const summaries = dates.map((d) => calculateDaySummary(d, habits, logIndex, supplements, supplementLogs));

    // Align first week column to Monday (0=Mon..6=Sun)
    const firstDate = new Date(year, 0, 1, 12, 0, 0);
    const leadOffset = (firstDate.getDay() + 6) % 7;
    const cells: Array<{ date: string; rate: number; hasData: boolean; isRest: boolean; completed: number; available: number } | null> =
      Array.from({ length: leadOffset }, () => null);

    for (const s of summaries) {
      cells.push({
        date: s.localDate,
        rate: s.completionRate,
        hasData: s.hasAnyData,
        isRest: s.isRestDay,
        completed: s.completed,
        available: s.available,
      });
    }

    const cols: Array<typeof cells> = [];
    for (let i = 0; i < cells.length; i += 7) {
      const col = cells.slice(i, i + 7);
      while (col.length < 7) col.push(null);
      cols.push(col);
    }

    const markers: Array<{ colIndex: number; label: string }> = [];
    let lastMonth = -1;
    cols.forEach((col, colIndex) => {
      const firstReal = col.find((c) => c !== null);
      if (firstReal) {
        const m = Number(firstReal.date.slice(5, 7)) - 1;
        if (m !== lastMonth) {
          markers.push({ colIndex, label: MONTHS[m] });
          lastMonth = m;
        }
      }
    });

    return { columns: cols, monthMarkers: markers };
  }, [year, habits, logs, supplements, supplementLogs]);

  const cellColor = (cell: { hasData: boolean; isRest: boolean; rate: number }) => {
    if (cell.isRest) return 'bg-[#A78BFA]/45';
    if (!cell.hasData) return 'bg-[#172033]/80';
    if (cell.rate >= 90) return 'bg-[#4ADE80]';
    if (cell.rate >= 70) return 'bg-[#22D3EE]';
    if (cell.rate >= 40) return 'bg-[#22D3EE]/55';
    if (cell.rate > 0) return 'bg-[#22D3EE]/28';
    return 'bg-[#FB7185]/30';
  };

  return (
    <div className="surface-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#E5E7EB]">{year} Consistency Heatmap</h3>
          <p className="text-[11px] text-[#94A3B8]">Tap any day to inspect or log records. Purple = rest day.</p>
        </div>
        {hovered ? (
          <span className="text-xs font-medium text-[#22D3EE] tabular-nums">{hovered.text}</span>
        ) : (
          <div className="flex items-center gap-1.5 text-[10px] text-[#94A3B8]">
            <span>No data</span>
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#172033]" />
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#22D3EE]/40" />
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#22D3EE]" />
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#4ADE80]" />
            <span>90%+</span>
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#A78BFA]/60 ml-1" />
            <span>Rest</span>
          </div>
        )}
      </div>

      <div className="overflow-x-auto thin-scrollbar pb-2">
        <div className="min-w-[680px]">
          <div className="flex mb-1 relative h-4">
            {monthMarkers.map((m) => (
              <span
                key={`${m.label}-${m.colIndex}`}
                className="absolute text-[10px] text-[#94A3B8]"
                style={{ left: `${(m.colIndex / columns.length) * 100}%` }}
              >
                {m.label}
              </span>
            ))}
          </div>
          <div className="flex gap-[3px]">
            {columns.map((col, ci) => (
              <div key={ci} className="flex flex-col gap-[3px] flex-1">
                {col.map((cell, ri) =>
                  cell ? (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => onSelectDate(cell.date)}
                      onMouseEnter={() =>
                        setHovered({
                          date: cell.date,
                          text: cell.isRest
                            ? `${formatReadableDate(cell.date, 'MMM d')} · Rest day`
                            : cell.hasData
                              ? `${formatReadableDate(cell.date, 'MMM d')} · ${cell.completed}/${cell.available} (${cell.rate}%)`
                              : `${formatReadableDate(cell.date, 'MMM d')} · No data`,
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                      aria-label={`${cell.date}: ${cell.hasData ? `${cell.rate}%` : 'No data'}`}
                      className={`aspect-square w-full rounded-[3px] transition-transform hover:scale-125 ${cellColor(cell)}`}
                    />
                  ) : (
                    <div key={`empty-${ci}-${ri}`} className="aspect-square w-full" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
