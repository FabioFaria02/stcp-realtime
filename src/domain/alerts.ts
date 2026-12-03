import type { ServiceAlert } from '../../proxy/handler';
import { foldKey } from './names';

export type AlertCategory = 'percurso' | 'paragem' | 'suprimido' | 'horario' | 'novidade' | 'normal' | 'outro';

export const ALERT_CATEGORY_LABEL: Record<AlertCategory, string> = {
  percurso: 'Desvios de percurso',
  paragem: 'Paragens',
  suprimido: 'Serviço suprimido',
  horario: 'Horários',
  novidade: 'Novidades',
  normal: 'Regresso ao normal',
  outro: 'Outros',
};

/** Classifica um aviso a partir do título publicado pela STCP. */
export function alertCategory(title: string): AlertCategory {
  const t = foldKey(title);
  if (/\b(retorno|regresso|normalizacao|reposicao|conclusao|fim de obras|reativacao|percurso normal)\b/.test(t)) return 'normal';
  if (/\b(suprimid|suspens|desativa|interrompid)/.test(t)) return 'suprimido';
  if (/\b(nova linha|nova paragem|novo percurso|reforco)\b/.test(t)) return 'novidade';
  if (/\bhorario/.test(t)) return 'horario';
  if (/\bpercurso\b/.test(t)) return 'percurso';
  if (/\b(paragem|paragens|termino|terminos|relocalizacao)\b/.test(t)) return 'paragem';
  return 'outro';
}

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Data de início do aviso ("A PARTIR 1 DEZEMBRO 2026", "DIA 8 DEZEMBRO 2026", "1 A 5 DEZEMBRO 2026"). */
export function alertDate(date: string): Date | null {
  const t = foldKey(date);
  const m = t.match(/(\d{1,2})\s+(?:a\s+\d{1,2}\s+)?(?:de\s+)?([a-z]+)(?:\s+de)?\s+(\d{4})/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]);
  if (month < 0) return null;
  return new Date(Date.UTC(+m[3], month, +m[1], 12));
}

export interface AlertPrefs {
  hidden: string[];
  hideResolved: boolean;
  /** esconder avisos com início há mais de N dias (0 = nunca) */
  maxAgeDays: number;
  hiddenCategories: AlertCategory[];
}

export type AlertWithMeta = ServiceAlert & { category: AlertCategory; start: Date | null };

export function enrichAlerts(alerts: ServiceAlert[]): AlertWithMeta[] {
  return alerts.map((a) => ({ ...a, category: alertCategory(a.title), start: alertDate(a.date) }));
}

/** Avisos a mostrar segundo as preferências do utilizador. */
export function visibleAlerts(alerts: AlertWithMeta[], prefs: AlertPrefs, now = Date.now()): AlertWithMeta[] {
  const hidden = new Set(prefs.hidden);
  const cats = new Set(prefs.hiddenCategories);
  return alerts.filter((a) => {
    if (hidden.has(a.id)) return false;
    if (prefs.hideResolved && a.category === 'normal') return false;
    if (cats.has(a.category)) return false;
    if (prefs.maxAgeDays > 0 && a.start && now - a.start.getTime() > prefs.maxAgeDays * 86400_000) return false;
    return true;
  });
}
