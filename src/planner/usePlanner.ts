import { useEffect, useRef, useState } from 'react';
import { DATA_URL, DATA_VERSION } from '../lib/config';
import type { PlanRequest, PlanResponse } from './planner.worker';
import type { Place } from './raptor';
import type { DayType } from '../data/types';

let worker: Worker | null = null;
let seq = 0;

function getWorker() {
  worker ??= new Worker(new URL('./planner.worker.ts', import.meta.url), { type: 'module' });
  return worker;
}

export function usePlanner(q: { from?: Place | null; to?: Place | null; ymd: string; dep: number; dayType?: DayType | null }) {
  const [state, setState] = useState<{ loading: boolean; res: PlanResponse | null }>({ loading: false, res: null });
  const current = useRef(0);
  const { from, to, ymd, dep, dayType } = q;

  useEffect(() => {
    if (!from || !to) {
      setState({ loading: false, res: null });
      return;
    }
    const id = ++seq;
    current.current = id;
    setState((s) => ({ loading: true, res: s.res }));
    const w = getWorker();
    const on = (e: MessageEvent<PlanResponse>) => {
      if (e.data.id !== current.current) return;
      setState({ loading: false, res: e.data });
    };
    w.addEventListener('message', on);
    const absUrl = new URL(DATA_URL, window.location.href).toString();
    w.postMessage({ id, dataUrl: absUrl, version: DATA_VERSION, from, to, ymd, dep, dayType } satisfies PlanRequest);
    return () => w.removeEventListener('message', on);
  }, [from?.lat, from?.lon, to?.lat, to?.lon, ymd, dep, dayType]); // eslint-disable-line react-hooks/exhaustive-deps

  return state;
}
