import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TimetableIndex } from '../../src/data/timetable';
import type { StopRec, TimetableFile } from '../../src/data/types';
import { buildNetwork, plan } from '../../src/planner/raptor';
import { servicesForDate } from '../../src/domain/serviceDay';

// Rede sintética: linha A (S1→S2→S3) e linha B (S3→S4), com S1..S4 em linha recta (~1 km entre si)
const stop = (id: string, lon: number): StopRec => ({ id, agency: 'stcp', name: id, lat: 41.15, lon, zone: '', routes: [], towards: [] });
const stops = [stop('S1', -8.65), stop('S2', -8.638), stop('S3', -8.626), stop('S4', -8.614)];
const H = 3600;
const tt: TimetableFile = {
  meta: { generatedAt: '', feedStart: '', feedEnd: '', version: '', source: '', feeds: [] },
  services: [{ id: 'U', type: 'U', agency: 'stcp' }],
  calendars: {
    stcp: { dates: {}, fallback: { U: [0], S: [0], D: [0] } },
    metro: { dates: {}, fallback: { U: [], S: [], D: [] } },
  },
  patterns: [
    { route: 'A', dir: 0, headsign: 'S3', stops: ['S1', 'S2', 'S3'], shape: '', profiles: [[0, 300, 300]] },
    { route: 'B', dir: 0, headsign: 'S4', stops: ['S3', 'S4'], shape: '', profiles: [[0, 300]] },
  ],
  trips: [
    ['A1', 0, 0, 0, 8 * H],
    ['A2', 0, 0, 0, 8 * H + 1200],
    ['B1', 0, 1, 0, 8 * H + 660],
    ['B2', 0, 1, 0, 8 * H + 2000],
  ],
};

describe('RAPTOR', () => {
  const idx = new TimetableIndex(tt);
  const net = buildNetwork(idx, stops, [0]);

  it('encontra percurso com transbordo e respeita a folga de 60 s', () => {
    const its = plan(net, { lat: 41.15, lon: -8.6502, name: 'O' }, { lat: 41.15, lon: -8.6142, name: 'D' }, 8 * H - 300);
    expect(its.length).toBeGreaterThan(0);
    const best = its[0];
    const buses = best.legs.filter((l) => l.kind === 'bus');
    expect(buses.map((l) => l.kind === 'bus' && l.tripKey)).toEqual(['A1', 'B1']);
    expect(best.transfers).toBe(1);
    expect(best.end).toBeGreaterThanOrEqual(8 * H + 960);
  });

  it('se perder a ligação, apanha a viagem seguinte', () => {
    const its = plan(net, { lat: 41.15, lon: -8.6502, name: 'O' }, { lat: 41.15, lon: -8.6142, name: 'D' }, 8 * H + 60);
    const buses = its[0].legs.filter((l) => l.kind === 'bus');
    expect(buses.map((l) => l.kind === 'bus' && l.tripKey)).toEqual(['A2', 'B2']);
  });
});

const dataDir = 'public/data';
describe.skipIf(!existsSync(`${dataDir}/timetable.json`))('RAPTOR com dados reais', () => {
  it('Trindade → Hospital S. João', () => {
    const t = new TimetableIndex(JSON.parse(readFileSync(`${dataDir}/timetable.json`, 'utf8')));
    const s = JSON.parse(readFileSync(`${dataDir}/stops.json`, 'utf8')).stops as StopRec[];
    const net = buildNetwork(t, s, servicesForDate(t.tt, '20261203').services);
    const its = plan(net, { lat: 41.1522, lon: -8.6094, name: 'Trindade' }, { lat: 41.1817, lon: -8.6006, name: 'HSJ' }, 9 * H);
    expect(its.length).toBeGreaterThan(0);
    expect(its[0].end - its[0].start).toBeLessThan(50 * 60);
  });
});
