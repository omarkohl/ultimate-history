export function cycleIndex(
  count: number,
  current: number,
  backwards: boolean,
): number {
  if (current === -1) {
    return backwards ? count - 1 : 0;
  }
  return (current + (backwards ? count - 1 : 1)) % count;
}
