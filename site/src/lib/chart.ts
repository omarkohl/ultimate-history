interface Span {
  name: string;
  start: number | null;
  end: number | null;
}

export interface Bar {
  name: string;
  start: number;
  end: number;
  row: number;
}

export function packRows(
  spans: Span[],
  { from, to, gap }: { from: number; to: number; gap: number },
): Bar[] {
  const rowEnds: number[] = [];
  return spans
    .flatMap(({ name, start, end }) =>
      start !== null && end !== null && end >= from && start <= to
        ? [{ name, start: Math.max(start, from), end: Math.min(end, to) }]
        : [],
    )
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((bar) => {
      const free = rowEnds.findIndex((end) => end + gap <= bar.start);
      const row = free === -1 ? rowEnds.length : free;
      rowEnds[row] = bar.end;
      return { ...bar, row };
    });
}
