import type { DayType } from '../data/types';

// Os trip_id da STCP têm a forma "107_0_1|345|D2|T2|N4":
//   <linha>_<variante>_<sentido> | <versão do horário> | D<tipo de dia> | T<turno> | N<nº viagem>
// A versão muda quando a STCP publica um novo horário, mas o GTFS aberto nem sempre acompanha.
// Removendo a versão obtemos uma chave estável que liga tempo real <-> GTFS.

export function tripKey(tripId: string): string {
  const p = tripId.split('|');
  if (p.length < 3) return tripId;
  return [p[0], ...p.slice(2)].join('|');
}

const D_CODES: Record<string, DayType> = { D1: 'U', D2: 'S', D3: 'D' };

/** Tipo de dia codificado no trip_id (D1 útil, D2 sábado, D3 domingo/feriado). */
export function tripDayType(tripId: string): DayType | null {
  const p = tripId.split('|');
  const d = p.find((x) => /^D\d$/.test(x));
  return d ? (D_CODES[d] ?? null) : null;
}
