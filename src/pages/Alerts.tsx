import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ExternalLink, TriangleAlert, SlidersHorizontal, Star } from 'lucide-react';
import { useAlertDetail, useServiceAlerts, useVisibleAlerts } from '../api/alerts';
import { useAlertPrefs, type AlertsHomeMode } from '../stores/alertPrefs';
import { ALERT_CATEGORY_LABEL, type AlertCategory } from '../domain/alerts';
import { useFavorites } from '../stores/favorites';
import { useRoutes, useStops } from '../data/static';
import { useUi } from '../stores/ui';
import { AlertCard } from '../components/AlertCard';
import { BackButton, Banner, Chip, Empty, IconButton, SectionTitle, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';

export function AlertsPage() {
  const { data, all, isLoading, isError } = useVisibleAlerts();
  const prefs = useAlertPrefs();
  const favLines = useFavorites((s) => s.lines);
  const favStops = useFavorites((s) => s.stops);
  const { data: routes } = useRoutes();
  const { data: stops } = useStops();
  const [mine, setMine] = useState(false);
  const [cat, setCat] = useState<AlertCategory | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const setSnap = useUi((s) => s.setSnap);
  useEffect(() => setSnap('full'), [setSnap]);

  const myShorts = useMemo(() => {
    const ids = new Set([...favLines, ...favStops.flatMap((s) => stops?.byId.get(s)?.routes ?? [])]);
    return new Set([...ids].map((id) => routes?.byId.get(id)?.short).filter((x): x is string => !!x));
  }, [favLines, favStops, stops, routes]);
  const list = (data ?? []).filter((a) => (!mine || a.lines.some((l) => myShorts.has(l))) && (!cat || a.category === cat));
  const hiddenList = (all ?? []).filter((a) => prefs.hidden.includes(a.id));
  const cats = [...new Set((data ?? []).map((a) => a.category))];
  const filteredOut = (all?.length ?? 0) - (data?.length ?? 0) - hiddenList.length;

  return (
    <div className="pb-8">
      <div data-sheet-drag className="sticky top-0 z-10 bg-surface px-3 pt-1 pb-2">
        <div className="flex items-center gap-1">
          <BackButton />
          <h1 className="flex-1 text-[22px] font-bold">Avisos da STCP</h1>
          <IconButton label="Preferências dos avisos" aria-expanded={showPrefs} className={showPrefs ? 'bg-surface-2' : ''} onClick={() => setShowPrefs(!showPrefs)}>
            <SlidersHorizontal size={19} />
          </IconButton>
        </div>
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-1" data-no-drag>
          {myShorts.size > 0 && (
            <Chip active={mine} onClick={() => setMine(!mine)}>
              <Star size={14} /> As minhas linhas
            </Chip>
          )}
          {cats.map((c) => (
            <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? null : c)}>
              {ALERT_CATEGORY_LABEL[c]}
            </Chip>
          ))}
        </div>
      </div>

      {showPrefs && (
        <div className="mx-3 mb-2 divide-y divide-line rounded-2xl border border-line">
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
            <span>
              <span className="block font-medium">Esconder "regresso ao normal"</span>
              <span className="block text-[12px] text-muted">Avisos de fim de obras e reposição de percursos</span>
            </span>
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={prefs.hideResolved} onChange={(e) => prefs.set({ hideResolved: e.target.checked })} />
          </label>
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
            <span className="font-medium">Esconder avisos com mais de</span>
            <select
              value={prefs.maxAgeDays}
              onChange={(e) => prefs.set({ maxAgeDays: +e.target.value })}
              className="h-9 rounded-xl border border-line bg-surface-2 px-2 text-[14px]"
            >
              <option value={30}>1 mês</option>
              <option value={90}>3 meses</option>
              <option value={180}>6 meses</option>
              <option value={0}>Nunca</option>
            </select>
          </label>
          <div className="px-4 py-3 text-[14px]">
            <span className="block font-medium">Tipos de aviso a mostrar</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(Object.keys(ALERT_CATEGORY_LABEL) as AlertCategory[])
                .filter((c) => c !== 'normal')
                .map((c) => (
                  <Chip key={c} active={!prefs.hiddenCategories.includes(c)} onClick={() => prefs.toggleCategory(c)} className="!h-8 !text-[13px]">
                    {ALERT_CATEGORY_LABEL[c]}
                  </Chip>
                ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
            <span className="font-medium">No ecrã inicial mostrar</span>
            <select
              value={prefs.homeMode}
              onChange={(e) => prefs.set({ homeMode: e.target.value as AlertsHomeMode })}
              className="h-9 rounded-xl border border-line bg-surface-2 px-2 text-[14px]"
            >
              <option value="mine">Só das minhas linhas</option>
              <option value="all">Todos</option>
              <option value="off">Nenhum</option>
            </select>
          </label>
        </div>
      )}

      {isLoading ? (
        <SkeletonRows n={6} />
      ) : isError ? (
        <Banner tone="error">Não foi possível obter os avisos da STCP.</Banner>
      ) : list.length ? (
        <div className="divide-y divide-line">
          {list.map((a) => (
            <AlertCard key={a.id} a={a} />
          ))}
        </div>
      ) : (
        <Empty icon={<TriangleAlert />} title="Sem avisos">
          {mine ? 'Nenhuma alteração afeta as suas linhas.' : 'Não há alterações de serviço a mostrar.'}
        </Empty>
      )}

      {(filteredOut > 0 || hiddenList.length > 0) && (
        <p className="px-5 pt-4 text-center text-[12.5px] text-muted">
          {filteredOut > 0 && <>{filteredOut} avisos escondidos pelas preferências. </>}
          {hiddenList.length > 0 && (
            <button className="font-semibold text-accent" onClick={() => setShowHidden(!showHidden)}>
              {showHidden ? 'Esconder ocultados' : `Ver ${hiddenList.length} ocultados`}
            </button>
          )}
        </p>
      )}
      {showHidden && hiddenList.length > 0 && (
        <>
          <SectionTitle
            action={
              <button className="text-[13px] font-semibold text-accent" onClick={prefs.unhideAll}>
                Mostrar todos
              </button>
            }
          >
            Ocultados
          </SectionTitle>
          <div className="divide-y divide-line opacity-70">
            {hiddenList.map((a) => (
              <AlertCard key={a.id} a={a} hidden />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function AlertDetailPage() {
  const { id = '' } = useParams();
  const { data: list } = useServiceAlerts();
  const { data, isLoading, isError } = useAlertDetail(id);
  const { data: routes } = useRoutes();
  const a = list?.find((x) => x.id === id);
  const setSnap = useUi((s) => s.setSnap);
  useEffect(() => setSnap('full'), [setSnap]);
  const heading = (t: string) => /^[A-ZÀ-Ý\s/()-]{3,25}$/.test(t);

  return (
    <div className="pb-10">
      <div data-sheet-drag className="flex items-center gap-1 px-3 pt-1">
        <BackButton fallback="/alerts" />
        <span className="text-[13px] font-semibold text-muted">Aviso</span>
      </div>
      <div className="px-5 pt-1">
        <h1 className="text-[20px] leading-tight font-bold">{a?.title ?? data?.title ?? 'Alteração de serviço'}</h1>
        {a?.date && <p className="mt-1 text-[13px] text-muted">{a.date}</p>}
        {a && a.lines.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {a.lines.map((l) => (
              <LineBadge key={l} route={routes?.byShort.get(l)} short={l} size="sm" />
            ))}
          </div>
        )}
        {isLoading ? (
          <SkeletonRows n={3} />
        ) : isError ? (
          <p className="mt-4 text-sm text-muted">Não foi possível carregar o detalhe.</p>
        ) : (
          <div className="mt-4 space-y-2 text-[15px] leading-relaxed">
            {data?.paragraphs.map((p, i) =>
              heading(p) ? (
                <h2 key={i} className="pt-2 text-[13px] font-bold tracking-wide text-accent uppercase">
                  {p}
                </h2>
              ) : (
                <p key={i}>{p}</p>
              ),
            )}
            {data?.images.map((src) => <img key={src} src={src} alt="Mapa da alteração" className="mt-2 w-full rounded-2xl border border-line" loading="lazy" />)}
          </div>
        )}
        <a
          href={data?.url ?? a?.url ?? 'https://stcp.pt/pt/alteracoes-de-servico'}
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent"
        >
          Ver no site da STCP <ExternalLink size={14} />
        </a>
      </div>
    </div>
  );
}
