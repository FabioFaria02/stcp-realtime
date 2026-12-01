import { useEffect } from 'react';
import { Monitor, Moon, Sun, Code2, Database, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { useSettings, type Theme } from '../stores/settings';
import { useFavorites } from '../stores/favorites';
import { useRecents } from '../stores/recents';
import { useStops } from '../data/static';
import { useUi } from '../stores/ui';
import { BackButton, SectionTitle } from '../components/ui/Bits';

const fmtYmd = (s: string) => (s ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}` : '—');

export default function SettingsPage() {
  const s = useSettings();
  const favs = useFavorites();
  const recents = useRecents();
  const { data: stops } = useStops();
  const setSnap = useUi((x) => x.setSnap);
  useEffect(() => setSnap('full'), [setSnap]);

  const themes: { id: Theme; label: string; icon: React.ReactNode }[] = [
    { id: 'auto', label: 'Automático', icon: <Monitor size={18} /> },
    { id: 'light', label: 'Claro', icon: <Sun size={18} /> },
    { id: 'dark', label: 'Escuro', icon: <Moon size={18} /> },
  ];

  return (
    <div className="pb-10">
      <div data-sheet-drag className="flex items-center gap-1 px-3 pt-1">
        <BackButton />
        <h1 className="text-[22px] font-bold">Definições</h1>
      </div>

      <SectionTitle>Aparência</SectionTitle>
      <div className="mx-4 grid grid-cols-3 gap-2">
        {themes.map((t) => (
          <button
            key={t.id}
            onClick={() => s.setTheme(t.id)}
            aria-pressed={s.theme === t.id}
            className={clsx(
              'flex flex-col items-center gap-1.5 rounded-2xl border py-3 text-sm font-medium transition',
              s.theme === t.id ? 'border-accent bg-accent-soft text-accent' : 'border-line',
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      <SectionTitle>Paragens próximas</SectionTitle>
      <div className="mx-4 rounded-2xl border border-line p-4">
        <div className="flex justify-between text-sm">
          <span>Raio de pesquisa</span>
          <span className="tabular font-semibold">{s.nearbyRadius} m</span>
        </div>
        <input
          type="range"
          min={200}
          max={1500}
          step={100}
          value={s.nearbyRadius}
          onChange={(e) => s.setNearbyRadius(+e.target.value)}
          className="mt-3 w-full accent-[var(--accent)]"
          aria-label="Raio das paragens próximas"
        />
      </div>

      <SectionTitle>Os seus dados</SectionTitle>
      <div className="mx-4 divide-y divide-line rounded-2xl border border-line text-sm">
        <div className="flex justify-between p-4">
          <span>Paragens favoritas</span>
          <span className="font-semibold">{favs.stops.length}</span>
        </div>
        <div className="flex justify-between p-4">
          <span>Linhas favoritas</span>
          <span className="font-semibold">{favs.lines.length}</span>
        </div>
        <button className="flex w-full items-center gap-2 p-4 text-left text-late" onClick={() => recents.clear()}>
          <Trash2 size={16} /> Limpar pesquisas recentes
        </button>
      </div>

      <SectionTitle>Sobre os dados</SectionTitle>
      <div className="mx-4 space-y-3 rounded-2xl border border-line p-4 text-sm text-muted">
        <p className="flex items-start gap-2">
          <Database size={16} className="mt-0.5 shrink-0" />
          <span>
            Horário oficial STCP (GTFS, Dados Abertos do Porto): válido de {fmtYmd(stops?.meta.feedStart ?? '')} a {fmtYmd(stops?.meta.feedEnd ?? '')}. Atualizado em{' '}
            {stops ? new Date(stops.meta.generatedAt).toLocaleDateString('pt-PT') : '—'}. {stops?.list.length ?? '—'} paragens.
          </span>
        </p>
        <p>
          Tempo real: API pública da STCP e plataforma urbana do Porto Digital (posição GPS). Pesquisa de moradas: Pelias Porto Digital. Mapa: OpenFreeMap / ©
          OpenStreetMap.
        </p>
        <p>Projeto não oficial, sem afiliação à STCP. Os tempos são indicativos.</p>
        <a href="https://github.com/FabioFaria02/stcp-realtime" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-accent">
          <Code2 size={16} /> Código no GitHub
        </a>
      </div>
    </div>
  );
}
