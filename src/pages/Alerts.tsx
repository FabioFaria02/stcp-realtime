import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ExternalLink, TriangleAlert } from 'lucide-react';
import { useAlertDetail, useServiceAlerts } from '../api/alerts';
import { useFavorites } from '../stores/favorites';
import { useRoutes, useStops } from '../data/static';
import { useUi } from '../stores/ui';
import { AlertCard } from '../components/AlertCard';
import { BackButton, Banner, Chip, Empty, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';

export function AlertsPage() {
  const { data, isLoading, isError } = useServiceAlerts();
  const favLines = useFavorites((s) => s.lines);
  const favStops = useFavorites((s) => s.stops);
  const { data: routes } = useRoutes();
  const { data: stops } = useStops();
  const [mine, setMine] = useState(false);
  const setSnap = useUi((s) => s.setSnap);
  useEffect(() => setSnap('full'), [setSnap]);

  const myShorts = useMemo(() => {
    const ids = new Set([...favLines, ...favStops.flatMap((s) => stops?.byId.get(s)?.routes ?? [])]);
    return new Set([...ids].map((id) => routes?.byId.get(id)?.short).filter((x): x is string => !!x));
  }, [favLines, favStops, stops, routes]);
  const list = (data ?? []).filter((a) => !mine || a.lines.some((l) => myShorts.has(l)));

  return (
    <div className="pb-8">
      <div data-sheet-drag className="sticky top-0 z-10 bg-surface px-3 pt-1 pb-2">
        <div className="flex items-center gap-1">
          <BackButton />
          <h1 className="text-[22px] font-bold">Avisos da STCP</h1>
        </div>
        {myShorts.size > 0 && (
          <div className="mt-2 flex gap-2 px-1" data-no-drag>
            <Chip active={!mine} onClick={() => setMine(false)}>
              Todos
            </Chip>
            <Chip active={mine} onClick={() => setMine(true)}>
              As minhas linhas
            </Chip>
          </div>
        )}
      </div>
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
          {mine ? 'Nenhuma alteração afeta as suas linhas.' : 'Não há alterações de serviço publicadas.'}
        </Empty>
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
