export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };