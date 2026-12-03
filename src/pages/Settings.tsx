import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Monitor, Moon, Sun, Code2, Database, Trash2, Download, Upload, Home as HomeIcon, Briefcase, MapPin, Plus, ChevronRight, RotateCcw } from 'lucide-react';
import clsx from 'clsx';
import { ACCENTS, DEFAULT_SETTINGS, useSettings, type Accent, type StartScreen, type TextSize, type Theme } from '../stores/settings';
import { useFavorites } from '../stores/favorites';
import { useRecents } from '../stores/recents';
import { usePlaces } from '../stores/places';
import { useStops } from '../data/static';
import { useUi } from '../stores/ui';
import { useAlertPrefs } from '../stores/alertPrefs';
import { toast } from '../stores/toasts';
import { BackButton, SectionTitle } from '../components/ui/Bits';

const fmtYmd = (s: string) => (s ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}` : '—');

function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1 rounded-2xl bg-surface-2 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={String(o.id)}
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={clsx('flex h-10 items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold transition', value === o.id ? 'bg-surface text-fg shadow-sm' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-3">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-[14.5px] font-medium">{title}</span>
        {sub && <span className="text-right text-[12px] text-muted">{sub}</span>}
      </div>
      {children}
    </div>
  );
}

function Switch({ title, sub, on, onChange }: { title: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-medium">{title}</span>
        {sub && <span className="block text-[12.5px] text-muted">{sub}</span>}
      </span>
      <span className={clsx('relative h-7 w-12 shrink-0 rounded-full transition', on ? 'bg-accent' : 'bg-surface-3')}>
        <span className={clsx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-6' : 'left-1')} />
      </span>
    </button>
  );
}

const card = 'mx-4 divide-y divide-line overflow-hidden rounded-2xl border border-line';

// ---------- Backup

const BACKUP_KEYS = ['stcp-settings', 'stcp-favorites', 'stcp-places', 'stcp-recents', 'stcp-alert-prefs'] as const;

function exportBackup() {
  const data: Record<string, unknown> = {};
  for (const k of BACKUP_KEYS) {
    try {
      const v = localStorage.getItem(k);
      if (v) data[k] = JSON.parse(v);
    } catch {
      /* */
    }
  }
  const blob = new Blob([JSON.stringify({ app: 'stcp-ao-vivo', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], {
    type: 'application/json',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `stcp-ao-vivo-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast({ title: 'Backup exportado', body: 'Guarde o ficheiro e importe-o noutro dispositivo.', tone: 'success' });
}

async function importBackup(file: File) {
  try {
    const parsed = JSON.parse(await file.text()) as { app?: string; data?: Record<string, unknown> };
    if (parsed.app !== 'stcp-ao-vivo' || !parsed.data) throw new Error('Ficheiro inválido');
    for (const k of BACKUP_KEYS) if (parsed.data[k]) localStorage.setItem(k, JSON.stringify(parsed.data[k]));
    await Promise.all([useSettings.persist.rehydrate(), useFavorites.persist.rehydrate(), usePlaces.persist.rehydrate(), useRecents.persist.rehydrate(), useAlertPrefs.persist.rehydrate()]);
    toast({ title: 'Backup importado', body: 'Favoritos, locais e definições restaurados.', tone: 'success' });
  } catch (e) {
    toast({ title: 'Não foi possível importar', body: (e as Error).message });
  }
}

export default function SettingsPage() {
  const s = useSettings();
  const favs = useFavorites();
  const recents = useRecents();
  const { places, remove: removePlace } = usePlaces();
  const { data: stops } = useStops();
  const setSnap = useUi((x) => x.setSnap);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => setSnap('full'), [setSnap]);

  const home = places.find((p) => p.id === 'home');
  const work = places.find((p) => p.id === 'work');
  const others = places.filter((p) => p.kind === 'other');

  return (
    <div className="pb-12">
      <div data-sheet-drag className="flex items-center gap-1 px-3 pt-1">
        <BackButton />
        <h1 className="text-[22px] font-bold">Definições</h1>
      </div>

      <SectionTitle>Aparência</SectionTitle>
      <div className={card}>
        <Row title="Tema">
          <Segmented<Theme>
            label="Tema"
            value={s.theme}
            onChange={(theme) => s.set({ theme })}
            options={[
              { id: 'auto', label: <><Monitor size={15} /> Auto</> },
              { id: 'light', label: <><Sun size={15} /> Claro</> },
              { id: 'dark', label: <><Moon size={15} /> Escuro</> },
            ]}
          />
        </Row>
        <Row title="Cor de destaque" sub={ACCENTS[s.accent].label}>
          <div className="flex flex-wrap gap-2.5">
            {(Object.keys(ACCENTS) as Accent[]).map((a) => (
              <button
                key={a}
                aria-label={ACCENTS[a].label}
                aria-pressed={s.accent === a}
                onClick={() => s.set({ accent: a })}
                className={clsx('h-9 w-9 rounded-full ring-offset-2 ring-offset-[var(--surface)] transition', s.accent === a && 'ring-2 ring-fg')}
                style={{ background: ACCENTS[a].light }}
              />
            ))}
          </div>
        </Row>
        <Row title="Tamanho do texto">
          <Segmented<TextSize>
            label="Tamanho do texto"
            value={s.textSize}
            onChange={(textSize) => s.set({ textSize })}
            options={[
              { id: 'sm', label: <span className="text-[12px]">A</span> },
              { id: 'md', label: <span className="text-[14px]">A</span> },
              { id: 'lg', label: <span className="text-[16px]">A</span> },
              { id: 'xl', label: <span className="text-[18px]">A</span> },
            ]}
          />
        </Row>
        <Row title="Mostrar tempos como">
          <Segmented
            label="Formato dos tempos"
            value={s.timeFormat}
            onChange={(timeFormat) => s.set({ timeFormat })}
            options={[
              { id: 'relative', label: 'Em 5 min' },
              { id: 'clock', label: 'Às 14:32' },
            ]}
          />
        </Row>
        <Switch title="Alto contraste" sub="Texto e contornos mais fortes" on={s.highContrast} onChange={(highContrast) => s.set({ highContrast })} />
      </div>

      <SectionTitle>Comportamento</SectionTitle>
      <div className={card}>
        <Row title="Ao abrir a app">
          <Segmented<StartScreen>
            label="Ecrã inicial"
            value={s.startScreen}
            onChange={(startScreen) => s.set({ startScreen })}
            options={[
              { id: 'nearby', label: 'Perto de mim' },
              { id: 'favorites', label: 'Favoritas' },
              { id: 'map', label: 'Mapa' },
            ]}
          />
        </Row>
        <Row title="Atualizar tempo real a cada" sub={`${s.refreshSec} s`}>
          <Segmented
            label="Intervalo de atualização"
            value={s.refreshSec}
            onChange={(refreshSec) => s.set({ refreshSec })}
            options={[10, 20, 30, 60].map((n) => ({ id: n, label: `${n} s` }))}
          />
        </Row>
        <Row title="Raio das paragens próximas" sub={`${s.nearbyRadius} m`}>
          <input
            type="range"
            min={200}
            max={1500}
            step={100}
            value={s.nearbyRadius}
            onChange={(e) => s.set({ nearbyRadius: +e.target.value })}
            className="w-full accent-[var(--accent)]"
            aria-label="Raio das paragens próximas"
          />
        </Row>
        <Switch title="Esconder linhas da madrugada" sub="Linhas 1M a 13M nas listas e pesquisa" on={s.hideNight} onChange={(hideNight) => s.set({ hideNight })} />
        <Switch title="Paragens no mapa" on={s.showStopsOnMap} onChange={(showStopsOnMap) => s.set({ showStopsOnMap })} />
        <Switch title="Autocarros no mapa" sub="Posição GPS em tempo real" on={s.showAllBuses} onChange={(showAllBuses) => s.set({ showAllBuses })} />
        <Switch title="Metro no mapa" sub="Posição estimada pelo horário" on={s.showMetro} onChange={(showMetro) => s.set({ showMetro })} />
      </div>

      <SectionTitle>Locais guardados</SectionTitle>
      <div className={card}>
        {[
          { id: 'home', p: home, icon: <HomeIcon size={18} />, label: 'Casa' },
          { id: 'work', p: work, icon: <Briefcase size={18} />, label: 'Trabalho' },
          ...others.map((p) => ({ id: p.id, p, icon: <MapPin size={18} />, label: p.label })),
        ].map(({ id, p, icon, label }) => (
          <div key={id} className="flex items-center gap-3 px-4 py-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent">{icon}</span>
            <Link to={`/place/${id}`} className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-medium">{label}</span>
              <span className="block truncate text-[12.5px] text-muted">{p?.address ?? 'Toque para definir'}</span>
            </Link>
            {p ? (
              <button aria-label={`Remover ${label}`} onClick={() => removePlace(id)} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface-2">
                <Trash2 size={16} />
              </button>
            ) : (
              <ChevronRight size={18} className="text-faint" />
            )}
          </div>
        ))}
        <Link to="/place/other" className="flex items-center gap-3 px-4 py-3 text-[14.5px] font-medium text-accent">
          <Plus size={18} /> Adicionar local
        </Link>
      </div>

      <SectionTitle>Backup</SectionTitle>
      <div className={card}>
        <div className="flex justify-between px-4 py-3 text-[14px]">
          <span>
            {favs.stops.length} paragens · {favs.lines.length} linhas favoritas · {places.length} locais
          </span>
        </div>
        <button className="flex w-full items-center gap-2 px-4 py-3 text-left text-[14.5px] font-medium" onClick={exportBackup}>
          <Download size={17} /> Exportar favoritos e definições
        </button>
        <button className="flex w-full items-center gap-2 px-4 py-3 text-left text-[14.5px] font-medium" onClick={() => fileRef.current?.click()}>
          <Upload size={17} /> Importar backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importBackup(f);
            e.target.value = '';
          }}
        />
        <button className="flex w-full items-center gap-2 px-4 py-3 text-left text-[14.5px] text-late" onClick={() => recents.clear()}>
          <Trash2 size={16} /> Limpar pesquisas recentes
        </button>
        <button
          className="flex w-full items-center gap-2 px-4 py-3 text-left text-[14.5px] text-muted"
          onClick={() => {
            s.set({ ...DEFAULT_SETTINGS });
            toast({ title: 'Definições repostas' });
          }}
        >
          <RotateCcw size={16} /> Repor definições
        </button>
      </div>

      <SectionTitle>Sobre os dados</SectionTitle>
      <div className="mx-4 space-y-3 rounded-2xl border border-line p-4 text-sm text-muted">
        <p className="flex items-start gap-2">
          <Database size={16} className="mt-0.5 shrink-0" />
          <span>
            Horários oficiais (GTFS, Dados Abertos do Porto):
            {(stops?.meta.feeds ?? []).map((f) => (
              <span key={f.agency} className="block">
                {f.agency === 'stcp' ? 'STCP' : 'Metro do Porto'}: válido de {fmtYmd(f.start)} a {fmtYmd(f.end)}
              </span>
            ))}
            Atualizado em {stops ? new Date(stops.meta.generatedAt).toLocaleDateString('pt-PT') : '—'}.
          </span>
        </p>
        <p>
          Tempo real STCP: API pública da STCP e plataforma urbana do Porto Digital (GPS). O Metro não publica tempo real: a posição é estimada pelo horário. Avisos:
          alterações de serviço publicadas pela STCP. Moradas: Pelias Porto Digital. Mapa: OpenFreeMap / © OpenStreetMap.
        </p>
        <p>Projeto não oficial, sem afiliação à STCP ou ao Metro do Porto. Os tempos são indicativos.</p>
        <a href="https://github.com/FabioFaria02/stcp-realtime" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-accent">
          <Code2 size={16} /> Código no GitHub
        </a>
      </div>
    </div>
  );
}
