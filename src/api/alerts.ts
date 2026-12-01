import { useQuery } from '@tanstack/react-query';
import { PROXY_URL } from '../lib/config';
import { normalizeStopName } from '../domain/names';
import type { AlertDetailOut, AlertsOut, ServiceAlert } from '../../proxy/handler';

export type { ServiceAlert, AlertDetailOut };

const pretty = (s: string) => normalizeStopName(s);

export function useServiceAlerts() {
  return useQuery({
    queryKey: ['alerts'],
    queryFn: async ({ signal }) => {
      const r = await fetch(`${PROXY_URL}/alerts`, { signal });
      if (!r.ok) throw new Error(`Erro ${r.status}`);
      const d = (await r.json()) as AlertsOut;
      return d.alerts.map((a) => ({ ...a, title: pretty(a.title), date: a.date ? a.date.charAt(0) + a.date.slice(1).toLowerCase() : '' }));
    },
    staleTime: 10 * 60_000,
    refetchInterval: 15 * 60_000,
    retry: 1,
  });
}

export function useAlertDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['alert', id],
    queryFn: async ({ signal }) => {
      const r = await fetch(`${PROXY_URL}/alerts/${encodeURIComponent(id!)}`, { signal });
      if (!r.ok) throw new Error(`Erro ${r.status}`);
      return (await r.json()) as AlertDetailOut;
    },
    enabled: !!id,
    staleTime: 30 * 60_000,
  });
}

/** Avisos que afectam alguma das linhas indicadas (nomes curtos). */
export function alertsForLines(alerts: ServiceAlert[] | undefined, shorts: string[]): ServiceAlert[] {
  if (!alerts) return [];
  const set = new Set(shorts);
  return alerts.filter((a) => a.lines.some((l) => set.has(l)));
}
