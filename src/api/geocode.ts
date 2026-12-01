import { useQuery } from '@tanstack/react-query';
import { PELIAS_URL, PORTO_CENTER } from '../lib/config';

export interface Place {
  id: string;
  label: string;
  sub: string;
  lat: number;
  lon: number;
}

interface PeliasFeature {
  properties: { gid?: string; id?: string; name?: string; label?: string; locality?: string; street?: string; housenumber?: string; neighbourhood?: string; layer?: string };
  geometry: { coordinates: [number, number] };
}

function toPlace(f: PeliasFeature): Place {
  const p = f.properties;
  const name = p.name ?? p.label ?? '';
  const sub = [p.neighbourhood, p.locality].filter((x) => x && x !== name).join(', ');
  return { id: p.gid ?? p.id ?? name, label: name, sub, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
}

export async function geocode(text: string, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({
    text,
    size: '8',
    'focus.point.lat': String(PORTO_CENTER.lat),
    'focus.point.lon': String(PORTO_CENTER.lon),
    lang: 'pt',
  });
  const r = await fetch(`${PELIAS_URL}/autocomplete?${params}`, { signal });
  if (!r.ok) throw new Error('Pesquisa de moradas indisponível');
  const d = (await r.json()) as { features?: PeliasFeature[] };
  return (d.features ?? [])
    .filter((f) => f.properties.layer !== 'stop')
    .map(toPlace)
    .filter((p, i, a) => a.findIndex((x) => x.label === p.label && x.sub === p.sub) === i);
}

export async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  try {
    const r = await fetch(`${PELIAS_URL}/reverse?point.lat=${lat}&point.lon=${lon}&size=1&lang=pt`);
    const d = (await r.json()) as { features?: PeliasFeature[] };
    const f = d.features?.[0];
    return f ? toPlace(f).label : null;
  } catch {
    return null;
  }
}

export function useGeocode(text: string) {
  const q = text.trim();
  return useQuery({
    queryKey: ['geocode', q],
    queryFn: ({ signal }) => geocode(q, signal),
    enabled: q.length >= 3,
    staleTime: 5 * 60_000,
    retry: 0,
  });
}
