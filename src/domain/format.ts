const timeFmt = new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' });

export function clock(d: Date): string {
  return timeFmt.format(d);
}

export function secToClock(sec: number): string {
  const s = ((sec % 86400) + 86400) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
}

/** Minutos inteiros até `d` (arredondado para baixo, mínimo 0). */
export function minutesUntil(d: Date, now = Date.now()): number {
  return Math.max(0, Math.floor((d.getTime() - now) / 60000));
}

export function relativeLabel(d: Date, now = Date.now()): { value: string; unit: string } {
  const diff = (d.getTime() - now) / 60000;
  if (diff < 0.75) return { value: 'Agora', unit: '' };
  const m = Math.floor(diff);
  if (m < 60) return { value: String(Math.max(1, m)), unit: 'min' };
  return { value: clock(d), unit: '' };
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(s)) return '';
  if (s < 20) return 'agora';
  if (s < 60) return `há ${s} s`;
  return `há ${Math.round(s / 60)} min`;
}
