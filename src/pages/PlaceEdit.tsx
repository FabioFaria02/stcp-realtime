import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MapPinned, Search } from 'lucide-react';
import { SearchResults } from '../components/SearchResults';
import { BackButton } from '../components/ui/Bits';
import { usePlaces, PLACE_LABEL, type PlaceKind } from '../stores/places';
import { useMapStore } from '../stores/map';
import { useUi } from '../stores/ui';
import { useGeo } from '../hooks/useGeolocation';
import { reverseGeocode } from '../api/geocode';
import { toast } from '../stores/toasts';

/** Definir Casa, Trabalho ou outro local guardado. */
export default function PlaceEditPage() {
  const { kind: param = 'home' } = useParams();
  const { places, save } = usePlaces();
  const existing = places.find((p) => p.id === param);
  const kind: PlaceKind = param === 'home' || param === 'work' ? param : 'other';
  const [label, setLabel] = useState(existing?.label ?? (kind === 'other' ? '' : PLACE_LABEL[kind]));
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const geo = useGeo();
  const setSnap = useUi((s) => s.setSnap);
  useEffect(() => setSnap('full'), [setSnap]);
  useEffect(() => () => useMapStore.getState().set({ pick: null }), []);

  const done = (p: { lat: number; lon: number; address: string }) => {
    const finalLabel = label.trim() || (kind === 'other' ? p.address : PLACE_LABEL[kind]);
    save({ id: existing?.id ?? (kind === 'other' ? undefined : kind), kind, label: finalLabel, ...p });
    toast({ title: `${finalLabel} guardado`, body: p.address, tone: 'success' });
    useMapStore.getState().set({ pick: null });
    navigate(-1);
  };

  const title = existing ? `Editar ${existing.label}` : kind === 'other' ? 'Novo local' : `Definir ${PLACE_LABEL[kind]}`;

  return (
    <div className="pb-8">
      <div data-sheet-drag className="sticky top-0 z-10 bg-surface px-3 pt-1 pb-2">
        <div className="flex items-center gap-1">
          <BackButton />
          <h1 className="text-[20px] font-bold">{title}</h1>
        </div>
        {kind === 'other' && (
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Nome (ex.: Ginásio, Faculdade)"
            className="mt-2 h-11 w-full rounded-2xl bg-surface-2 px-4 text-[15px] outline-none placeholder:text-faint"
            aria-label="Nome do local"
          />
        )}
        <label className="mt-2 flex h-12 items-center gap-2 rounded-2xl bg-surface-2 px-3">
          <Search size={19} className="text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Morada, local ou paragem"
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-faint"
            aria-label="Pesquisar morada"
          />
        </label>
      </div>
      <button
        onClick={() => {
          setSnap('peek');
          useMapStore.getState().set({
            pick: async (p) => done({ ...p, address: (await reverseGeocode(p.lat, p.lon)) ?? 'Local no mapa' }),
          });
          toast({ title: 'Toque no mapa para escolher o local' });
        }}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2"
      >
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-2 text-muted">
          <MapPinned size={18} />
        </span>
        <span className="font-medium">Escolher no mapa</span>
      </button>
      <SearchResults
        query={q}
        showLines={false}
        handlers={{
          onMyLocation: async () => {
            geo.start();
            const g = useGeo.getState();
            if (g.lat != null && g.lon != null) done({ lat: g.lat, lon: g.lon, address: (await reverseGeocode(g.lat, g.lon)) ?? 'Localização atual' });
          },
          onStop: (s) => done({ lat: s.lat, lon: s.lon, address: `Paragem ${s.name} (${s.id})` }),
          onPlace: (p) => done({ lat: p.lat, lon: p.lon, address: [p.label, p.sub].filter(Boolean).join(', ') }),
        }}
      />
    </div>
  );
}
