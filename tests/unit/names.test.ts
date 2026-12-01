import { describe, expect, it } from 'vitest';
import { canonicalizeNames, foldKey, normalizeStopName } from '../../src/domain/names';

describe('normalizeStopName', () => {
  it.each([
    ['AV.ALIADOS', 'Av. Aliados'],
    ['AV. ALIADOS', 'Av. Aliados'],
    ['AFONSO  HENRIQUES', 'Afonso Henriques'],
    ["ARCA D ÁGUA", "Arca d'Água"],
    ["ARCA D'ÁGUA", "Arca d'Água"],
    ['BOAVISTA-B.SUCESSO', 'Boavista - B. Sucesso'],
    ['S.RA DO PORTO', 'Sra. do Porto'],
    ['HOSP. S. JOÃO', 'Hosp. S. João'],
    ['MAIA(CAMARA)', 'Maia (Camara)'],
    ['LIDADOR/M.MONIZ', 'Lidador / M. Moniz'],
    ['DR DOMINGOS BONTEMPO', 'Dr. Domingos Bontempo'],
    ['1º DE DEZEMBRO', '1º de Dezembro'],
    ['ESCOLA ISEP', 'Escola ISEP'],
    ['AV. ALIADOS*', 'Av. Aliados'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeStopName(raw)).toBe(expected);
  });
});

describe('canonicalizeNames', () => {
  it('unifica variantes com e sem acentos/pontuação', () => {
    const m = canonicalizeNames(['Maia (Camara)', 'Maia (Câmara)', 'Areosa - Mercado', 'Areosa (Mercado)', 'Areosa (Mercado)']);
    expect(m.get('Maia (Camara)')).toBe('Maia (Câmara)');
    expect(m.get('Areosa - Mercado')).toBe('Areosa (Mercado)');
  });
});

describe('foldKey', () => {
  it('remove acentos e pontuação', () => {
    expect(foldKey('Bolhão (Firmeza)')).toBe('bolhao firmeza');
  });
});
