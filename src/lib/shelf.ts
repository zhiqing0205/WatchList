// Page by complete cards (including their gap), not by viewport pixels.
// The final page may be shorter. Returning from it must align with the
// preceding page rather than skipping an item.
export function shelfDestination(offset: number, stride: number, pageSize: number, max: number, direction: -1 | 1) {
  if (stride <= 0 || max <= 0) return 0;
  const page = Math.max(1, pageSize) * stride;
  const index = direction > 0 ? Math.floor((offset + 2) / page) + 1 : Math.ceil((offset - 2) / page) - 1;
  return Math.max(0, Math.min(max, index * page));
}
