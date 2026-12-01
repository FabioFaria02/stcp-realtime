import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { SearchResults } from '../components/SearchResults';
import { BackButton } from '../components/ui/Bits';
import { useRecents } from '../stores/recents';
import { useUi } from '../stores/ui';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const navigate = useNavigate();
  const push = useRecents((s) => s.push);
  const input = useRef<HTMLInputElement>(null);
  const setSnap = useUi((s) => s.setSnap);

  useEffect(() => {
    setSnap('full');
    input.current?.focus();
  }, [setSnap]);

  useEffect(() => {
    const t = setTimeout(() => setParams(q ? { q } : {}, { replace: true }), 300);
    return () => clearTimeout(t);
  }, [q, setParams]);

  return (
    <div>
      <div data-sheet-drag className="sticky top-0 z-10 flex items-center gap-1 bg-surface px-3 pt-1 pb-2">
        <BackButton />
        <label className="flex h-12 flex-1 items-center gap-2 rounded-2xl bg-surface-2 px-3">
          <Search size={19} className="text-muted" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Paragem, linha ou morada"
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-faint"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Pesquisar"
          />
          {q && (
            <button aria-label="Limpar pesquisa" onClick={() => setQ('')} className="grid h-8 w-8 place-items-center rounded-full text-muted">
              <X size={18} />
            </button>
          )}
        </label>
      </div>
      <SearchResults
        query={q}
        handlers={{
          onStop: (s) => {
            push({ kind: 'stop', id: s.id });
            navigate(`/stop/${encodeURIComponent(s.id)}`);
          },
          onLine: (r) => {
            push({ kind: 'line', id: r.id });
            navigate(`/line/${encodeURIComponent(r.id)}`);
          },
          onPlace: (p) => {
            push({ kind: 'place', label: p.label, sub: p.sub, lat: p.lat, lon: p.lon });
            navigate(`/plan?to=${p.lat.toFixed(6)},${p.lon.toFixed(6)}&toLabel=${encodeURIComponent(p.label)}`);
          },
        }}
      />
    </div>
  );
}
