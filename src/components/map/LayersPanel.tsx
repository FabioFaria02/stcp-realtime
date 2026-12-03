import { useMemo, useState } from 'react';
import { X, Check } from 'lucide-react';
import clsx from 'clsx';
import { useSettings } from '../../stores/settings';
import { useRoutes } from '../../data/static';
import { LineBadge } from '../ui/LineBadge';

function Toggle({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 py-2 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium">{label}</span>
        {sub && <span className="block text-[12px] text-muted">{sub}</span>}
      </span>
      <span className={clsx('relative h-6 w-10 shrink-0 rounded-full transition', on ? 'bg-accent' : 'bg-surface-3')}>
        <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

/** Painel de camadas do mapa: autocarros ao vivo, metro, paragens e filtro de linhas. */
export function LayersPanel({ onClose }: { onClose: () => void }) {
  const s = useSettings();
  const { data: routes } = useRoutes();
  const [q, setQ] = useState('');
  const list = useMemo(
    () =>
      (routes?.list ?? []).filter(
        (r) => (!s.hideNight || !r.night) && (!q || r.short.toLowerCase().startsWith(q.toLowerCase()) || r.long.toLowerCase().includes(q.toLowerCase())),
      ),
    [routes, q, s.hideNight],
  );

  return (
    <div
      role="dialog"
      aria-label="Camadas do mapa"
      className="w-[min(340px,calc(100vw-24px))] rounded-3xl border border-line bg-surface p-4 shadow-card"
    >
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-[16px] font-bold">Mapa</h2>
        <button aria-label="Fechar" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full hover:bg-surface-2">
          <X size={18} />
        </button>
      </div>
      <p className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">Veículos no mapa</p>
      <div role="radiogroup" aria-label="Veículos no mapa" className="grid grid-cols-4 gap-1 rounded-2xl bg-surface-2 p-1">
        {(
          [
            ['none', 'Nada', false, false],
            ['bus', 'Autocarros', true, false],
            ['metro', 'Metro', false, true],
            ['both', 'Ambos', true, true],
          ] as const
        ).map(([id, label, bus, metro]) => {
          const on = s.showAllBuses === bus && s.showMetro === metro;
          return (
            <button
              key={id}
              role="radio"
              aria-checked={on}
              onClick={() => s.set({ showAllBuses: bus, showMetro: metro })}
              className={clsx('h-9 rounded-xl text-[12.5px] font-semibold transition', on ? 'bg-surface text-fg shadow-sm' : 'text-muted')}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 mb-1 text-[11.5px] text-muted">Autocarros: GPS da STCP a cada 10 s · Metro: posição estimada pelo horário</p>
      <Toggle label="Paragens e estações" on={s.showStopsOnMap} onChange={(v) => s.set({ showStopsOnMap: v })} />

      <div className="mt-3 flex items-center justify-between">
        <span className="text-[12px] font-semibold tracking-wide text-muted uppercase">
          Linhas visíveis {s.mapLines.length ? `(${s.mapLines.length})` : '(todas)'}
        </span>
        {s.mapLines.length > 0 && (
          <button className="text-[13px] font-semibold text-accent" onClick={() => s.set({ mapLines: [] })}>
            Mostrar todas
          </button>
        )}
      </div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Filtrar linhas…"
        className="mt-2 h-9 w-full rounded-xl bg-surface-2 px-3 text-[14px] outline-none placeholder:text-faint"
        aria-label="Filtrar linhas"
      />
      <div className="scroll-thin mt-2 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto pb-1">
        {list.map((r) => {
          const on = s.mapLines.includes(r.id);
          return (
            <button
              key={r.id}
              onClick={() => s.toggleMapLine(r.id)}
              aria-pressed={on}
              title={r.long}
              className={clsx('relative rounded-lg transition', s.mapLines.length && !on && 'opacity-35')}
            >
              <LineBadge route={r} size="sm" />
              {on && (
                <span className="absolute -top-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-fg text-bg">
                  <Check size={10} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
