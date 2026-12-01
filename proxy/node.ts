/**
 * Servidor Node para o proxy (alternativa ao Cloudflare Worker, ex.: Render, Fly, VPS).
 *   PORT=8787 ALLOWED_ORIGINS=https://fabiofaria02.github.io npx tsx proxy/node.ts
 */
import { createServer } from 'node:http';
import { handle } from './handler';

const PORT = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  try {
    const url = `http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
    const out = await handle(new Request(url, { method: req.method, headers }), { ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS });
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
}).listen(PORT, () => console.log(`Proxy STCP em http://localhost:${PORT}  (/realtime/CF2, /vehicles)`));
