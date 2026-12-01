import { useRouteError } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';

/** Limpa caches do service worker e recarrega (resolve versões antigas presas em cache). */
export async function hardReload() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = (await caches?.keys()) ?? [];
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {
    /* */
  }
  window.location.reload();
}

export function ErrorPage() {
  const err = useRouteError() as Error | undefined;
  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-bg px-8 py-16 text-center text-fg">
      <div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-accent-soft text-accent">
        <RefreshCw size={28} />
      </div>
      <h1 className="text-xl font-bold">Algo correu mal</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">
        Provavelmente a app foi atualizada e o telemóvel ainda tinha dados antigos guardados. Recarregue para obter a versão mais recente.
      </p>
      <button onClick={hardReload} className="mt-6 h-12 rounded-full bg-accent px-6 font-semibold text-white active:scale-[.98]">
        Recarregar a app
      </button>
      {err?.message && <p className="mt-6 max-w-sm text-[11px] break-words text-faint">{err.message}</p>}
    </div>
  );
}
