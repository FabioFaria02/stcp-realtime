import { describe, expect, it } from 'vitest';
import { TimetableIndex } from '../../src/data/timetable';
import type { StopRec, TimetableFile } from '../../src/data/types';
import { simulateVehicles } from '../../src/domain/simulate';

const stop = (id: string, lon: number): StopRec => ({ id, agency: 'metro', name: id, lat: 41.15, lon, zone: '', routes: [], towards: [] });
const stops = new Map([stop('A', -8.6), stop('B', -8.59), stop('C', -8.58)].map((s) => [s.id, s]));
const tt: TimetableFile = {
  meta: { generatedAt: '', feedStart: '', feedEnd: '', version: '', source: '', feeds: [] },
  services: [{ id: 'm', type: 'U', agency: 'metro' }],
  calendars: { stcp: { dates: {}, fallback: { U: [], S: [], D: [] } }, metro: { dates: {}, fallback: { U: [0], S: [0], D: [0] } } },
  patterns: [{ route: 'MA', dir: 0, headsign: 'C', stops: ['A', 'B', 'C'], shape: '', profiles: [[0, 120, 120]] }],
  trips: [['M:1', 0, 0, 0, 3600]],
};

describe('simulateVehicles', () => {
  const idx = new TimetableIndex(tt);
  it('posiciona o metro entre estações segundo o horário', () => {
    const v = simulateVehicles(idx, stops, new Set(['MA']), [{ services: [0], sec: 3600 + 180 }]);
    expect(v).toHaveLength(1);
    expect(v[0].simulated).toBe(true);
    expect(v[0].lon).toBeGreaterThan(-8.59);
    expect(v[0].lon).toBeLessThan(-8.58);
  });
  it('não mostra viagens fora de horas', () => {
    expect(simulateVehicles(idx, stops, new Set(['MA']), [{ services: [0], sec: 3000 }])).toHaveLength(0);
    expect(simulateVehicles(idx, stops, new Set(['MA']), [{ services: [0], sec: 4000 }])).toHaveLength(0);
  });
});
