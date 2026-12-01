import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface ArrivalAlert {
  id: string;
  stopId: string;
  stopName: string;
  tripKey: string;
  routeId: string;
  short: string;
  headsign: string;
  /** avisar quando faltarem X minutos */
  minutesBefore: number;
  /** última hora prevista conhecida (ISO) — usada quando não há tempo real (ex.: Metro) */
  eta: string;
  live: boolean;
  createdAt: number;
}

interface AlertsState {
  alerts: ArrivalAlert[];
  add: (a: Omit<ArrivalAlert, 'id' | 'createdAt'>) => void;
  remove: (id: string) => void;
  update: (id: string, p: Partial<ArrivalAlert>) => void;
}

export const useAlerts = create<AlertsState>()(
  persist(
    (set) => ({
      alerts: [],
      add: (a) =>
        set((s) => ({
          alerts: [...s.alerts.filter((x) => !(x.tripKey === a.tripKey && x.stopId === a.stopId)), { ...a, id: `${a.stopId}:${a.tripKey}`, createdAt: Date.now() }],
        })),
      remove: (id) => set((s) => ({ alerts: s.alerts.filter((x) => x.id !== id) })),
      update: (id, p) => set((s) => ({ alerts: s.alerts.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
    }),
    { name: 'stcp-alerts' },
  ),
);

/** Pede permissão de notificações (devolve true se concedida). */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

export async function notify(title: string, body: string, tag: string) {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    /* */
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const icon = `${import.meta.env.BASE_URL}icon-192.png`;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, tag, icon, badge: icon, requireInteraction: true } as NotificationOptions);
      return;
    }
  } catch {
    /* */
  }
  new Notification(title, { body, tag, icon });
}
