import { Link } from 'react-router-dom';
import { Home as HomeIcon, Briefcase, Footprints, ChevronRight } from 'lucide-react';
import { usePlaces, type SavedPlace } from '../stores/places';
import { useGeo } from '../hooks/useGeolocation';
import { useNow } from '../hooks/useNow';
import { useServiceDay } from '../hooks/useServiceDay';
import { usePlanner } from '../planner/usePlanner';
import { useRoutes } from '../data/static';
import { lisbonClock, serviceSecondsToDate } from '../domain/serviceDay';
import { fastDistance } from '../domain/geo';
import { clock, relativeLabel } from '../domain/format';
import { LineBadge } from './ui/LineBadge';

/** Escolhe o destino mais provável: se está em casa → trabalho; no trabalho → casa; senão pela hora do dia. */
export function pickDestination(places: SavedPlace[], lat: number, lon: number, hour: number): SavedPlace | null {
  const home = places.find((p) => p.id === 'home');
  const work = places.find((p) => p.id === 'work');
  const near = (p?: SavedPlace) => !!p && fastDistance(lat, lon, p.lat, p.lon) < 400;
  if (near(home)) return work ?? null;
  if (near(work)) return home ?? null;
  if (home && work) return hour < 13 ? work : home;
  return home ?? work ?? null;
}

/** "A caminho de casa/trabalho": melhor percurso a partir da localização actual, calculado em direto. */
export function CommuteCard() {
  const places = usePlaces((s) => s.places);
  const geo = useGeo();
  const now = useNow(30_000);
  const day = useServiceDay();
  const { data: routes } = useRoutes();
  const clockNow = lisbonClock(new Date(now));
  const hasGeo = geo.status === 'ok' && geo.lat != null && geo.lon != null;
  const dest = hasGeo ? pickDestination(places, geo.lat!, geo.lon!, Math.floor(clockNow.sec / 3600)) : null;
  const far = dest && hasGeo && fastDistance(geo.lat!, geo.lon!, dest.lat, dest.lon) > 500;
  const { res, loading } = usePlanner({
    from: far ? { lat: +geo.lat!.toFixed(4), lon: +geo.lon!.toFixed(4), name: 'A minha localização' } : null,
    to: far ? { lat: dest!.lat, lon: dest!.lon, name: dest!.label } : null,
    ymd: clockNow.ymd,
    dep: Math.floor(clockNow.sec / 60) * 60,
    dayType: day?.today.dayType,
  });
  if (!dest || !far) return null;
  const it = res?.itineraries[0];
  const Icon = dest.kind === 'home' ? HomeIcon : dest.kind === 'work' ? Briefcase : HomeIcon;
  const href = `/plan?from=${geo.lat!.toFixed(6)},${geo.lon!.toFixed(6)}&fromLabel=${encodeURIComponent('A minha localização')}&to=${dest.lat},${dest.lon}&toLabel=${encodeURIComponent(dest.label)}`;
  const leave = it ? serviceSecondsToDate(clockNow.ymd, it.start) : null;
  const rel = leave ? relativeLabel(leave, now) : null;

  return (
    <Link to={href} className="mx-3 mt-3 flex items-center gap-3 rounded-3xl border border-line bg-gradient-to-br from-accent-soft to-transparent p-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent text-white">
        <Icon size={21} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold tracking-wide text-muted uppercase">Ir para {dest.label}</span>
        {it && leave ? (
          <>
            <span className="block text-[16px] font-bold">
              {rel!.unit ? `Sair em ${rel!.value} min` : rel!.value === 'Agora' ? 'Sair agora' : `Sair às ${rel!.value}`}
              <span className="font-medium text-muted"> · chega {clock(serviceSecondsToDate(clockNow.ymd, it.end))}</span>
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-1">
              {it.legs.map((l, i) =>
                l.kind === 'walk' ? (
                  <span key={i} className="inline-flex items-center text-[12px] text-muted">
                    <Footprints size={14} />
                    {Math.max(1, Math.round((l.end - l.start) / 60))}
                  </span>
                ) : (
                  <LineBadge key={i} route={routes?.byId.get(l.route)} short={l.route} size="sm" className="!h-5 !min-w-7 !text-[11px]" />
                ),
              )}
            </span>
          </>
        ) : (
          <span className="block text-[14px] text-muted">{loading ? 'A calcular o melhor percurso…' : 'Sem percurso nas próximas horas'}</span>
        )}
      </span>
      <ChevronRight size={18} className="text-faint" />
    </Link>
  );
}
