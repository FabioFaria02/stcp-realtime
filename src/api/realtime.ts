import { useQuery } from '@tanstack/react-query';
import { PROXY_URL } from '../lib/config';
import type { RealtimeOut, VehiclesOut } from '../../proxy/handler';

export type { RealtimeOut, VehiclesOut, VehicleOut, ArrivalOut } from '../../proxy/handler';

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`${PROXY_URL}${path}`, { signal });
  if (!r.ok) {
    let msg = `Erro ${r.status}`;
    try {
      msg = ((await r.json()) as { error?: string }).error ?? msg;
    } catch {
      /* */
    }
    throw new Error(msg);
  }
  return r.json() as Promise<T>;
}

export function useRealtime(stopId: string | undefined, opts: { enabled?: boolean; interval?: number } = {}) {
  return useQuery({
    queryKey: ['realtime', stopId],
    queryFn: ({ signal }) => get<RealtimeOut>(`/realtime/${encodeURIComponent(stopId!)}`, signal),
    enabled: !!stopId && opts.enabled !== false,
    refetchInterval: opts.interval ?? 20_000,
    staleTime: 10_000,
    retry: 1,
  });
}

export function useVehicles(enabled = true) {
  return useQuery({
    queryKey: ['vehicles'],
    queryFn: ({ signal }) => get<VehiclesOut>('/vehicles', signal),
    enabled,
    refetchInterval: 10_000,
    staleTime: 5_000,
    retry: 1,
  });
}
