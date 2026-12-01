/**
 * Descarrega os GTFS mais recentes da STCP e do Metro do Porto (Dados Abertos do Porto), limpa-os e
 * gera os ficheiros estáticos usados pela app em public/data/.
 *
 *   npm run build:data
 *   GTFS_ZIP_STCP=stcp.zip GTFS_ZIP_METRO=metro.zip npm run build:data   # ficheiros locais
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';
import polyline from '@mapbox/polyline';
import { toRecords, parseCsv, parseGtfsTime } from './lib/csv';
import { normalizeStopName, canonicalizeNames } from '../src/domain/names';
import { tripKey } from '../src/domain/tripKey';
import { lisbonClock, addDays, dayTypeOf } from '../src/domain/serviceDay';
import type {
  Agency,
  AgencyCalendar,
  DayType,
  FeedInfo,
  FeedMeta,
  Pattern,
  RouteRec,
  RoutesFile,
  ShapesFile,
  StopRec,
  StopsFile,
  TimetableFile,
  TripRow,
} from '../src/data/types';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data');
const CACHE = join(ROOT, '.cache');
const CKAN = 'https://opendata.porto.digital/api/3/action/package_show?id=';

interface FeedSpec {
  agency: Agency;
  label: string;
  pkg: string;
  /** prefixo para ids de paragens/linhas/viagens (evita colisões entre operadoras) */
  prefix: string;
  required: boolean;
  env: string;
}

const FEEDS: FeedSpec[] = [
  { agency: 'stcp', label: 'STCP', pkg: 'horarios-paragens-e-rotas-stcp', prefix: '', required: true, env: 'GTFS_ZIP_STCP' },
  { agency: 'metro', label: 'Metro do Porto', pkg: 'horarios-paragens-e-rotas-metro-porto', prefix: 'M', required: false, env: 'GTFS_ZIP_METRO' },
];

// ---------------------------------------------------------------- download

async function fetchWithTimeout(url: string, ms = 60_000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'user-agent': 'stcp-realtime-build' } });
    if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
    return r;
  } finally {
    clearTimeout(t);
  }
}

function loadZip(buf: Uint8Array): Record<string, string> | null {
  try {
    const files = unzipSync(buf, { filter: (f) => f.name.endsWith('.txt') && !f.name.includes('__MACOSX') });
    const out: Record<string, string> = {};
    for (const [name, data] of Object.entries(files)) out[name.split('/').pop()!] = strFromU8(data);
    return out['stops.txt'] && out['stop_times.txt'] && out['trips.txt'] ? out : null;
  } catch {
    return null;
  }
}

/** Data de publicação deduzida do nome do recurso ("GTFS STCP 16-11-2026", "horarios_gtfs_mdp_07_09_2026.zip"). */
function resourceDate(r: { name?: string; url: string; created?: string }): string {
  for (const s of [r.name ?? '', r.url]) {
    const m = s.match(/(\d{2})[-_.](\d{2})[-_.](\d{4})/);
    if (m) return `${m[3]}${m[2]}${m[1]}`;
  }
  return (r.created ?? '').slice(0, 10).replace(/-/g, '');
}

async function getFeed(spec: FeedSpec): Promise<{ files: Record<string, string>; source: string } | null> {
  const local = process.env[spec.env];
  if (local) {
    const files = loadZip(readFileSync(local));
    if (!files) throw new Error(`${spec.env} inválido`);
    return { files, source: local };
  }
  mkdirSync(CACHE, { recursive: true });
  const cacheZip = join(CACHE, `gtfs-${spec.agency}.zip`);
  try {
    const pkg = (await (await fetchWithTimeout(CKAN + spec.pkg, 30_000)).json()) as {
      result: { resources: { url: string; created?: string; name?: string; format?: string }[] };
    };
    const resources = pkg.result.resources
      .filter((r) => /\.zip$|\/___$/i.test(r.url) || /gtfs|zip/i.test(r.format ?? ''))
      .sort((a, b) => resourceDate(b).localeCompare(resourceDate(a)) || (b.created ?? '').localeCompare(a.created ?? ''));
    for (const r of resources.slice(0, 4)) {
      try {
        console.log(`↓ ${spec.label}: ${r.name ?? r.url}`);
        const buf = new Uint8Array(await (await fetchWithTimeout(r.url)).arrayBuffer());
        const files = loadZip(buf);
        if (files) {
          writeFileSync(cacheZip, buf);
          return { files, source: r.url };
        }
        console.warn('  zip inválido, a tentar o anterior…');
      } catch (e) {
        console.warn(`  falhou: ${(e as Error).message}`);
      }
    }
  } catch (e) {
    console.warn(`API CKAN indisponível (${spec.label}): ${(e as Error).message}`);
  }
  if (existsSync(cacheZip)) {
    console.warn(`A usar GTFS ${spec.label} em cache (${statSync(cacheZip).mtime.toISOString()})`);
    const files = loadZip(readFileSync(cacheZip));
    if (files) return { files, source: 'cache' };
  }
  if (spec.required) throw new Error(`Não foi possível obter o GTFS ${spec.label}`);
  console.warn(`⚠ ${spec.label} ignorado`);
  return null;
}

// ---------------------------------------------------------------- processamento de um feed

function normColor(c: string | undefined, def: string): string {
  const x = (c ?? '').replace('#', '').trim();
  return /^[0-9a-f]{6}$/i.test(x) ? `#${x.toUpperCase()}` : def;
}

interface FeedOut {
  info: FeedInfo;
  services: { id: string; type: DayType }[];
  calendar: { dates: Record<string, string[]>; fallback: Record<DayType, string[]> };
  patterns: Pattern[];
  patternTrips: number[];
  trips: [string, string, number, number, number][]; // [key, serviceId, localPattern, profile, start]
  stops: StopRec[];
  routes: RouteRec[];
  shapes: ShapesFile;
}

function processFeed(spec: FeedSpec, files: Record<string, string>, source: string): FeedOut {
  const P = spec.prefix;
  const isStcp = spec.agency === 'stcp';
  const cleanName = (s: string) => (isStcp ? normalizeStopName(s) : s.replace(/\s+/g, ' ').trim());
  const feedInfo = files['feed_info.txt'] ? toRecords(files['feed_info.txt'])[0] : undefined;

  // ---- calendário
  const serviceDates = new Map<string, Set<string>>();
  const addSvc = (ymd: string, sid: string) => {
    if (!serviceDates.has(ymd)) serviceDates.set(ymd, new Set());
    serviceDates.get(ymd)!.add(sid);
  };
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  if (files['calendar.txt']) {
    for (const c of toRecords(files['calendar.txt'])) {
      if (!c.start_date) continue;
      for (let d = c.start_date; d <= c.end_date; d = addDays(d, 1)) {
        const wd = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))).getUTCDay();
        if (c[days[wd]] === '1') addSvc(d, c.service_id);
      }
    }
  }
  if (files['calendar_dates.txt']) {
    for (const c of toRecords(files['calendar_dates.txt'])) {
      if (c.exception_type === '1') addSvc(c.date, c.service_id);
      else if (c.exception_type === '2') serviceDates.get(c.date)?.delete(c.service_id);
    }
  }
  const allDates = [...serviceDates.keys()].filter((d) => serviceDates.get(d)!.size).sort();

  // Tipo de cada serviço = tipo de dia (com feriados) mais frequente nas suas datas
  const typeVotes = new Map<string, Record<DayType, number>>();
  for (const d of allDates)
    for (const s of serviceDates.get(d)!) {
      const v = typeVotes.get(s) ?? { U: 0, S: 0, D: 0 };
      v[dayTypeOf(d)]++;
      typeVotes.set(s, v);
    }
  const serviceType = (s: string): DayType => {
    const v = typeVotes.get(s);
    if (!v) return 'U';
    return (Object.entries(v) as [DayType, number][]).sort((a, b) => b[1] - a[1])[0][0];
  };

  const today = lisbonClock().ymd;
  const keepFrom = addDays(today, -1);
  const fallback: Record<DayType, string[]> = { U: [], S: [], D: [] };
  for (const ymd of [...allDates].reverse()) {
    const ids = [...serviceDates.get(ymd)!];
    const t = dayTypeOf(ymd);
    if (fallback[t].length || !ids.every((s) => serviceType(s) === t)) continue;
    fallback[t] = ids;
  }
  const kept = new Set<string>(Object.values(fallback).flat());
  for (const ymd of allDates) if (ymd >= keepFrom) serviceDates.get(ymd)!.forEach((s) => kept.add(s));

  // ---- linhas e viagens
  const routesRaw = toRecords(files['routes.txt']);
  const trips = new Map<string, { route: string; service: string; headsign: string; dir: number; shape: string }>();
  for (const t of toRecords(files['trips.txt'])) {
    if (!kept.has(t.service_id)) continue;
    trips.set(t.trip_id, {
      route: P + t.route_id,
      service: t.service_id,
      headsign: cleanName(t.trip_headsign || ''),
      dir: +t.direction_id || 0,
      shape: t.shape_id ? `${P}${t.shape_id}` : '',
    });
  }

  const st = parseCsv(files['stop_times.txt']);
  const col = (n: string) => st.header.indexOf(n);
  const [cTrip, cStop, cSeq, cArr, cDep] = [col('trip_id'), col('stop_id'), col('stop_sequence'), col('arrival_time'), col('departure_time')];
  const tripStops = new Map<string, [number, string, number][]>();
  for (const r of st.rows) {
    const tid = r[cTrip];
    if (!trips.has(tid)) continue;
    let arr = tripStops.get(tid);
    if (!arr) tripStops.set(tid, (arr = []));
    arr.push([+r[cSeq], P + r[cStop].trim(), parseGtfsTime(r[cDep] || r[cArr])]);
  }

  const patterns: Pattern[] = [];
  const patternIdx = new Map<string, number>();
  const profileIdx: Map<string, number>[] = [];
  const patternTrips: number[] = [];
  const outTrips: FeedOut['trips'] = [];
  for (const [tid, stops] of tripStops) {
    const t = trips.get(tid)!;
    stops.sort((a, b) => a[0] - b[0]);
    const ids = stops.map((s) => s[1]);
    const shape = t.shape || `${t.route}~${t.dir}~${ids[0]}~${ids[ids.length - 1]}`;
    const pk = `${t.route}|${t.dir}|${t.headsign}|${shape}|${ids.join(',')}`;
    let pi = patternIdx.get(pk);
    if (pi === undefined) {
      pi = patterns.length;
      patternIdx.set(pk, pi);
      patterns.push({ route: t.route, dir: t.dir, headsign: t.headsign, stops: ids, shape, profiles: [] });
      profileIdx.push(new Map());
      patternTrips.push(0);
    }
    patternTrips[pi]++;
    const deltas = stops.map((s, i) => (i === 0 ? 0 : s[2] - stops[i - 1][2]));
    const dk = deltas.join(',');
    let fi = profileIdx[pi].get(dk);
    if (fi === undefined) {
      fi = patterns[pi].profiles.length;
      patterns[pi].profiles.push(deltas);
      profileIdx[pi].set(dk, fi);
    }
    const key = isStcp ? tripKey(tid) : `${P}:${tid}`;
    outTrips.push([key, t.service, pi, fi, stops[0][2]]);
  }

  // ---- paragens
  const usedStops = new Set<string>();
  const stopRoutes = new Map<string, Set<string>>();
  const stopTowards = new Map<string, Map<string, number>>();
  patterns.forEach((p, pi) =>
    p.stops.forEach((s, i) => {
      usedStops.add(s);
      if (!stopRoutes.has(s)) stopRoutes.set(s, new Set());
      stopRoutes.get(s)!.add(p.route);
      if (i < p.stops.length - 1) {
        if (!stopTowards.has(s)) stopTowards.set(s, new Map());
        const m = stopTowards.get(s)!;
        m.set(p.headsign, (m.get(p.headsign) ?? 0) + patternTrips[pi]);
      }
    }),
  );
  const routeSort = new Map(routesRaw.map((r) => [P + r.route_id, +r.route_sort_order || 999]));
  const stops: StopRec[] = [];
  for (const s of toRecords(files['stops.txt'])) {
    const id = P + s.stop_id.trim();
    if (!usedStops.has(id) || s.stop_id.trim() === '.' || !s.stop_name || s.stop_name.trim() === '.') continue;
    const towards = [...(stopTowards.get(id) ?? new Map()).entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    stops.push({
      id,
      agency: spec.agency,
      name: cleanName(s.stop_name),
      lat: +(+s.stop_lat).toFixed(6),
      lon: +(+s.stop_lon).toFixed(6),
      zone: s.zone_id ?? '',
      routes: [...(stopRoutes.get(id) ?? [])].sort((a, b) => (routeSort.get(a) ?? 999) - (routeSort.get(b) ?? 999)),
      towards: towards.slice(0, 3),
    });
  }

  if (isStcp) {
    const canon = canonicalizeNames([...stops.map((s) => s.name), ...patterns.map((p) => p.headsign)]);
    for (const s of stops) {
      s.name = canon.get(s.name) ?? s.name;
      s.towards = [...new Set(s.towards.map((t) => canon.get(t) ?? t))];
    }
    for (const p of patterns) p.headsign = canon.get(p.headsign) ?? p.headsign;
  }

  // ---- linhas (padrão principal por sentido)
  const routes: RouteRec[] = [];
  routesRaw.forEach((r, ri) => {
    const rid = P + r.route_id;
    const dirs = [0, 1]
      .map((d) => {
        let best = -1;
        patterns.forEach((p, i) => {
          if (p.route === rid && p.dir === d && (best < 0 || patternTrips[i] > patternTrips[best])) best = i;
        });
        if (best < 0) return null;
        const p = patterns[best];
        return { dir: d, headsign: p.headsign, stops: p.stops, shape: p.shape };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    if (!dirs.length) return;
    const short = r.route_short_name || r.route_id;
    const rawLong = (r.route_long_name || '').replace(/^\s*-\s*$/, '').trim();
    const long = rawLong
      ? cleanName(rawLong)
      : dirs.length > 1
        ? `${dirs[1].headsign} - ${dirs[0].headsign}`
        : dirs[0].headsign;
    routes.push({
      id: rid,
      agency: spec.agency,
      short,
      long,
      color: normColor(r.route_color, isStcp ? '#E73324' : '#1E3A8A'),
      text: normColor(r.route_text_color, '#FFFFFF'),
      sort: (isStcp ? 0 : 10_000) + (+r.route_sort_order || ri + 1),
      night: isStcp && /M$/.test(short),
      dirs,
    });
  });

  // ---- percursos
  const usedShapes = new Set(patterns.map((p) => p.shape));
  const shapePts = new Map<string, [number, number, number][]>();
  if (files['shapes.txt']) {
    const sh = parseCsv(files['shapes.txt']);
    const ci = (n: string) => sh.header.indexOf(n);
    const [cId, cLat, cLon, cSeqS] = [ci('shape_id'), ci('shape_pt_lat'), ci('shape_pt_lon'), ci('shape_pt_sequence')];
    for (const r of sh.rows) {
      const id = P + r[cId];
      if (!usedShapes.has(id)) continue;
      let a = shapePts.get(id);
      if (!a) shapePts.set(id, (a = []));
      a.push([+r[cSeqS], +r[cLat], +r[cLon]]);
    }
  }
  const stopById = new Map(stops.map((s) => [s.id, s]));
  const shapes: ShapesFile = {};
  for (const id of usedShapes) {
    let pts = shapePts.get(id)?.sort((a, b) => a[0] - b[0]).map((p) => [+p[1].toFixed(6), +p[2].toFixed(6)] as [number, number]);
    if (!pts || pts.length < 2) {
      const p = patterns.find((x) => x.shape === id)!;
      pts = p.stops.map((s) => stopById.get(s)).filter(Boolean).map((s) => [s!.lat, s!.lon] as [number, number]);
    }
    shapes[id] = polyline.encode(pts, 5);
  }

  const dates: Record<string, string[]> = {};
  for (const ymd of allDates) if (ymd >= keepFrom) dates[ymd] = [...serviceDates.get(ymd)!];

  return {
    info: {
      agency: spec.agency,
      start: feedInfo?.feed_start_date || allDates[0] || '',
      end: feedInfo?.feed_end_date || allDates[allDates.length - 1] || '',
      version: feedInfo?.feed_version || '',
      source,
    },
    services: [...kept].sort().map((id) => ({ id, type: serviceType(id) })),
    calendar: { dates, fallback },
    patterns,
    patternTrips,
    trips: outTrips,
    stops,
    routes,
    shapes,
  };
}

// ---------------------------------------------------------------- main

async function main() {
  const t0 = Date.now();
  const outs: FeedOut[] = [];
  for (const spec of FEEDS) {
    const feed = await getFeed(spec);
    if (feed) outs.push(processFeed(spec, feed.files, feed.source));
  }

  // ---- juntar feeds
  const services: TimetableFile['services'] = [];
  const svcIdx = new Map<string, number>();
  const calendars = {} as Record<Agency, AgencyCalendar>;
  const patterns: Pattern[] = [];
  const trips: TripRow[] = [];
  const stops: StopRec[] = [];
  const routes: RouteRec[] = [];
  const shapes: ShapesFile = {};
  for (const o of outs) {
    const ag = o.info.agency;
    for (const s of o.services) {
      svcIdx.set(`${ag}:${s.id}`, services.length);
      services.push({ id: `${ag}:${s.id}`, type: s.type, agency: ag });
    }
    const idx = (s: string) => svcIdx.get(`${ag}:${s}`)!;
    calendars[ag] = {
      dates: Object.fromEntries(Object.entries(o.calendar.dates).map(([d, l]) => [d, l.map(idx).filter((x) => x !== undefined)])),
      fallback: Object.fromEntries(Object.entries(o.calendar.fallback).map(([t, l]) => [t, l.map(idx)])) as Record<DayType, number[]>,
    };
    const offset = patterns.length;
    patterns.push(...o.patterns);
    for (const t of o.trips) trips.push([t[0], idx(t[1]), t[2] + offset, t[3], t[4]]);
    stops.push(...o.stops);
    routes.push(...o.routes);
    Object.assign(shapes, o.shapes);
  }
  trips.sort((a, b) => a[2] - b[2] || a[4] - b[4]);
  stops.sort((a, b) => a.name.localeCompare(b.name, 'pt') || a.id.localeCompare(b.id));
  routes.sort((a, b) => a.sort - b.sort || a.short.localeCompare(b.short, 'pt', { numeric: true }));

  const stcp = outs.find((o) => o.info.agency === 'stcp')!.info;
  const meta: FeedMeta = {
    generatedAt: new Date().toISOString(),
    feedStart: stcp.start,
    feedEnd: stcp.end,
    version: stcp.version,
    source: stcp.source,
    feeds: outs.map((o) => o.info),
  };
  const timetable: TimetableFile = { meta, services, calendars, patterns, trips };

  mkdirSync(OUT, { recursive: true });
  const write = (name: string, data: unknown) => {
    const s = JSON.stringify(data);
    writeFileSync(join(OUT, name), s);
    console.log(`  ${name.padEnd(16)} ${(s.length / 1024).toFixed(0).padStart(6)} KB`);
  };
  console.log('A escrever public/data/:');
  write('stops.json', { meta, stops } satisfies StopsFile);
  write('routes.json', { meta, routes } satisfies RoutesFile);
  write('shapes.json', shapes);
  write('timetable.json', timetable);
  write('meta.json', meta);

  const today = lisbonClock().ymd;
  for (const o of outs) {
    const n = (a: Agency) => (x: { agency: Agency }) => x.agency === a;
    console.log(
      `\n✔ ${o.info.agency.toUpperCase()}: ${stops.filter(n(o.info.agency)).length} paragens · ${routes.filter(n(o.info.agency)).length} linhas · ${o.patterns.length} padrões · ${o.trips.length} viagens`,
    );
    console.log(`  Feed válido ${o.info.start} → ${o.info.end}${o.info.end < today ? '  ⚠ EXPIRADO: usa horário equivalente por tipo de dia' : ''}`);
  }
  console.log(`  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
