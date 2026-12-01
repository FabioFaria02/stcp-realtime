/** URL base do proxy de tempo real (Cloudflare Worker / Node). */
export const PROXY_URL = (import.meta.env.VITE_PROXY_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8787';

/** URL base dos dados estáticos gerados no build. */
export const DATA_URL = `${import.meta.env.BASE_URL}data`;

/** Sufixo de versão para os ficheiros de dados (muda a cada build). */
export const DATA_VERSION = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';

export const PELIAS_URL = 'https://pelias.portodigital.pt/v1';

export const MAP_STYLE = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

export const PORTO_CENTER = { lat: 41.1579, lon: -8.6291 };
