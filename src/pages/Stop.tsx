import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Share2, Star, CalendarClock, AlertTriangle, Navigation, Pencil, ListOrdered, Rows3 } from 'lucide-react';
import clsx from 'clsx';
import { useRoutes, useShapes, useStops } from '../data/static';
import { useStopDepartures } from '../hooks/useStopDepartures';
import { useNow } from '../hooks/useNow';
import { useMapOverlay } from '../hooks/useMapOverlay';
import { useMapStore } from '../stores/map';
import { useFavorites } from '../stores/favorites';
import { useRecents } from '../stores/recents';
import { useUi } from '../stores/ui';
import { DepartureRow, GroupedDepartureRow } from '../components/DepartureRow';
import { groupByLine } from '../domain/departures';
import { useSettings } from '../stores/settings';
import { BackButton, Banner, Chip, Empty, IconButton, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';
import { towardsLabel } from '../components/StopCard';
import { ago } from '../domain/format';
import { alertsForLines, useVisibleAlerts } from '../api/alerts';
import { AlertsStrip } from '../components/AlertsStrip';

export function StopPage() {
  const { id = '' } = useParams();
  const stopId = decodeURIComponent(id).toUpperCase();
  const { data: stops, isLoading } = useStops();
  const { data: routes } = useRoutes();
  const { data: shapes } = useShapes();
  const stop = stops?.byId.get(stopId);
  const now = useNow(10_000);
  const [filter, setFilter] = useState<string | null>(null);
  const { departures, realtime, estimated, loading } = useStopDepartures(stopId, { horizonMin: 180 });
  const fav = useFavorites((s) => s.stops.includes(stopId));
  const custom = useFavorites((s) => s.names[stopId]);
  const rename = useFavorites((s) => s.rename);
  const { data: serviceAlerts } = useVisibleAlerts();
  const toggleFav = useFavorites((s) => s.toggleStop);
  const pushRecent = useRecents((s) => s.push);
  const setSnap = useUi((s) => s.setSnap);
  const stopView = useSettings((s) => s.stopView);
  const setSettings = useSettings((s) => s.set);

  useEffect(() => {
    setSnap('half');
    if (stop) pushRecent({ kind: 'stop', id: stop.id });
  }, [stop, setSnap, pushRecent]);

  useEffect(() => {
    if (stop) useMapStore.getState().fly(stop.lat, stop.lon, 16.5);
  }, [stop]);

  const stopRoutes = useMemo(() => (stop && routes ? stop.routes.map((r) => routes.byId.get(r)).filter((r) => !!r) : []), [stop, routes]);

  useMapOverlay(
    (set) => {
      if (!stop) return;
      const shownRoutes = filter ? stopRoutes.filter((r) => r.short === filter) : stopRoutes;
      set({
        stops: [{ id: stop.id, lat: stop.lat, lon: stop.lon, color: '#E73324', big: true }],
        shapes: shapes
          ? shownRoutes.flatMap((r) =>
              r.dirs
                .filter((d) => d.stops.includes(stop.id))
                .map((d) => ({
                  id: `${r.id}-${d.dir}`,
                  coords: (shapes.get(d.shape) ?? []).map(([la, lo]) => [lo, la] as [number, number]),
                  color: r.color,
                  width: 3.5,
                  faded: !filter,
                })),
            )
          : [],
        vehicles: { routes: shownRoutes.map((r) => r.id) },
      });
    },
    [stop, stopRoutes, shapes, filter],
  );

  const shown = filter ? departures.filter((d) => d.short === filter) : departures;
  const stopAlerts = alertsForLines(serviceAlerts, stopRoutes.map((r) => r.short));
  const isMetro = stop?.agency === 'metro';

  if (isLoading) return <SkeletonRows n={6} />;
  if (!stop)
    return (
      <div>
        <div className="px-3 pt-1">
          <BackButton />
        </div>
        <Empty icon={<AlertTriangle />} title="Paragem não encontrada">
          O código “{stopId}” não existe na rede atual da STCP.
        </Empty>
      </div>
    );

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: `${stop.name} · STCP`, url });
      else await navigator.clipboard.writeText(url);
    } catch {
      /* cancelado */
    }
  };

  return (
    <div className="pb-8">
      <header data-sheet-drag className="flex items-start gap-1 px-3 pt-1">
        <BackButton />
        <div className="min-w-0 flex-1 pt-1.5">
          <h1 className="text-[22px] leading-tight font-bold tracking-tight">
            {custom ?? stop.name}
            {fav && (
              <button
                aria-label="Dar um nome a esta paragem"
                className="ml-1.5 inline-grid h-7 w-7 place-items-center rounded-full align-middle text-faint hover:bg-surface-2"
                onClick={() => {
                  const n = window.prompt('Nome para esta paragem (deixe vazio para repor):', custom ?? '');
                  if (n !== null) rename(stop.id, n);
                }}
              >
                <Pencil size={14} />
              </button>
            )}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {custom && <>{stop.name} · </>}
            <span className={isMetro ? 'rounded-md bg-blue-900 px-1.5 py-0.5 font-semibold text-white' : 'rounded-md bg-surface-2 px-1.5 py-0.5 font-semibold text-fg'}>
              {isMetro ? 'Metro do Porto' : stop.id}
            </span>
            {stop.towards.length > 0 && <> · {towardsLabel(stop)}</>}
          </p>
        </div>
        <IconButton label={fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} aria-pressed={fav} onClick={() => toggleFav(stop.id)}>
          <Star size={22} className={clsx(fav ? 'fill-amber-400 text-amber-400' : 'text-muted')} />
        </IconButton>
        <IconButton label="Partilhar paragem" onClick={share}>
          <Share2 size={20} className="text-muted" />
        </IconButton>
      </header>

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-3 pb-2" data-no-drag>
        <Chip active={!filter} onClick={() => setFilter(null)}>
          Todas
        </Chip>
        {stopRoutes.map((r) => (
          <Chip key={r.id} active={filter === r.short} onClick={() => setFilter(filter === r.short ? null : r.short)} className="!pl-1.5">
            <LineBadge route={r} size="sm" className="!h-6" />
          </Chip>
        ))}
      </div>

      <div className="flex items-center justify-between px-5 pt-1 pb-1 text-[12px] text-muted">
        <span>
          {isMetro ? (
            'Horários do Metro (sem tempo real público)'
          ) : realtime.isError ? (
            <span className="text-warn">Tempo real indisponível · horário programado</span>
          ) : realtime.data ? (
            <>Atualizado {ago(new Date(realtime.dataUpdatedAt).toISOString(), now)}</>
          ) : (
            'A obter tempo real…'
          )}
        </span>
        <span className="flex gap-3">
          <button
            className="inline-flex items-center gap-1 font-semibold text-muted"
            onClick={() => setSettings({ stopView: stopView === 'grouped' ? 'list' : 'grouped' })}
            aria-label={stopView === 'grouped' ? 'Ver lista por hora' : 'Agrupar por linha'}
          >
            {stopView === 'grouped' ? <ListOrdered size={13} /> : <Rows3 size={13} />}
            {stopView === 'grouped' ? 'Por hora' : 'Por linha'}
          </button>
          <Link to={`/plan?from=${stop.lat},${stop.lon}&fromLabel=${encodeURIComponent(stop.name)}`} className="inline-flex items-center gap-1 font-semibold text-accent">
            <Navigation size={13} /> Ir daqui
          </Link>
        </span>
      </div>

      <AlertsStrip alerts={stopAlerts} />

      {estimated && (
        <Banner tone="info">
          <CalendarClock size={15} className="mr-1.5 inline -mt-0.5" />
          O horário oficial publicado expirou: as partidas programadas são estimadas a partir do último horário conhecido.
        </Banner>
      )}

      {loading && !shown.length ? (
        <SkeletonRows n={5} />
      ) : shown.length ? (
        stopView === 'grouped' ? (
          <div className="divide-y divide-line">
            {groupByLine(shown).map((g) => (
              <GroupedDepartureRow key={g.key} first={g.first} next={g.next} now={now} stopId={stop.id} />
            ))}
          </div>
        ) : (
          <div className="divide-y divide-line">
            {shown.slice(0, 40).map((d) => (
              <DepartureRow key={d.id} d={d} now={now} stopId={stop.id} />
            ))}
          </div>
        )
      ) : (
        <Empty icon={<CalendarClock />} title="Sem partidas nas próximas 3 horas">
          {filter ? 'Experimente mostrar todas as linhas.' : 'Consulte o horário completo na página de cada linha.'}
        </Empty>
      )}

      {stopRoutes.length > 0 && (
        <div className="px-4 pt-6">
          <h2 className="pb-2 text-[13px] font-semibold tracking-wide text-muted uppercase">Linhas nesta paragem</h2>
          <div className="space-y-1">
            {stopRoutes.map((r) => (
              <Link key={r.id} to={`/line/${r.id}?stop=${stop.id}`} className="flex items-center gap-3 rounded-2xl px-1 py-2 hover:bg-surface-2">
                <LineBadge route={r} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.long}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
