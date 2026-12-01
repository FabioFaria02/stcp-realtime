export type LngLat = [number, number];

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Distância em metros (haversine). */
export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Aproximação rápida para distâncias curtas (equirectangular), em metros. */
export function fastDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const x = rad(lon2 - lon1) * Math.cos(rad((lat1 + lat2) / 2));
  const y = rad(lat2 - lat1);
  return Math.sqrt(x * x + y * y) * R;
}

/** Índice espacial simples em grelha para pesquisas "perto de mim". */
export class GridIndex<T extends { lat: number; lon: number }> {
  private cells = new Map<string, T[]>();
  constructor(
    items: T[],
    private cellDeg = 0.005,
  ) {
    for (const it of items) {
      const k = this.key(it.lat, it.lon);
      const c = this.cells.get(k);
      if (c) c.push(it);
      else this.cells.set(k, [it]);
    }
  }
  private key(lat: number, lon: number) {
    return `${Math.floor(lat / this.cellDeg)}:${Math.floor(lon / this.cellDeg)}`;
  }
  near(lat: number, lon: number, radius: number): { item: T; dist: number }[] {
    const span = Math.ceil(radius / (this.cellDeg * 80000)) + 1;
    const ci = Math.floor(lat / this.cellDeg);
    const cj = Math.floor(lon / this.cellDeg);
    const out: { item: T; dist: number }[] = [];
    for (let i = ci - span; i <= ci + span; i++)
      for (let j = cj - span; j <= cj + span; j++) {
        for (const it of this.cells.get(`${i}:${j}`) ?? []) {
          const d = fastDistance(lat, lon, it.lat, it.lon);
          if (d <= radius) out.push({ item: it, dist: d });
        }
      }
    return out.sort((a, b) => a.dist - b.dist);
  }
}

/** Projecta um ponto numa polilinha [lat, lon][]; devolve o índice do segmento e a fracção. */
export function nearestOnPath(path: [number, number][], lat: number, lon: number): { seg: number; t: number; dist: number } {
  let best = { seg: 0, t: 0, dist: Infinity };
  const kx = Math.cos(rad(lat));
  for (let i = 0; i < path.length - 1; i++) {
    const [ay, ax0] = path[i];
    const [by, bx0] = path[i + 1];
    const ax = ax0 * kx;
    const bx = bx0 * kx;
    const px = lon * kx;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((px - ax) * dx + (lat - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + t * dx;
    const qy = ay + t * dy;
    const d = Math.hypot(px - qx, lat - qy) * 111_195;
    if (d < best.dist) best = { seg: i, t, dist: d };
  }
  return best;
}

export function walkMinutes(meters: number): number {
  // 4,5 km/h com factor de desvio 1,25 para ruas reais
  return Math.max(1, Math.round((meters * 1.25) / 75));
}
