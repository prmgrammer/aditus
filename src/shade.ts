/**
 * The shade's unroll: a clip-path whose lower edge is a wave. It drops from the
 * top of the shade, leading at the menu button and evening out as it falls,
 * until the whole shade shows. Closing plays it backwards, rolling the shade up.
 */

/** Wave height, in percent of the shade's height. */
const AMPLITUDE = 3;
/** Number of waves across the shade. */
const WAVES = 1.5;
/** How far the edge leads at the button, at the start, in percent of the height. */
const LEAD = 30;
/** Horizontal step between points, in percent of the width. */
const STEP = 5;
const SAMPLES = 24;

export const OPEN_MS = 420;
export const CLOSE_MS = 300;
export const EASING = 'cubic-bezier(.3,.7,.3,1)';

const pct = (n: number): string => `${Number(n.toFixed(2))}%`;

/**
 * The shade's clip at progress `t` (0 hidden, 1 shown), for a button centred
 * `origin` percent across. The number of points never changes, so the browser
 * can interpolate between any two frames.
 */
export function shadeEdge(t: number, origin: number): string {
  const p = Math.min(1, Math.max(0, t));
  // From wholly above the top edge to wholly below the bottom one.
  const start = -(AMPLITUDE + LEAD);
  const end = 100 + AMPLITUDE;
  const level = start + (end - start) * p;
  const lead = LEAD * (1 - p);
  const phase = p * Math.PI * 2;
  const y = (x: number): number =>
    level + AMPLITUDE * Math.sin((x / 100) * WAVES * 2 * Math.PI + phase) + lead * (1 - Math.abs(x - origin) / 100);
  const points: string[] = ['0% 0%', '100% 0%'];
  for (let x = 100; x >= 0; x -= STEP) points.push(`${pct(x)} ${pct(y(x))}`);
  return `polygon(${points.join(', ')})`;
}

/** Keyframes for the unroll, from hidden to shown. */
export function shadeFrames(origin: number): Keyframe[] {
  return Array.from({ length: SAMPLES + 1 }, (_, i) => ({
    offset: i / SAMPLES,
    clipPath: shadeEdge(i / SAMPLES, origin),
  }));
}
