export interface Point { x: number; y: number }
export interface Bounds { x: number; y: number; width: number; height: number }

/** Bounding box of finite points expanded by `padding`; null when empty or containing an excluded point. */
export function computeClusterBounds(points: Point[], padding: number, excludedPoints: Point[] = []): Bounds | null {
  const usable = points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (usable.length === 0) return null;
  const xs = usable.map(p => p.x);
  const ys = usable.map(p => p.y);
  const minX = Math.min(...xs) - padding;
  const minY = Math.min(...ys) - padding;
  const maxX = Math.max(...xs) + padding;
  const maxY = Math.max(...ys) + padding;
  if (excludedPoints.some(point => (
    Number.isFinite(point.x) && Number.isFinite(point.y) &&
    point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY
  ))) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
