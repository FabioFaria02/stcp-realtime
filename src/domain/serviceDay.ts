import type { Agency, AgencyCalendar, DayType, TimetableFile } from '../data/types';

// ---------- Datas no fuso de Lisboa ----------

const TZ = 'Europe/Lisbon';
const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export interface LisbonClock {
  ymd: string; // yyyymmdd
  y: number;
  m: number; // 1-12
  d: number;
  /** segundos desde a meia-noite (hora local de Lisboa) */
  sec: number;
}

export function lisbonClock(date: Date = new Date()): LisbonClock {
  const p: Record<string, string> = {};
  for (const x of partsFmt.formatToParts(date)) p[x.type] = x.value;
  const y = +p.year;
  const m = +p.month;
  const d = +p.day;
  return { ymd: `${p.year}${p.month}${p.day}`, y, m, d, sec: +p.hour * 3600 + +p.minute * 60 + +p.second };
}

export function ymdToDate(ymd: string): Date {
  return new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8), 12));
}

export function dateToYmd(d: Date): string {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function addDays(ymd: string, n: number): string {
  const d = ymdToDate(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return dateToYmd(d);
}

/** Converte "segundos do dia de serviço" (podem passar 24h) para um Date real. */
export function serviceSecondsToDate(serviceYmd: string, sec: number): Date {
  // Calcula a meia-noite de Lisboa do dia de serviço usando o offset actual de Lisboa nesse dia.
  const noon = ymdToDate(serviceYmd); // 12:00 UTC
  const c = lisbonClock(noon);
  const offsetSec = c.sec - 12 * 3600; // Lisboa = UTC+offset
  const midnightUtc = noon.getTime() - 12 * 3600 * 1000 - offsetSec * 1000;
  return new Date(midnightUtc + sec * 1000);
}

// ---------- Feriados ----------

function easter(y: number): Date {
  // Algoritmo anónimo gregoriano
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day, 12));
}

const holidayCache = new Map<number, Set<string>>();

/** Feriados nacionais + feriado municipal do Porto (S. João). */
export function holidays(y: number): Set<string> {
  let s = holidayCache.get(y);
  if (s) return s;
  const fixed = ['0101', '0425', '0501', '0610', '0624', '0815', '1005', '1101', '1201', '1208', '1225'];
  s = new Set(fixed.map((md) => `${y}${md}`));
  const e = easter(y);
  for (const off of [-2, 0, 60]) {
    const d = new Date(e);
    d.setUTCDate(d.getUTCDate() + off);
    s.add(dateToYmd(d));
  }
  holidayCache.set(y, s);
  return s;
}

export function isHoliday(ymd: string): boolean {
  return holidays(+ymd.slice(0, 4)).has(ymd);
}

export function dayTypeOf(ymd: string): DayType {
  if (isHoliday(ymd)) return 'D';
  const wd = ymdToDate(ymd).getUTCDay();
  if (wd === 0) return 'D';
  if (wd === 6) return 'S';
  return 'U';
}

// ---------- Serviços activos ----------

export interface ActiveServices {
  services: number[];
  /** true quando a data está fora do período do GTFS da STCP e usamos um horário equivalente */
  estimated: boolean;
  /** idem para o Metro */
  metroEstimated: boolean;
  dayType: DayType;
}

type Calendars = Pick<TimetableFile, 'calendars' | 'services'>;

function forAgency(tt: Calendars, agency: Agency, ymd: string, override?: DayType | null) {
  const legacy = tt as unknown as Partial<AgencyCalendar>;
  const cal = tt.calendars?.[agency] ?? (agency === 'stcp' && legacy.dates && legacy.fallback ? (legacy as AgencyCalendar) : undefined);
  if (!cal) return { services: [] as number[], estimated: false, dayType: override ?? dayTypeOf(ymd) };
  const exact = cal.dates[ymd];
  if (exact?.length && (!override || tt.services[exact[0]].type === override)) {
    return { services: exact, estimated: false, dayType: tt.services[exact[0]].type };
  }
  const dt = override ?? dayTypeOf(ymd);
  return { services: cal.fallback[dt] ?? [], estimated: true, dayType: dt };
}

/**
 * Serviços activos numa data, para todas as operadoras. Se a data não estiver no GTFS (feed expirado
 * ou ainda não publicado), usa o horário mais recente do mesmo tipo de dia. `dayTypeOverride` é o
 * tipo de dia observado em tempo real na STCP (ex.: horário de sábado num feriado) e só se aplica à STCP.
 */
export function servicesForDate(tt: Calendars, ymd: string, dayTypeOverride?: DayType | null): ActiveServices {
  const stcp = forAgency(tt, 'stcp', ymd, dayTypeOverride);
  const metro = forAgency(tt, 'metro', ymd);
  return {
    services: [...stcp.services, ...metro.services],
    estimated: stcp.estimated,
    metroEstimated: metro.estimated,
    dayType: stcp.dayType,
  };
}

export const DAY_TYPE_LABEL: Record<DayType, string> = {
  U: 'Dia útil',
  S: 'Sábado',
  D: 'Domingo/Feriado',
};
