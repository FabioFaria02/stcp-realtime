/**
 * Proxy de tempo real STCP — handler baseado na Fetch API (funciona em Cloudflare Workers e Node ≥ 18).
 *
 *   GET /realtime/:stopId   chegadas em tempo real numa paragem
 *   GET /vehicles           posições dos autocarros (stcp.pt + FIWARE Porto Digital, fundidos)
 *   GET /health
 *
 * O stcp.pt não envia cabeçalhos CORS, por isso a app (estática no GitHub Pages) precisa deste proxy.
 */

export interface Env {
  /** Lista separada por vírgulas. "*" permite qualquer origem. */
  ALLOWED_ORIGINS?: string;
}

const STCP = 'https://stcp.pt';
const FIWARE = 'https://broker.fiware.urbanplatform.portodigital.pt/v2/entities?q=vehicleType==bus&limit=1000';
const TTL_MS = 12_000;
const TIMEOUT_MS = 8_000;

// ---------------------------------------------------------------- tipos de saída (partilhados com a app)

export interface ArrivalOut {
  route: string;
  headsign: string;
  tripId: string;
  /** ISO 8601 */
  eta: string;
  minutes: number;
  delay: number | null;
  status: string;
}

export interface RealtimeOut {
  stopId: string;
  arrivals: ArrivalOut[];
  source: string;
  updatedAt: string;
}

export interface VehicleOut {
  tripId: string;
  route: string;
  dir: number;
  lat: number;
  lon: number;
  bearing: number | null;
  fleet: string | null;
  speed: number | null;
  /** hora da leitura GPS (ISO) quando conhecida */
  ts: string | null;
}

export interface VehiclesOut {
  vehicles: VehicleOut[];
  updatedAt: string;
}

// ---------------------------------------------------------------- cache em memória (por isolate / processo)

const memo = new Map<string, { at: number; value: Promise<unknown> }>();

function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = memo.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.value as Promise<T>;
  const value = fn();
  memo.set(key, { at: now, value });
  value.catch(() => memo.delete(key));
  if (memo.size > 500) {
    for (const [k, v] of memo) if (now - v.at > TTL_MS) memo.delete(k);
  }
  return value;
}

async function getJson(url: string): Promise<{ status: number; body: unknown }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, {
      signal: ctl.signal,
      headers: { accept: 'application/json', 'user-agent': 'stcp-realtime-proxy' },
    });
    const text = await r.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      /* resposta não-JSON */
    }
    return { status: r.status, body };
  } finally {
    clearTimeout(t);
  }
}

// ---------------------------------------------------------------- fontes

class HttpError extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown): string => (typeof x === 'string' ? x : x == null ? '' : String(x));

async function realtime(stopId: string): Promise<RealtimeOut> {
  const { status, body } = await getJson(`${STCP}/api/stops/${encodeURIComponent(stopId)}/realtime`);
  if (status === 404) throw new HttpError(404, 'Paragem não encontrada');
  if (status >= 400 || !body || typeof body !== 'object') throw new HttpError(502, `STCP respondeu ${status}`);
  const b = body as Record<string, unknown>;
  const list = Array.isArray(b.arrivals) ? (b.arrivals as Record<string, unknown>[]) : [];
  const arrivals: ArrivalOut[] = list
    .map((a) => ({
      route: str(a.route_short_name),
      headsign: str(a.trip_headsign),
      tripId: str(a.trip_id),
      eta: str(a.estimated_arrival_time),
      minutes: num(a.arrival_minutes) ?? 0,
      delay: num(a.delay_minutes),
      status: str(a.status) || 'UNKNOWN',
    }))
    .filter((a) => a.route && a.eta)
    .sort((x, y) => x.eta.localeCompare(y.eta));
  return {
    stopId: str(b.stop_id) || stopId,
    arrivals,
    source: str(b.data_source) || 'realtime',
    updatedAt: str(b.last_updated) || new Date().toISOString(),
  };
}

interface FiwareInfo {
  fleet: string | null;
  speed: number | null;
  ts: string | null;
  lat: number;
  lon: number;
  bearing: number | null;
  route: string;
  dir: number;
}

async function fiware(): Promise<Map<string, FiwareInfo>> {
  const out = new Map<string, FiwareInfo>();
  try {
    const { status, body } = await getJson(FIWARE);
    if (status >= 400 || !Array.isArray(body)) return out;
    for (const e of body as Record<string, { value?: unknown }>[]) {
      const ann = Array.isArray(e.annotations?.value) ? (e.annotations.value as string[]) : [];
      const get = (k: string) => ann.find((a) => a.startsWith(`stcp:${k}:`))?.slice(k.length + 6) ?? '';
      const trip = get('nr_viagem');
      const coords = (e.location?.value as { coordinates?: number[] } | undefined)?.coordinates;
      if (!trip || !coords) continue;
      out.set(trip, {
        fleet: str(e.fleetVehicleId?.value) || null,
        speed: num(e.speed?.value),
        ts: str(e.observationDateTime?.value) || null,
        lon: coords[0],
        lat: coords[1],
        bearing: num(e.bearing?.value) ?? num(e.heading?.value),
        route: get('route'),
        dir: +get('sentido') || 0,
      });
    }
  } catch {
    /* FIWARE é opcional */
  }
  return out;
}

async function vehicles(): Promise<VehiclesOut> {
  const [stcp, fw] = await Promise.all([
    getJson(`${STCP}/api/network/vehicles`).catch(() => ({ status: 0, body: null })),
    fiware(),
  ]);
  const byTrip = new Map<string, VehicleOut>();
  const sb = stcp.body as { vehicles?: Record<string, unknown>[] } | null;
  for (const v of sb?.vehicles ?? []) {
    const tripId = str(v.vehicle_id);
    const lat = num(v.latitude);
    const lon = num(v.longitude);
    if (!tripId || lat == null || lon == null) continue;
    const f = fw.get(tripId);
    byTrip.set(tripId, {
      tripId,
      route: str(v.route_id),
      dir: num(v.direction_id) ?? 0,
      lat,
      lon,
      bearing: num(v.bearing),
      fleet: f?.fleet ?? null,
      speed: f?.speed ?? null,
      ts: f?.ts ?? (str(v.timestamp) || null),
    });
  }
  // Veículos que só o FIWARE conhece
  for (const [tripId, f] of fw) {
    if (byTrip.has(tripId)) continue;
    byTrip.set(tripId, { tripId, route: f.route, dir: f.dir, lat: f.lat, lon: f.lon, bearing: f.bearing, fleet: f.fleet, speed: f.speed, ts: f.ts });
  }
  if (!byTrip.size && stcp.status === 0) throw new HttpError(502, 'Fontes de posição indisponíveis');
  return { vehicles: [...byTrip.values()], updatedAt: new Date().toISOString() };
}

// ---------------------------------------------------------------- HTTP

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '*').split(',').map((s) => s.trim()).filter(Boolean);
  const ok =
    allowed.includes('*') ||
    allowed.includes(origin) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return {
    'access-control-allow-origin': ok ? (allowed.includes('*') ? '*' : origin) : 'null',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

function json(data: unknown, status: number, extra: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': status === 200 ? 'public, max-age=10' : 'no-store',
      ...extra,
    },
  });
}

export async function handle(req: Request, env: Env = {}): Promise<Response> {
  const cors = corsHeaders(req, env);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'GET') return json({ error: 'Método não suportado' }, 405, cors);

  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  try {
    if (path === '' || path === '/health') return json({ ok: true }, 200, cors);
    if (path === '/vehicles') return json(await cached('vehicles', vehicles), 200, cors);
    const m = path.match(/^\/realtime\/([A-Za-z0-9]{1,12})$/);
    if (m) {
      const id = m[1].toUpperCase();
      return json(await cached(`rt:${id}`, () => realtime(id)), 200, cors);
    }
    return json({ error: 'Não encontrado' }, 404, cors);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 502;
    const msg = e instanceof Error && e.name !== 'AbortError' ? e.message : 'A STCP não respondeu a tempo';
    return json({ error: msg }, status, cors);
  }
}
