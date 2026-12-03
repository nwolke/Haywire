export interface Point { x: number; y: number }
export interface Bounds { x: number; y: number; width: number; height: number }

/** Bounding box of finite points expanded by `padding`; null when there are no usable points. */
export function computeClusterBounds(points: Point[], padding: number): Bounds | null {
  const usable = points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (usable.length === 0) return null;
  const xs = usable.map(p => p.x);
  const ys = usable.map(p => p.y);
  const minX = Math.min(...xs) - padding;
  const minY = Math.min(...ys) - padding;
  return { x: minX, y: minY, width: Math.max(...xs) + padding - minX, height: Math.max(...ys) + padding - minY };
}
