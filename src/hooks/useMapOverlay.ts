import { useEffect, type DependencyList } from 'react';
import { useMapStore } from '../stores/map';

type MapSet = ReturnType<typeof useMapStore.getState>['set'];

/** Define as camadas do mapa para a página actual e limpa-as ao sair. */
export function useMapOverlay(apply: (set: MapSet) => void, deps: DependencyList) {
  useEffect(() => {
    apply(useMapStore.getState().set);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => () => useMapStore.getState().reset(), []);
}
