export interface ChartPoint {
  x: number;
  y: number;
}

/**
 * Compute clean human-friendly Y-axis tick values from 0 up to max * 1.15.
 */
export function niceTicks(maxValue: number, tickCount = 4): number[] {
  const safeMax = Math.max(maxValue, 1);
  const roughStep = (safeMax * 1.15) / tickCount;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;

  let niceNormalized: number;
  if (normalized <= 1) niceNormalized = 1;
  else if (normalized <= 2) niceNormalized = 2;
  else if (normalized <= 5) niceNormalized = 5;
  else niceNormalized = 10;

  const step = Math.max(1, niceNormalized * magnitude);
  const ticks: number[] = [0];
  for (let i = 1; i <= tickCount; i++) {
    ticks.push(Math.round(step * i * 100) / 100);
  }
  return ticks;
}

/**
 * Fritsch–Carlson monotone cubic spline SVG path builder.
 * Prevents curve overshoot on step changes or zero baselines.
 */
export function buildMonotonePath(points: ChartPoint[]): string {
  const n = points.length;
  if (n === 0) return "";
  if (n === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const deltaX = points[i + 1].x - points[i].x || 1;
    const deltaY = points[i + 1].y - points[i].y;
    dx.push(deltaX);
    dy.push(deltaY);
    slopes.push(deltaY / deltaX);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = dx[i] + 2 * dx[i - 1];
      const w2 = 2 * dx[i] + dx[i - 1];
      tangents[i] =
        (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]);
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const seg = dx[i] / 3;
    const cp1x = points[i].x + seg;
    const cp1y = points[i].y + tangents[i] * seg;
    const cp2x = points[i + 1].x - seg;
    const cp2y = points[i + 1].y - tangents[i + 1] * seg;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }
  return d;
}

/**
 * Closed SVG area path under a monotone cubic curve down to baselineY.
 */
export function buildAreaPath(points: ChartPoint[], baselineY: number): string {
  if (points.length === 0) return "";
  const line = buildMonotonePath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
}

/**
 * SVG arc path using mathematical polar angles (degrees, 0 = right, counter-clockwise positive: e.g. 210 to -30).
 */
export function describeGaugeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const sx = cx + r * Math.cos(toRad(startDeg));
  const sy = cy - r * Math.sin(toRad(startDeg));
  const ex = cx + r * Math.cos(toRad(endDeg));
  const ey = cy - r * Math.sin(toRad(endDeg));
  const sweep = startDeg - endDeg;
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  // Clockwise sweep in SVG screen space when going from 210° down to -30°
  const sweepFlag = sweep >= 0 ? 1 : 0;
  return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${ex.toFixed(2)} ${ey.toFixed(2)}`;
}
