/**
 * Descarrega o GTFS mais recente da STCP (Dados Abertos do Porto), limpa-o e gera
 * os ficheiros estáticos usados pela app em public/data/.
 *
 *   npm run build:data              # descarrega da API CKAN (com cache em .cache/)
 *   GTFS_ZIP=feed.zip npm run build:data   # usa um ficheiro local
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';
import polyline from '@mapbox/polyline';
import { toRecords, parseCsv, parseGtfsTime } from './lib/csv';
import { normalizeStopName, canonicalizeNames } from '../src/domain/names';
import { tripKey } from '../src/domain/tripKey';
import { lisbonClock, addDays } from '../src/domain/serviceDay';
import type {
  DayType,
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
const CKAN = 'https://opendata.porto.digital/api/3/action/package_show?id=horarios-paragens-e-rotas-stcp';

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

async function getFeed(): Promise<{ files: Record<string, string>; source: string }> {
  if (process.env.GTFS_ZIP) {
    const files = loadZip(readFileSync(process.env.GTFS_ZIP));
    if (!files) throw new Error('GTFS_ZIP inválido');
    return { files, source: process.env.GTFS_ZIP };
  }
  mkdirSync(CACHE, { recursive: true });
  const cacheZip = join(CACHE, 'gtfs.zip');
  try {
    const pkg = (await (await fetchWithTimeout(CKAN, 30_000)).json()) as {
      result: { resources: { url: string; created?: string; name?: string; format?: string }[] };
    };
    const resources = pkg.result.resources
      .filter((r) => /\.zip$/i.test(r.url) || /gtfs|zip/i.test(r.format ?? ''))
      .sort((a, b) => (b.created ?? '').localeCompare(a.created ?? ''));
    for (const r of resources.slice(0, 4)) {
      try {
        console.log(`↓ ${r.name ?? r.url}`);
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
    console.warn(`API CKAN indisponível: ${(e as Error).message}`);
  }
  if (existsSync(cacheZip)) {
    console.warn(`A usar GTFS em cache (${statSync(cacheZip).mtime.toISOString()})`);
    const files = loadZip(readFileSync(cacheZip));
    if (files) return { files, source: 'cache' };
  }
  throw new Error('Não foi possível obter o GTFS da STCP');
}

// ---------------------------------------------------------------- build

function serviceType(id: string): DayType {
  const u = id.toUpperCase();
  if (u.startsWith('SAB')) return 'S';
  if (u.startsWith('DOM') || u.includes('FERIADO')) return 'D';
  return 'U';
}

function normColor(c: string | undefined, def: string): string {
  const x = (c ?? '').replace('#', '').trim();
  return /^[0-9a-f]{6}$/i.test(x) ? `#${x.toUpperCase()}` : def;
}

function headsignName(h: string): string {
  return normalizeStopName(h);
}

async function main() {
  const t0 = Date.now();
  const { files, source } = await getFeed();
  console.log(`GTFS obtido (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

  // ---- feed info
  const feedInfo = files['feed_info.txt'] ? toRecords(files['feed_info.txt'])[0] : undefined;

  // ---- services
  const serviceDates = new Map<string, Set<string>>(); // ymd -> service ids
  const addSvc = (ymd: string, sid: string) => {
    if (!serviceDates.has(ymd)) serviceDates.set(ymd, new Set());
    serviceDates.get(ymd)!.add(sid);
  };
  if (files['calendar.txt']) {
    for (const c of toRecords(files['calendar.txt'])) {
      if (!c.start_date) continue;
      const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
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
  const allDates = [...serviceDates.keys()].sort();
  const today = lisbonClock().ymd;
  const keepFrom = addDays(today, -1);

  // Fallback: para cada tipo de dia, os serviços da data mais recente desse tipo
  const fallbackIds: Record<DayType, string[]> = { U: [], S: [], D: [] };
  for (const ymd of [...allDates].reverse()) {
    const ids = [...serviceDates.get(ymd)!];
    if (!ids.length) continue;
    const types = new Set(ids.map(serviceType));
    if (types.size !== 1) continue;
    const t = [...types][0];
    if (!fallbackIds[t].length) fallbackIds[t] = ids;
  }
  const keptServiceIds = new Set<string>(Object.values(fallbackIds).flat());
  for (const ymd of allDates) if (ymd >= keepFrom) serviceDates.get(ymd)!.forEach((s) => keptServiceIds.add(s));
  const serviceList = [...keptServiceIds].sort();
  const svcIdx = new Map(serviceList.map((s, i) => [s, i]));

  // ---- routes
  const routesRaw = toRecords(files['routes.txt']);

  // ---- trips
  const trips = new Map<string, { route: string; service: string; headsign: string; dir: number; shape: string }>();
  for (const t of toRecords(files['trips.txt'])) {
    if (!keptServiceIds.has(t.service_id)) continue;
    trips.set(t.trip_id, {
      route: t.route_id,
      service: t.service_id,
      headsign: headsignName(t.trip_headsign),
      dir: +t.direction_id || 0,
      shape: t.shape_id,
    });
  }

  // ---- stop_times (o ficheiro maior: parse directo por colunas)
  const st = parseCsv(files['stop_times.txt']);
  const col = (n: string) => st.header.indexOf(n);
  const cTrip = col('trip_id');
  const cStop = col('stop_id');
  const cSeq = col('stop_sequence');
  const cArr = col('arrival_time');
  const cDep = col('departure_time');
  const tripStops = new Map<string, [number, string, number][]>();
  for (const r of st.rows) {
    const tid = r[cTrip];
    if (!trips.has(tid)) continue;
    let arr = tripStops.get(tid);
    if (!arr) tripStops.set(tid, (arr = []));
    arr.push([+r[cSeq], r[cStop].trim(), parseGtfsTime(r[cDep] || r[cArr])]);
  }

  // ---- patterns, profiles, trips
  const patterns: Pattern[] = [];
  const patternIdx = new Map<string, number>();
  const profileIdx: Map<string, number>[] = [];
  const tripRows: TripRow[] = [];
  const patternTripCount: number[] = [];
  const seenKeys = new Map<string, number>();
  let dupKeys = 0;

  for (const [tid, stops] of tripStops) {
    const t = trips.get(tid)!;
    stops.sort((a, b) => a[0] - b[0]);
    const ids = stops.map((s) => s[1]);
    const pk = `${t.route}|${t.dir}|${t.headsign}|${t.shape}|${ids.join(',')}`;
    let pi = patternIdx.get(pk);
    if (pi === undefined) {
      pi = patterns.length;
      patternIdx.set(pk, pi);
      patterns.push({ route: t.route, dir: t.dir, headsign: t.headsign, stops: ids, shape: t.shape, profiles: [] });
      profileIdx.push(new Map());
      patternTripCount.push(0);
    }
    patternTripCount[pi]++;
    const deltas = stops.map((s, i) => (i === 0 ? 0 : s[2] - stops[i - 1][2]));
    const dk = deltas.join(',');
    let fi = profileIdx[pi].get(dk);
    if (fi === undefined) {
      fi = patterns[pi].profiles.length;
      patterns[pi].profiles.push(deltas);
      profileIdx[pi].set(dk, fi);
    }
    const key = tripKey(tid);
    const sk = `${t.service}#${key}`;
    if (seenKeys.has(sk)) dupKeys++;
    seenKeys.set(sk, 1);
    tripRows.push([key, svcIdx.get(t.service)!, pi, fi, stops[0][2]]);
  }
  tripRows.sort((a, b) => a[2] - b[2] || a[4] - b[4]);

  // ---- stops
  const usedStops = new Set<string>();
  const stopRoutes = new Map<string, Set<string>>();
  const stopTowards = new Map<string, Map<string, number>>();
  patterns.forEach((p, pi) => {
    p.stops.forEach((s, i) => {
      usedStops.add(s);
      if (!stopRoutes.has(s)) stopRoutes.set(s, new Set());
      stopRoutes.get(s)!.add(p.route);
      if (i < p.stops.length - 1) {
        if (!stopTowards.has(s)) stopTowards.set(s, new Map());
        const m = stopTowards.get(s)!;
        m.set(p.headsign, (m.get(p.headsign) ?? 0) + patternTripCount[pi]);
      }
    });
  });

  const routeSort = new Map(routesRaw.map((r) => [r.route_id, +r.route_sort_order || 999]));
  const stops: StopRec[] = [];
  for (const s of toRecords(files['stops.txt'])) {
    const id = s.stop_id.trim();
    if (!usedStops.has(id) || id === '.' || !s.stop_name || s.stop_name.trim() === '.') continue;
    const towards = [...(stopTowards.get(id) ?? new Map()).entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    stops.push({
      id,
      name: normalizeStopName(s.stop_name),
      lat: +(+s.stop_lat).toFixed(6),
      lon: +(+s.stop_lon).toFixed(6),
      zone: s.zone_id ?? '',
      routes: [...(stopRoutes.get(id) ?? [])].sort((a, b) => (routeSort.get(a) ?? 999) - (routeSort.get(b) ?? 999)),
      towards: towards.slice(0, 3),
    });
  }
  // Unificar variantes de grafia entre paragens e destinos
  const canon = canonicalizeNames([...stops.map((s) => s.name), ...patterns.map((p) => p.headsign)]);
  for (const s of stops) {
    s.name = canon.get(s.name) ?? s.name;
    s.towards = [...new Set(s.towards.map((t) => canon.get(t) ?? t))];
  }
  for (const p of patterns) p.headsign = canon.get(p.headsign) ?? p.headsign;
  stops.sort((a, b) => a.name.localeCompare(b.name, 'pt') || a.id.localeCompare(b.id));

  // ---- routes.json (padrão principal por sentido)
  const routes: RouteRec[] = [];
  for (const r of routesRaw) {
    const dirs = [0, 1]
      .map((d) => {
        let best = -1;
        patterns.forEach((p, i) => {
          if (p.route === r.route_id && p.dir === d && (best < 0 || patternTripCount[i] > patternTripCount[best])) best = i;
        });
        if (best < 0) return null;
        const p = patterns[best];
        return { dir: d, headsign: p.headsign, stops: p.stops, shape: p.shape };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    if (!dirs.length) continue;
    const short = r.route_short_name || r.route_id;
    routes.push({
      id: r.route_id,
      short,
      long: normalizeStopName(r.route_long_name || ''),
      color: normColor(r.route_color, '#E73324'),
      text: normColor(r.route_text_color, '#FFFFFF'),
      sort: +r.route_sort_order || 999,
      night: /M$/.test(short),
      dirs,
    });
  }
  routes.sort((a, b) => a.sort - b.sort || a.short.localeCompare(b.short, 'pt', { numeric: true }));

  // ---- shapes
  const usedShapes = new Set(patterns.map((p) => p.shape));
  const shapePts = new Map<string, [number, number, number][]>();
  if (files['shapes.txt']) {
    const sh = parseCsv(files['shapes.txt']);
    const ci = (n: string) => sh.header.indexOf(n);
    const [cId, cLat, cLon, cSeqS] = [ci('shape_id'), ci('shape_pt_lat'), ci('shape_pt_lon'), ci('shape_pt_sequence')];
    for (const r of sh.rows) {
      const id = r[cId];
      if (!usedShapes.has(id)) continue;
      let a = shapePts.get(id);
      if (!a) shapePts.set(id, (a = []));
      a.push([+r[cSeqS], +r[cLat], +r[cLon]]);
    }
  }
  const stopById = new Map(stops.map((s) => [s.id, s]));
  const shapes: ShapesFile = {};
  for (const id of usedShapes) {
    let pts = shapePts.get(id)?.sort((a, b) => a[0] - b[0]).map((p) => [p[1], p[2]] as [number, number]);
    if (!pts?.length) {
      // Sem shape: ligar as paragens em linha recta
      const p = patterns.find((x) => x.shape === id)!;
      pts = p.stops.map((s) => stopById.get(s)).filter(Boolean).map((s) => [s!.lat, s!.lon] as [number, number]);
    }
    shapes[id] = polyline.encode(pts, 5);
  }

  // ---- timetable
  const dates: Record<string, number[]> = {};
  for (const ymd of allDates) {
    if (ymd < keepFrom) continue;
    dates[ymd] = [...serviceDates.get(ymd)!].map((s) => svcIdx.get(s)!).filter((x) => x !== undefined);
  }
  const fallback = Object.fromEntries(
    Object.entries(fallbackIds).map(([k, v]) => [k, v.map((s) => svcIdx.get(s)!)]),
  ) as Record<DayType, number[]>;

  const meta: FeedMeta = {
    generatedAt: new Date().toISOString(),
    feedStart: feedInfo?.feed_start_date || allDates[0] || '',
    feedEnd: feedInfo?.feed_end_date || allDates[allDates.length - 1] || '',
    version: feedInfo?.feed_version || '',
    source,
  };
  const timetable: TimetableFile = {
    meta,
    services: serviceList.map((id) => ({ id, type: serviceType(id) })),
    dates,
    fallback,
    patterns,
    trips: tripRows,
  };

  // ---- write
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

  console.log(
    `\n✔ ${stops.length} paragens · ${routes.length} linhas · ${patterns.length} padrões · ${tripRows.length} viagens · ${serviceList.length} serviços`,
  );
  console.log(`  Feed válido ${meta.feedStart} → ${meta.feedEnd}${meta.feedEnd < today ? '  ⚠ EXPIRADO: a app usa horário equivalente por tipo de dia' : ''}`);
  if (dupKeys) console.warn(`  ⚠ ${dupKeys} chaves de viagem repetidas no mesmo serviço`);
  console.log(`  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
