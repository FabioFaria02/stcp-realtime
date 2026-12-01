import { useEffect } from 'react';
import { useQueries } from '@tanstack/react-query';
import { PROXY_URL } from '../lib/config';
import { tripKey } from '../domain/tripKey';
import { useAlerts, notify } from '../stores/alerts';
import { toast } from '../stores/toasts';
import { useNow } from '../hooks/useNow';
import type { RealtimeOut } from '../api/realtime';

/**
 * Vigia os alertas de chegada activos: consulta o tempo real das paragens envolvidas e dispara uma
 * notificação quando o autocarro está a X minutos. Funciona enquanto a app estiver aberta
 * (também em segundo plano no Android/desktop).
 */
export function AlertWatcher() {
  const { alerts, remove, update } = useAlerts();
  const now = useNow(10_000);
  const liveStops = [...new Set(alerts.filter((a) => a.live).map((a) => a.stopId))];
  const results = useQueries({
    queries: liveStops.map((id) => ({
      queryKey: ['realtime', id],
      queryFn: async () => {
        const r = await fetch(`${PROXY_URL}/realtime/${encodeURIComponent(id)}`);
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as RealtimeOut;
      },
      refetchInterval: 15_000,
      refetchIntervalInBackground: true,
      staleTime: 10_000,
    })),
  });

  useEffect(() => {
    for (const a of alerts) {
      let eta = new Date(a.eta).getTime();
      if (a.live) {
        const data = results[liveStops.indexOf(a.stopId)]?.data;
        const hit = data?.arrivals.find((x) => tripKey(x.tripId) === a.tripKey);
        if (hit) {
          eta = new Date(hit.eta).getTime();
          if (hit.eta !== a.eta) update(a.id, { eta: hit.eta });
        }
      }
      const minsLeft = (eta - now) / 60000;
      if (minsLeft <= a.minutesBefore) {
        const m = Math.max(0, Math.round(minsLeft));
        const title = `${a.short} → ${a.headsign}`;
        const body = m <= 0 ? `Está a chegar a ${a.stopName}!` : `Chega a ${a.stopName} em ${m} min.`;
        void notify(title, body, a.id);
        toast({ title, body, tone: 'alert' }, 10_000);
        remove(a.id);
      } else if (now - eta > 5 * 60_000 || now - a.createdAt > 3 * 3600_000) {
        remove(a.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, results.map((r) => r.dataUpdatedAt).join()]);

  return null;
}
