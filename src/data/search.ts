import { foldKey } from '../domain/names';
import type { RouteRec, StopRec } from './types';

function lev1(a: string, b: string): boolean {
  // distância de edição ≤ 1
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

interface Entry<T> {
  item: T;
  key: string;
  words: string[];
  code: string;
}

function scoreEntry(e: Entry<unknown>, q: string, tokens: string[]): number {
  if (!q) return 0;
  if (e.code === q) return 1000;
  if (e.code.startsWith(q) && q.length >= 2) return 700 - e.code.length;
  if (e.key === q) return 900;
  if (e.key.startsWith(q)) return 800 - e.key.length / 10;
  let score = 0;
  for (const t of tokens) {
    let best = 0;
    for (const w of e.words) {
      if (w === t) best = Math.max(best, 60);
      else if (w.startsWith(t)) best = Math.max(best, 45);
      else if (t.length >= 4 && (lev1(w, t) || lev1(w.slice(0, t.length), t))) best = Math.max(best, 20);
      else if (t.length >= 3 && w.includes(t)) best = Math.max(best, 12);
    }
    if (!best) return 0;
    score += best;
  }
  return score;
}

export class StopSearch {
  private entries: Entry<StopRec>[];
  constructor(stops: StopRec[]) {
    this.entries = stops.map((s) => {
      const key = foldKey(s.name);
      return { item: s, key, words: key.split(' '), code: s.id.toLowerCase() };
    });
  }
  search(query: string, limit = 40): StopRec[] {
    const q = foldKey(query);
    if (!q) return [];
    const tokens = q.split(' ').filter(Boolean);
    const scored: { s: StopRec; score: number }[] = [];
    for (const e of this.entries) {
      const score = scoreEntry(e, q, tokens);
      if (score > 0) scored.push({ s: e.item, score });
    }
    scored.sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name, 'pt'));
    return scored.slice(0, limit).map((x) => x.s);
  }
}

export function searchRoutes(routes: RouteRec[], query: string): RouteRec[] {
  const q = foldKey(query);
  if (!q) return [];
  const tokens = q.split(' ');
  return routes
    .map((r) => {
      const short = r.short.toLowerCase();
      const key = foldKey(`${r.long} ${r.dirs.map((d) => d.headsign).join(' ')}`);
      let score = 0;
      if (short === q) score = 1000;
      else if (short.startsWith(q)) score = 500;
      else score = scoreEntry({ item: r, key, words: key.split(' '), code: short }, q, tokens);
      return { r, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.r.sort - b.r.sort)
    .map((x) => x.r);
}
