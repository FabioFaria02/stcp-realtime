import { describe, expect, it } from 'vitest';
import { addDays, dayTypeOf, isHoliday, lisbonClock, serviceSecondsToDate, servicesForDate } from '../../src/domain/serviceDay';
import { tripDayType, tripKey } from '../../src/domain/tripKey';

const tt = {
  services: [
    { id: 'UTIL', type: 'U' as const, agency: 'stcp' as const },
    { id: 'SAB', type: 'S' as const, agency: 'stcp' as const },
    { id: 'DOM', type: 'D' as const, agency: 'stcp' as const },
    { id: 'MU', type: 'U' as const, agency: 'metro' as const },
    { id: 'MS', type: 'S' as const, agency: 'metro' as const },
    { id: 'MD', type: 'D' as const, agency: 'metro' as const },
  ],
  calendars: {
    stcp: { dates: { '20261123': [0], '20261121': [1] }, fallback: { U: [0], S: [1], D: [2] } },
    metro: { dates: { '20261123': [3] }, fallback: { U: [3], S: [4], D: [5] } },
  },
};

describe('feriados e tipo de dia', () => {
  it('reconhece feriados fixos, móveis e o S. João', () => {
    expect(isHoliday('20261201')).toBe(true);
    expect(isHoliday('20260624')).toBe(true);
    expect(isHoliday('20260403')).toBe(true); // Sexta-feira Santa 2026
    expect(isHoliday('20260604')).toBe(true); // Corpo de Deus 2026
    expect(isHoliday('20261202')).toBe(false);
  });
  it('classifica dias', () => {
    expect(dayTypeOf('20261130')).toBe('U');
    expect(dayTypeOf('20261205')).toBe('S');
    expect(dayTypeOf('20261206')).toBe('D');
    expect(dayTypeOf('20261208')).toBe('D'); // feriado numa terça
  });
});

describe('servicesForDate', () => {
  it('usa o serviço exacto quando a data está no feed', () => {
    expect(servicesForDate(tt, '20261123')).toEqual({ services: [0, 3], estimated: false, metroEstimated: false, dayType: 'U' });
  });
  it('feed expirado → horário equivalente pelo tipo de dia', () => {
    expect(servicesForDate(tt, '20261202')).toMatchObject({ services: [0, 3], estimated: true, metroEstimated: true });
    expect(servicesForDate(tt, '20261206')).toMatchObject({ services: [2, 5], estimated: true });
  });
  it('tipo de dia observado em tempo real sobrepõe-se (horário de sábado num feriado)', () => {
    // só a STCP segue o tipo observado; o Metro mantém o seu calendário (feriado → domingo)
    expect(servicesForDate(tt, '20261201', 'S')).toMatchObject({ services: [1, 5], dayType: 'S' });
  });
});

describe('datas de Lisboa', () => {
  it('addDays atravessa meses', () => {
    expect(addDays('20261130', 1)).toBe('20261201');
    expect(addDays('20260101', -1)).toBe('20251231');
  });
  it('converte segundos de serviço (incluindo > 24h) para hora real', () => {
    const d = serviceSecondsToDate('20261201', 25 * 3600 + 30 * 60); // 01:30 do dia seguinte
    const c = lisbonClock(d);
    expect(c.ymd).toBe('20261202');
    expect(c.sec).toBe(1 * 3600 + 30 * 60);
    // Horário de verão (UTC+1)
    const s = lisbonClock(serviceSecondsToDate('20260715', 8 * 3600));
    expect(s.sec).toBe(8 * 3600);
  });
});

describe('tripKey', () => {
  it('remove a versão do horário', () => {
    expect(tripKey('107_0_1|345|D2|T2|N4')).toBe('107_0_1|D2|T2|N4');
    expect(tripKey('107_0_1|319|D2|T2|N4')).toBe(tripKey('107_0_1|345|D2|T2|N4'));
    expect(tripDayType('200_0_1|345|D2|T4|N10')).toBe('S');
    expect(tripDayType('200_0_1|345|D1|T4|N10')).toBe('U');
  });
});

describe('compatibilidade com dados antigos em cache', () => {
  it('aceita o formato antigo (dates/fallback no topo) sem rebentar', () => {
    const legacy = {
      services: [{ id: 'U', type: 'U' as const, agency: 'stcp' as const }],
      dates: {},
      fallback: { U: [0], S: [0], D: [0] },
    } as unknown as Parameters<typeof servicesForDate>[0];
    expect(servicesForDate(legacy, '20261202')).toMatchObject({ services: [0], estimated: true });
  });
});
