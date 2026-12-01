/// <reference types="@cloudflare/workers-types" />
import { handle, type Env } from './handler';

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Cache de borda (partilhada entre utilizadores) para pedidos GET
    if (req.method === 'GET') {
      const cache = (caches as unknown as { default: Cache }).default;
      const key = new Request(new URL(req.url).toString(), { method: 'GET' });
      const hit = await cache.match(key);
      if (hit) {
        // Reaplicar CORS para a origem deste pedido
        const res = await handle(new Request(req.url, { method: 'OPTIONS', headers: req.headers }), env);
        const h = new Headers(hit.headers);
        res.headers.forEach((v, k) => k.startsWith('access-control') && h.set(k, v));
        return new Response(hit.body, { status: hit.status, headers: h });
      }
      const res = await handle(req, env);
      if (res.status === 200) ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    }
    return handle(req, env);
  },
};
