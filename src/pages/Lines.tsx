import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Star, Moon } from 'lucide-react';
import { useRoutes } from '../data/static';
import { searchRoutes } from '../data/search';
import { useFavorites } from '../stores/favorites';
import { useUi } from '../stores/ui';
import { useSettings } from '../stores/settings';
import { BackButton, SectionTitle, SkeletonRows } from '../components/ui/Bits';
import { LineBadge } from '../components/ui/LineBadge';
import type { RouteRec } from '../data/types';

function LineItem({ r }: { r: RouteRec }) {
  const fav = useFavorites((s) => s.lines.includes(r.id));
  return (
    <Link to={`/line/${r.id}`} className="flex min-h-[56px] items-center gap-3 px-4 py-2 transition hover:bg-surface-2">
      <LineBadge route={r} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{r.long}</span>
      </span>
      {fav && <Star size={16} className="fill-amber-400 text-amber-400" />}
    </Link>
  );
}

export default function LinesPage() {
  const { data: routes } = useRoutes();
  const [q, setQ] = useState('');
  const favs = useFavorites((s) => s.lines);
  const setSnap = useUi((s) => s.setSnap);
  useEffect(() => setSnap('full'), [setSnap]);

  const list = useMemo(() => (routes ? (q ? searchRoutes(routes.list, q) : routes.list) : []), [routes, q]);
  if (!routes) return <SkeletonRows n={8} />;
  const day = list.filter((r) => !r.night && r.agency === 'stcp');
  const hideNight = useSettings((s) => s.hideNight);
  const night = hideNight ? [] : list.filter((r) => r.night && r.agency === 'stcp');
  const metro = list.filter((r) => r.agency === 'metro');
  const favList = q ? [] : favs.map((id) => routes.byId.get(id)).filter((r) => !!r);

  return (
    <div className="pb-8">
      <div data-sheet-drag className="sticky top-0 z-10 bg-surface px-3 pt-1 pb-2">
        <div className="flex items-center gap-1">
          <BackButton />
          <h1 className="text-[22px] font-bold">Linhas</h1>
          <span className="ml-auto pr-2 text-sm text-muted">{routes.list.length}</span>
        </div>
        <label className="mt-2 flex h-11 items-center gap-2 rounded-2xl bg-surface-2 px-3">
          <Search size={18} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Número ou destino" className="h-full flex-1 bg-transparent outline-none placeholder:text-faint" aria-label="Filtrar linhas" />
        </label>
      </div>
      {favList.length > 0 && (
        <>
          <SectionTitle>Favoritas</SectionTitle>
          {favList.map((r) => (
            <LineItem key={r.id} r={r} />
          ))}
        </>
      )}
      {day.length > 0 && <SectionTitle>Diurnas</SectionTitle>}
      {day.map((r) => (
        <LineItem key={r.id} r={r} />
      ))}
      {metro.length > 0 && <SectionTitle>Metro do Porto</SectionTitle>}
      {metro.map((r) => (
        <LineItem key={r.id} r={r} />
      ))}
      {night.length > 0 && (
        <SectionTitle>
          <span className="inline-flex items-center gap-1.5">
            <Moon size={13} /> Madrugada
          </span>
        </SectionTitle>
      )}
      {night.map((r) => (
        <LineItem key={r.id} r={r} />
      ))}
    </div>
  );
}
