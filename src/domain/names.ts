// Normalização dos nomes de paragens/linhas da STCP.
// O GTFS tem nomes em MAIÚSCULAS com grafias inconsistentes
// ("AV.ALIADOS" vs "AV. ALIADOS", "AFONSO  HENRIQUES", "ARCA D ÁGUA").

const LOWER_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'na', 'no', 'nas', 'nos', 'ao', 'à', 'às']);

const ACRONYMS = new Set([
  'STCP', 'ISEP', 'IPO', 'ISMAI', 'FEUP', 'FCUP', 'FLUP', 'FMUP', 'ISCAP', 'ETAR', 'CTT', 'GNR', 'PSP',
  'EB', 'EB1', 'EB2', 'EB23', 'ES', 'ESE', 'UP', 'ZI', 'IKEA', 'II', 'III', 'IV', 'VI', 'VII', 'VIII',
  'IX', 'XI', 'XII', 'CP', 'CM', 'CMP', 'BV', 'TV', 'RTP', 'APDL', 'ACP', 'IPP', 'CUF', 'ISPA', 'ISAG',
  'SMAS', 'INEM', 'EDP', 'BP', 'GALP', 'IC', 'IP', 'EN', 'A28', 'A4', 'A3', 'VCI', 'ZC', 'MCD', 'ESMAE',
  'ESAD', 'IPAM', 'ISCET', 'ISLA', 'LIDL', 'CEP', 'FC', 'FCP', 'SC', 'AEP', 'EXPONOR', 'IMT', 'ACE',
]);

// Abreviaturas com ponto interno que devem ser reescritas de forma canónica.
const SPECIAL: Array<[RegExp, string]> = [
  [/\bS\.\s?RA\b\.?/g, 'SRA.'],
  [/\bS\.\s?TA\b\.?/g, 'STA.'],
  [/\bS\.\s?TO\b\.?/g, 'STO.'],
  [/\bN\.\s?S(RA|ª)\b\.?/g, 'N. SRA.'],
];

function capitalizeWord(w: string): string {
  if (!w) return w;
  const upper = w.toUpperCase();
  const bare = upper.replace(/[^A-Z0-9ÁÀÂÃÉÊÍÓÔÕÚÇ]/g, '');
  if (ACRONYMS.has(bare)) return upper;
  // Ordinais (1º, 2ª) e números
  if (/^\d/.test(w)) return w.toLowerCase().replace(/º|ª/g, (m) => m);
  const lower = w.toLowerCase();
  // Palavras com hífen ou apóstrofo: capitalizar cada parte
  return lower.replace(/(^|[-'’(/])(\p{L})/gu, (_m, p: string, c: string) => p + c.toUpperCase());
}

/** Limpa e converte um nome GTFS em maiúsculas para uma forma legível ("Av. Aliados"). */
export function normalizeStopName(raw: string): string {
  let s = raw.normalize('NFC').trim().toUpperCase();
  for (const [re, rep] of SPECIAL) s = s.replace(re, rep);
  // Espaço depois de ponto quando segue uma letra: "AV.ALIADOS" -> "AV. ALIADOS"
  s = s.replace(/\.(?=\p{L})/gu, '. ');
  // "D ÁGUA" -> "D'ÁGUA"
  s = s.replace(/\bD\s+(?=[AEIOUÁÉÍÓÚÂÊÔ])/g, "D'");
  // Hífens como separadores: "BOAVISTA-B. SUCESSO" -> "BOAVISTA - B. SUCESSO"
  s = s.replace(/\s*-\s*/g, ' - ');
  // Parênteses: "MAIA(CAMARA)" -> "MAIA (CAMARA)"
  s = s.replace(/\s*\(\s*/g, ' (').replace(/\s*\)/g, ')');
  s = s.replace(/\)(?=\p{L})/gu, ') ');
  // Barras: "LIDADOR/M.MONIZ" -> "LIDADOR / M. MONIZ"
  s = s.replace(/\s*\/\s*/g, ' / ');
  // Abreviaturas sem ponto
  s = s.replace(/\b(DR|DRA|ENG|PROF|AV|STA|STO|SRA)\s/g, '$1. ');
  // Asteriscos/marcas no fim ("AV. ALIADOS*")
  s = s.replace(/[*]+/g, '');
  // Vírgulas
  s = s.replace(/\s*,\s*/g, ', ');
  // Espaços múltiplos
  s = s.replace(/\s+/g, ' ').trim();

  const words = s.split(' ');
  return words
    .map((w, i) => {
      const lw = w.toLowerCase();
      if (i > 0 && LOWER_WORDS.has(lw) && words[i - 1] !== '-') return lw;
      if (lw.startsWith("d'") && i > 0) return "d'" + capitalizeWord(w.slice(2));
      return capitalizeWord(w);
    })
    .join(' ');
}

/** Chave de comparação: sem acentos, sem pontuação, minúsculas. */
export function foldKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Unifica variantes do mesmo nome ("Maia (Camara)" / "Maia (Câmara)", "Areosa - Mercado" / "Areosa (Mercado)").
 * Escolhe a variante com mais acentos, depois a mais frequente. Devolve um mapa variante -> canónico.
 */
export function canonicalizeNames(names: string[]): Map<string, string> {
  const freq = new Map<string, number>();
  for (const n of names) freq.set(n, (freq.get(n) ?? 0) + 1);
  const groups = new Map<string, string[]>();
  for (const n of freq.keys()) {
    const k = foldKey(n).replace(/\s+/g, '');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(n);
  }
  const accents = (s: string) => (s.normalize('NFD').match(/\p{M}/gu) ?? []).length;
  const out = new Map<string, string>();
  for (const variants of groups.values()) {
    const best = [...variants].sort(
      (a, b) => accents(b) - accents(a) || (freq.get(b)! - freq.get(a)!) || (b.includes('(') ? 1 : 0) - (a.includes('(') ? 1 : 0),
    )[0];
    for (const v of variants) out.set(v, best);
  }
  return out;
}
