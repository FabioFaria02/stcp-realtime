import { fastDistance } from './geo';

export interface Pt {
  lat: number;
  lon: number;
}

export interface Progress {
  /** posição fraccionária ao longo das paragens (2.4 = entre a 3.ª e a 4.ª paragem) */
  pos: number;
  /** atraso estimado em segundos (positivo = atrasado) */
  delay: number;
  /** distância do autocarro ao percurso (m) — valores altos indicam baixa confiança */
  offRoute: number;
}

function segDistance(p: Pt, a: Pt, b: Pt): { d: number; t: number } {
  const kx = Math.cos((p.lat * Math.PI) / 180);
  const ax = a.lon * kx;
  const bx = b.lon * kx;
  const px = p.lon * kx;
  const dx = bx - ax;
  const dy = b.lat - a.lat;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (p.lat - a.lat) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const q = { lat: a.lat + t * dy, lon: (ax + t * dx) / kx };
  return { d: fastDistance(p.lat, p.lon, q.lat, q.lon), t };
}

/**
 * Estima onde está o autocarro na sequência de paragens e qual o atraso face ao horário.
 * `times` são os segundos programados em cada paragem; `nowSec` no mesmo referencial.
 */
export function estimateProgress(stops: Pt[], times: number[], bus: Pt, nowSec: number): Progress {
  let best = { cost: Infinity, pos: 0, d: Infinity };
  for (let i = 0; i < stops.length - 1; i++) {
    const { d, t } = segDistance(bus, stops[i], stops[i + 1]);
    const sched = times[i] + t * (times[i + 1] - times[i]);
    // penalizar segmentos muito longe do horário (resolve percursos circulares / ida e volta na mesma rua)
    const timePenalty = Math.max(0, Math.abs(nowSec - sched) - 600) * 0.4;
    const cost = d + timePenalty;
    if (cost < best.cost) best = { cost, pos: i + t, d };
  }
  if (stops.length === 1) best = { cost: 0, pos: 0, d: fastDistance(bus.lat, bus.lon, stops[0].lat, stops[0].lon) };
  const i = Math.floor(best.pos);
  const t = best.pos - i;
  const schedAtPos = i + 1 < times.length ? times[i] + t * (times[i + 1] - times[i]) : times[i];
  const delay = Math.max(-300, Math.min(45 * 60, nowSec - schedAtPos));
  return { pos: best.pos, delay, offRoute: best.d };
}

/** Horas previstas (s) em cada paragem a partir de um atraso conhecido. */
export function projectTimes(times: number[], delay: number, fromPos = 0, clampEarly = true): number[] {
  // Com atraso inferido por GPS, autocarros "adiantados" normalmente aguardam: limitar a 1 min.
  // Com previsão oficial da STCP, usar o valor tal como vem.
  const d = clampEarly ? Math.max(delay, -60) : delay;
  return times.map((t, k) => (k >= fromPos ? t + d : t));
}
