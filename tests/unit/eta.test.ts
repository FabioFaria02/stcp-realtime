import { describe, expect, it } from 'vitest';
import { estimateProgress, projectTimes } from '../../src/domain/eta';
import { mergeDepartures } from '../../src/domain/departures';

const stops = [
  { lat: 41.15, lon: -8.61 },
  { lat: 41.15, lon: -8.6 },
  { lat: 41.15, lon: -8.59 },
  { lat: 41.15, lon: -8.58 },
];
const times = [0, 120, 240, 360];

describe('estimateProgress', () => {
  it('localiza o autocarro entre paragens e calcula o atraso', () => {
    const p = estimateProgress(stops, times, { lat: 41.1501, lon: -8.595 }, 300);
    expect(p.pos).toBeCloseTo(1.5, 1);
    expect(p.delay).toBeCloseTo(120, -1); // devia estar ali aos 180 s
  });
  it('projecta horas futuras', () => {
    expect(projectTimes(times, 120, 2)).toEqual([0, 120, 360, 480]);
    expect(projectTimes(times, -300, 0)).toEqual([-60, 60, 180, 300]);
    expect(projectTimes(times, -300, 0, false)).toEqual([-300, -180, -60, 60]);
  });
});

describe('mergeDepartures', () => {
  const route = { id: '200', agency: 'stcp' as const, short: '200', long: '', color: '#000', text: '#fff', sort: 1, night: false, dirs: [] };
  const byShort = new Map([['200', route]]);
  const byId = byShort;
  const now = Date.parse('2026-12-01T14:00:00Z');
  const pattern = { route: '200', dir: 0, headsign: 'Cast. Queijo', stops: [], shape: '', profiles: [] };
  const sched = (key: string, iso: string) => ({ row: [key, 0, 0, 0, 0] as [string, number, number, number, number], pattern, idx: 0, sec: 0, last: false, date: new Date(iso), serviceYmd: '20261201' });

  it('dá prioridade ao tempo real e só usa o horário para lá do horizonte', () => {
    const out = mergeDepartures({
      realtime: [{ route: '200', headsign: 'Cast. Queijo', tripId: '200_0_1|345|D2|T1|N1', eta: '2026-12-01T14:05:00Z', minutes: 5, delay: 2, status: 'ON_TIME' }],
      scheduled: [
        sched('200_0_1|D2|T1|N1', '2026-12-01T14:03:00Z'),
        sched('200_0_1|D2|T1|N2', '2026-12-01T14:20:00Z'), // dentro do horizonte → omitido
        sched('200_0_1|D2|T1|N3', '2026-12-01T15:30:00Z'),
      ],
      byShort,
      byId,
      now,
    });
    expect(out.map((d) => [d.live, d.tripKey])).toEqual([
      [true, '200_0_1|D2|T1|N1'],
      [false, '200_0_1|D2|T1|N3'],
    ]);
    expect(out[0].delayMin).toBe(2);
  });

  it('sem tempo real mostra o horário programado', () => {
    const out = mergeDepartures({ realtime: null, scheduled: [sched('a', '2026-12-01T14:20:00Z')], byShort, byId, now });
    expect(out).toHaveLength(1);
    expect(out[0].live).toBe(false);
  });
});
