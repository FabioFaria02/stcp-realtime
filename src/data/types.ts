// Formatos dos ficheiros estáticos gerados por scripts/build-data.ts (public/data/*.json)
// e consumidos pela app e pelo planeador.

export type DayType = 'U' | 'S' | 'D'; // Útil, Sábado, Domingo/Feriado
export type Agency = 'stcp' | 'metro';

export interface StopRec {
  id: string;
  agency: Agency;
  name: string;
  lat: number;
  lon: number;
  zone: string;
  /** IDs das linhas (route_id) que servem a paragem */
  routes: string[];
  /** Destinos mais frequentes das viagens que passam aqui (para distinguir sentidos) */
  towards: string[];
}

export interface RouteDir {
  dir: number;
  headsign: string;
  /** Sequência de paragens do padrão principal deste sentido */
  stops: string[];
  shape: string;
}

export interface RouteRec {
  id: string;
  agency: Agency;
  short: string;
  long: string;
  color: string;
  text: string;
  sort: number;
  night: boolean;
  dirs: RouteDir[];
}

export interface FeedInfo {
  agency: Agency;
  start: string; // yyyymmdd
  end: string;
  version: string;
  source: string;
}

export interface FeedMeta {
  generatedAt: string;
  /** validade do feed STCP (compatibilidade) */
  feedStart: string;
  feedEnd: string;
  version: string;
  source: string;
  feeds: FeedInfo[];
}

export interface AgencyCalendar {
  /** yyyymmdd -> índices dos serviços activos nessa data */
  dates: Record<string, number[]>;
  /** serviços a usar para datas fora da validade do feed, por tipo de dia */
  fallback: Record<DayType, number[]>;
}

export interface StopsFile {
  meta: FeedMeta;
  stops: StopRec[];
}

export interface RoutesFile {
  meta: FeedMeta;
  routes: RouteRec[];
}

/** shapeId -> polyline codificada (precisão 5) */
export type ShapesFile = Record<string, string>;

export interface Pattern {
  route: string;
  dir: number;
  headsign: string;
  stops: string[];
  shape: string;
  /** perfis de tempos: cada um é uma lista de deltas (s) entre paragens consecutivas */
  profiles: number[][];
}

/** [tripKey, serviceIdx, patternIdx, profileIdx, startSeconds] */
export type TripRow = [string, number, number, number, number];

export interface TimetableFile {
  meta: FeedMeta;
  services: { id: string; type: DayType; agency: Agency }[];
  calendars: Record<Agency, AgencyCalendar>;
  patterns: Pattern[];
  trips: TripRow[];
}
