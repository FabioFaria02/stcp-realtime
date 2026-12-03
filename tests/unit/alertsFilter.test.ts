import { describe, expect, it } from 'vitest';
import { alertCategory, alertDate, enrichAlerts, visibleAlerts } from '../../src/domain/alerts';

describe('categorias de avisos', () => {
  it.each([
    ['ALTERAÇÃO DE PERCURSO - OBRAS - R. ALEGRIA - PORTO', 'percurso'],
    ['RETORNO PERCURSO NORMAL - R. SÁ DA BANDEIRA - PORTO', 'normal'],
    ['NORMALIZAÇÃO DE PARAGEM - OBRAS - R. CONSTITUIÇÃO', 'normal'],
    ['SERVIÇO SUPRIMIDO - OBRAS - R. DA RESTAURAÇÃO', 'suprimido'],
    ['DESATIVAÇÃO PROVISÓRIA DE PARAGEM - MARQUÊS', 'suprimido'],
    ['ALTERAÇÃO DE PARAGEM - TERMINAL DA CASA DA MÚSICA', 'paragem'],
    ['AJUSTE DE HORÁRIOS AOS DIAS ÚTEIS - LINHAS 200 E 203', 'horario'],
    ['NOVA LINHA 900', 'novidade'],
  ])('%s → %s', (t, c) => expect(alertCategory(t)).toBe(c));
});

describe('datas de avisos', () => {
  it('lê formatos comuns', () => {
    expect(alertDate('A PARTIR 1 DEZEMBRO 2026')?.toISOString().slice(0, 10)).toBe('2026-12-01');
    expect(alertDate('DIA 8 DEZEMBRO 2026')?.toISOString().slice(0, 10)).toBe('2026-12-08');
    expect(alertDate('1 A 5 DEZEMBRO 2026')?.toISOString().slice(0, 10)).toBe('2026-12-01');
    expect(alertDate('sem data')).toBeNull();
  });
});

describe('filtro de avisos', () => {
  const base = { summary: '', url: '', lines: ['200'] };
  const list = enrichAlerts([
    { ...base, id: 'a', title: 'ALTERAÇÃO DE PERCURSO - X', date: 'A PARTIR 1 DEZEMBRO 2026' },
    { ...base, id: 'b', title: 'RETORNO PERCURSO NORMAL - Y', date: 'A PARTIR 1 DEZEMBRO 2026' },
    { ...base, id: 'c', title: 'ALTERAÇÃO DE PARAGEM - Z', date: 'A PARTIR 1 JANEIRO 2026' },
  ]);
  const now = Date.UTC(2026, 11, 3);
  it('esconde regresso ao normal, antigos e ocultados', () => {
    const prefs = { hidden: [], hideResolved: true, maxAgeDays: 90, hiddenCategories: [] };
    expect(visibleAlerts(list, prefs, now).map((a) => a.id)).toEqual(['a']);
    expect(visibleAlerts(list, { ...prefs, hideResolved: false, maxAgeDays: 0 }, now).map((a) => a.id)).toEqual(['a', 'b', 'c']);
    expect(visibleAlerts(list, { ...prefs, hidden: ['a'], maxAgeDays: 0 }, now).map((a) => a.id)).toEqual(['c']);
  });
});
