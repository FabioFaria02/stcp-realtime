import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import MapGL, { Layer, Marker, NavigationControl, Source, type MapLayerMouseEvent, type MapRef } from 'react-map-gl/maplibre';
import type { Map as MLMap, GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MAP_STYLE, PORTO_CENTER } from '../../lib/config';
import { resolvedTheme, useSettings } from '../../stores/settings';
import { useMapStore } from '../../stores/map';
import { useUi } from '../../stores/ui';
import { useRoutes, useStops } from '../../data/static';
import { useLiveVehicles } from '../../hooks/useLiveVehicles';
import type { LiveVehicle } from '../../domain/simulate';
import { tripKey } from '../../domain/tripKey';
import { useGeo } from '../../hooks/useGeolocation';
import { PinMarker } from './PinMarker';
import { VehiclePopup } from './VehiclePopup';

let mapInstance: MLMap | null = null;
export const getMap = () => mapInstance;

function addArrowImage(map: MLMap) {
  if (map.hasImage('bus-arrow')) return;
  const size = 48;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(size / 2, 2);
  ctx.lineTo(size / 2 + 11, 17);
  ctx.lineTo(size / 2 - 11, 17);
  ctx.closePath();
  ctx.fill();
  map.addImage('bus-arrow', ctx.getImageData(0, 0, size, size), { sdf: true, pixelRatio: 2 });
}

type VehicleFeatureProps = {
  key: string;
  tripId: string;
  short: string;
  color: string;
  text: string;
  bearing: number;
  hasBearing: boolean;
  sim: boolean;
};

export function useVisibleVehicles() {
  const filter = useMapStore((s) => s.vehicles);
  const { showAllBuses, mapLines, showMetro } = useSettings();
  const { data: routes } = useRoutes();
  const enabled = !!filter || showAllBuses;
  const { vehicles } = useLiveVehicles(enabled, { metro: showMetro || !!filter });
  return useMemo(() => {
    if (!enabled || !routes) return [] as { v: LiveVehicle; p: VehicleFeatureProps }[];
    const keys = filter?.tripKeys ? new Set(filter.tripKeys) : null;
    const rset = filter?.routes ? new Set(filter.routes) : null;
    const lines = mapLines.length ? new Set(mapLines) : null;
    return vehicles
      .filter((v) => {
        if (filter) {
          if (filter.all) return true;
          if (keys && keys.has(tripKey(v.tripId))) return true;
          if (rset && rset.has(v.route)) return true;
          return false;
        }
        if (v.simulated && !showMetro) return false;
        return !lines || lines.has(v.route);
      })
      .map((v) => {
        const r = routes.byId.get(v.route);
        return {
          v,
          p: {
            key: tripKey(v.tripId),
            tripId: v.tripId,
            short: r?.short ?? v.route,
            color: r?.color ?? '#E73324',
            text: r?.text ?? '#FFFFFF',
            bearing: v.bearing ?? 0,
            hasBearing: v.bearing != null,
            sim: !!v.simulated,
          },
        };
      });
  }, [enabled, vehicles, routes, filter, mapLines, showMetro]);
}

/** Anima as posições dos veículos entre actualizações (interpolação ~1,5 s). */
function useAnimatedVehicles(mapRef: React.RefObject<MapRef>, items: ReturnType<typeof useVisibleVehicles>, follow: string | null, theme: string) {
  const prev = useRef(new Map<string, [number, number]>());
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const from = new Map(prev.current);
    const to = new Map(items.map((x) => [x.p.tripId, [x.v.lon, x.v.lat] as [number, number]]));
    const t0 = performance.now();
    const dur = 1500;
    let raf = 0;
    const frame = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const features = items.map(({ p }) => {
        const b = to.get(p.tripId)!;
        const a = from.get(p.tripId) ?? b;
        const pos: [number, number] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
        prev.current.set(p.tripId, pos);
        return { type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: pos }, properties: p };
      });
      (map.getSource('vehicles') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
      if (follow && k === 1) {
        const f = features.find((x) => x.properties.key === follow);
        if (f) map.easeTo({ center: f.geometry.coordinates, duration: 800 });
      }
      if (k < 1) raf = requestAnimationFrame(frame);
    };
    frame();
    for (const k of prev.current.keys()) if (!to.has(k)) prev.current.delete(k);
    return () => cancelAnimationFrame(raf);
  }, [items, mapRef, follow, theme]);
}

export function MapView() {
  const ref = useRef<MapRef>(null);
  const navigate = useNavigate();
  const theme = resolvedTheme(useSettings((s) => s.theme));
  const showStops = useSettings((s) => s.showStopsOnMap);
  const { shapes, stops: hlStops, pins, camera, pick, follow, selected, set } = useMapStore();
  const { sheetPx, desktop } = useUi();
  const { data: stopsData } = useStops();
  const geo = useGeo();
  const vehicles = useVisibleVehicles();
  useAnimatedVehicles(ref, vehicles, follow, theme);
  const dark = theme === 'dark';

  const padding = useMemo(
    () => (desktop ? { top: 40, bottom: 40, left: 460, right: 40 } : { top: 70, bottom: Math.max(40, sheetPx + 20), left: 30, right: 30 }),
    [desktop, sheetPx],
  );

  useEffect(() => {
    const map = ref.current;
    if (!map || !camera) return;
    if (camera.kind === 'fly') {
      map.flyTo({ center: [camera.lon, camera.lat], zoom: camera.zoom ?? 16, padding, duration: 900 });
    } else {
      const pts = camera.points;
      if (pts.length === 1) {
        map.flyTo({ center: pts[0], zoom: camera.maxZoom ?? 16, padding, duration: 900 });
        return;
      }
      let [w, s, e, n] = [180, 90, -180, -90];
      for (const [x, y] of pts) {
        w = Math.min(w, x);
        e = Math.max(e, x);
        s = Math.min(s, y);
        n = Math.max(n, y);
      }
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        { padding, maxZoom: camera.maxZoom ?? 16.5, duration: 900 },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  const stopsGeo = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: (stopsData?.list ?? []).map((s) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
        properties: { id: s.id, name: s.name, metro: s.agency === 'metro' },
      })),
    }),
    [stopsData],
  );

  const shapesGeo = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: shapes.map((s) => ({
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: s.coords },
        properties: { id: s.id, color: s.color, dashed: !!s.dashed, width: s.width ?? 5, faded: !!s.faded },
      })),
    }),
    [shapes],
  );

  const hlGeo = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: hlStops.map((s) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
        properties: { id: s.id, color: s.color ?? '#E73324', big: !!s.big, faded: !!s.faded },
      })),
    }),
    [hlStops],
  );

  const onClick = useCallback(
    (e: MapLayerMouseEvent) => {
      if (pick) {
        pick({ lat: e.lngLat.lat, lon: e.lngLat.lng });
        return;
      }
      const f = e.features?.[0];
      if (!f) {
        if (selected) set({ selected: null });
        return;
      }
      if (f.layer.id === 'vehicles-circle') {
        set({ selected: (f.properties as VehicleFeatureProps).tripId });
      } else if (f.layer.id === 'stops-circle' || f.layer.id === 'hl-stops' || f.layer.id === 'metro-stations') {
        set({ selected: null });
        navigate(`/stop/${encodeURIComponent(String(f.properties.id))}`);
      }
    },
    [navigate, pick, selected, set],
  );

  const onLoad = useCallback(() => {
    const map = ref.current?.getMap();
    if (!map) return;
    mapInstance = map;
    addArrowImage(map);
    map.on('styleimagemissing', (e: { id: string }) => e.id === 'bus-arrow' && addArrowImage(map));
  }, []);

  const selectedVehicle = selected ? vehicles.find((x) => x.p.tripId === selected)?.v : undefined;

  return (
    <MapGL
      ref={ref}
      initialViewState={{ latitude: PORTO_CENTER.lat, longitude: PORTO_CENTER.lon, zoom: 13 }}
      mapStyle={MAP_STYLE[theme]}
      style={{ position: 'absolute', inset: 0 }}
      onLoad={onLoad}
      onClick={onClick}
      interactiveLayerIds={['vehicles-circle', 'hl-stops', 'metro-stations', 'stops-circle']}
      cursor={pick ? 'crosshair' : undefined}
      attributionControl
      dragRotate={false}
      touchPitch={false}
      maxBounds={[
        [-9.2, 40.8],
        [-8.0, 41.6],
      ]}
    >
      <NavigationControl position="top-right" showCompass={false} />

      <Source id="stops" type="geojson" data={stopsGeo}>
        <Layer
          id="stops-circle"
          type="circle"
          minzoom={14.5}
          filter={['!', ['get', 'metro']]}
          layout={{ visibility: showStops ? 'visible' : 'none' }}
          paint={{
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 14.5, 2.5, 17, 6],
            'circle-color': dark ? '#1b1f29' : '#ffffff',
            'circle-stroke-color': dark ? '#9aa3b5' : '#5d6679',
            'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 14.5, 1, 17, 2],
          }}
        />
        <Layer
          id="stops-label"
          type="symbol"
          minzoom={16.5}
          filter={['!', ['get', 'metro']]}
          layout={{
            visibility: showStops ? 'visible' : 'none',
            'text-field': ['get', 'name'],
            'text-font': ['Noto Sans Regular'],
            'text-size': 11,
            'text-offset': [0, 1.1],
            'text-anchor': 'top',
            'text-optional': true,
          }}
          paint={{ 'text-color': dark ? '#cfd5e2' : '#3b4252', 'text-halo-color': dark ? '#0b0d12' : '#ffffff', 'text-halo-width': 1.4 }}
        />
        <Layer
          id="metro-stations"
          type="circle"
          minzoom={11}
          filter={['get', 'metro']}
          layout={{ visibility: showStops ? 'visible' : 'none' }}
          paint={{
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3, 16, 8],
            'circle-color': '#1E3A8A',
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 16, 2.5],
          }}
        />
        <Layer
          id="metro-label"
          type="symbol"
          minzoom={13.5}
          filter={['get', 'metro']}
          layout={{
            visibility: showStops ? 'visible' : 'none',
            'text-field': ['concat', 'Ⓜ ', ['get', 'name']],
            'text-font': ['Noto Sans Regular'],
            'text-size': 11.5,
            'text-offset': [0, 1.2],
            'text-anchor': 'top',
            'text-optional': true,
          }}
          paint={{ 'text-color': dark ? '#93c5fd' : '#1E3A8A', 'text-halo-color': dark ? '#0b0d12' : '#ffffff', 'text-halo-width': 1.5 }}
        />
      </Source>

      <Source id="shapes" type="geojson" data={shapesGeo}>
        <Layer
          id="shapes-casing"
          type="line"
          filter={['!', ['get', 'dashed']]}
          layout={{ 'line-join': 'round', 'line-cap': 'round' }}
          paint={{
            'line-color': dark ? '#0b0d12' : '#ffffff',
            'line-width': ['+', ['get', 'width'], 3],
            'line-opacity': ['case', ['get', 'faded'], 0.4, 0.9],
          }}
        />
        <Layer
          id="shapes-line"
          type="line"
          filter={['!', ['get', 'dashed']]}
          layout={{ 'line-join': 'round', 'line-cap': 'round' }}
          paint={{ 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': ['case', ['get', 'faded'], 0.35, 1] }}
        />
        <Layer
          id="shapes-dashed"
          type="line"
          filter={['get', 'dashed']}
          layout={{ 'line-join': 'round', 'line-cap': 'round' }}
          paint={{ 'line-color': ['get', 'color'], 'line-width': 4, 'line-dasharray': [0.1, 2] }}
        />
      </Source>

      <Source id="hl" type="geojson" data={hlGeo}>
        <Layer
          id="hl-stops"
          type="circle"
          paint={{
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['case', ['get', 'big'], 7, 3], 16, ['case', ['get', 'big'], 10, 6]],
            'circle-color': dark ? '#14171f' : '#ffffff',
            'circle-stroke-color': ['get', 'color'],
            'circle-stroke-width': ['case', ['get', 'big'], 4, 2.5],
            'circle-opacity': ['case', ['get', 'faded'], 0.5, 1],
            'circle-stroke-opacity': ['case', ['get', 'faded'], 0.5, 1],
          }}
        />
      </Source>

      <Source id="vehicles" type="geojson" data={{ type: 'FeatureCollection', features: [] }}>
        <Layer
          id="vehicles-arrow"
          type="symbol"
          filter={['get', 'hasBearing']}
          layout={{
            'icon-image': 'bus-arrow',
            'icon-rotate': ['get', 'bearing'],
            'icon-rotation-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'icon-offset': [0, -14],
            'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 16, 1],
          }}
          paint={{ 'icon-color': ['get', 'color'] }}
        />
        <Layer
          id="vehicles-circle"
          type="circle"
          paint={{
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 9, 16, 13],
            'circle-color': ['get', 'color'],
            'circle-stroke-color': ['case', ['get', 'sim'], dark ? '#0b0d12' : '#1E3A8A', '#ffffff'],
            'circle-stroke-width': ['case', ['get', 'sim'], 3, 2],
            'circle-opacity': ['case', ['get', 'sim'], 0.85, 1],
          }}
        />
        <Layer
          id="vehicles-label"
          type="symbol"
          layout={{
            'text-field': ['get', 'short'],
            'text-font': ['Noto Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 11, 8.5, 16, 11],
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          }}
          paint={{ 'text-color': ['get', 'text'] }}
        />
      </Source>

      {selectedVehicle && <VehiclePopup v={selectedVehicle} onClose={() => set({ selected: null })} />}

      {pins.map((p) => (
        <Marker key={p.id} latitude={p.lat} longitude={p.lon} anchor="bottom">
          <PinMarker kind={p.kind} label={p.label} />
        </Marker>
      ))}

      {geo.status === 'ok' && geo.lat != null && geo.lon != null && (
        <Marker latitude={geo.lat} longitude={geo.lon} anchor="center">
          <div className="relative h-5 w-5" aria-label="A sua localização">
            <span className="absolute inset-0 rounded-full bg-sky-500/40" style={{ animation: 'pulse-ring 2s ease-out infinite' }} />
            <span className="absolute inset-[3px] rounded-full border-[2.5px] border-white bg-sky-500 shadow" />
          </div>
        </Marker>
      )}
    </MapGL>
  );
}
