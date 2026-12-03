# STCP ao Vivo

Autocarros da **STCP** e **Metro do Porto**: chegadas em tempo real, mapa com os veículos ao vivo, linhas e horários, seguimento de viagens, avisos de serviço, alertas de chegada e planeador de percursos A→B que combina autocarro e metro. Funciona como app no telemóvel (PWA).

> ⚠️ Projeto não oficial, sem afiliação à STCP. Os dados vêm de serviços públicos da STCP e do Porto Digital e podem falhar ou mudar sem aviso.

## Funcionalidades

- **Partidas em tempo real** em qualquer paragem, com indicação de atraso ou adiantamento. Para lá do horizonte do tempo real, a lista completa-se com o horário programado.
- **Paragens perto de si**, agrupadas por linha e destino, e **favoritos** fixados no ecrã inicial.
- **Mapa ao vivo** com todos os autocarros (cor da linha e direção), atualizado a cada 10 s com movimento suave.
- **Linhas**:
  - percurso no mapa;
  - lista de paragens com os autocarros posicionados entre elas;
  - **horário oficial** de qualquer dia, por paragem.
- **Seguir viagem**: onde está o autocarro, número de frota, velocidade e hora prevista em cada paragem seguinte.
- **Planeador A→B**: RAPTOR a correr no browser (Web Worker) sobre o horário GTFS. Aceita moradas e locais (Pelias), paragens, a localização atual ou um ponto tocado no mapa. A primeira ligação de cada itinerário mostra o tempo real.
- **Pesquisa unificada**: paragens (por nome ou código, sem acentos e tolerante a erros), linhas e moradas.
- **Metro do Porto**: estações, linhas e horários oficiais. O Metro não publica tempo real, por isso a posição dos metros no mapa é **estimada pelo horário** (e assinalada como tal).
- **Avisos da STCP**: alterações de serviço por linha e paragem, classificadas por tipo (desvios, paragens, serviço suprimido, horários, novidades, regresso ao normal). É possível ocultar avisos, esconder os de "regresso ao normal" e os antigos, filtrar por tipo e escolher o que aparece no início.
- **Alertas de chegada**: "avisa-me 5 min antes" numa viagem, com notificação. Funciona enquanto a app estiver aberta (também em segundo plano no Android e no computador).
- **Casa, Trabalho e outros locais** guardados para planear com um toque; nomes personalizados para as paragens favoritas.
- **Mapa**: mostrar só autocarros, só Metro, ambos ou nenhum; escolher linhas; marcadores com bico a indicar o sentido de marcha e destino (com zoom). Tocar num veículo destaca o percurso da viagem, esbate os restantes e mostra destino, atraso, frota e velocidade.
- **Ir para Casa/Trabalho**: cartão no início com o melhor percurso a partir da localização atual ("sair em 3 min").
- **Partilhar viagem** ("vou no 200, chego às 14:32"), paragem com partidas por hora ou agrupadas por linha, atalhos da app instalada (Planear, Linhas, Avisos).
- **Definições**: tema, cor de destaque, tamanho do texto, alto contraste, tempos relativos ("em 5 min") ou horas ("14:32"), ecrã inicial, intervalo de atualização, esconder linhas da madrugada, paragens/metro no mapa, **backup** (exportar/importar) dos favoritos e definições.
- Tema claro, escuro ou automático. Instalável (PWA) e com horários disponíveis offline.

## Fontes de dados

| Fonte | Uso |
|---|---|
| `stcp.pt/api/stops/{id}/realtime` | Chegadas em tempo real por paragem |
| `stcp.pt/api/network/vehicles` | Posição dos autocarros (com `trip_id`) |
| FIWARE Porto Digital (`broker.fiware.urbanplatform.portodigital.pt`) | GPS, número de frota, velocidade e hora da leitura |
| GTFS STCP, [Dados Abertos do Porto](https://opendata.porto.digital/dataset/horarios-paragens-e-rotas-stcp) | Paragens, linhas, percursos e horários |
| GTFS Metro do Porto, [Dados Abertos do Porto](https://opendata.porto.digital/dataset/horarios-paragens-e-rotas-metro-porto) | Estações, linhas e horários do Metro |
| `stcp.pt/pt/alteracoes-de-servico` | Avisos (lidos pelo proxy) |
| Pelias Porto Digital | Pesquisa de moradas e locais |
| OpenFreeMap / OpenStreetMap | Mapa |

Os `trip_id` do tempo real têm a forma `200_0_1|345|D2|T4|N10`. O segundo campo é a versão do horário, que muda mais vezes do que o GTFS publicado. Sem esse campo, a chave (`200_0_1|D2|T4|N10`) liga o tempo real ao GTFS. O campo `D1/D2/D3` indica o tipo de dia que a STCP está realmente a fazer (útil, sábado ou domingo/feriado). A app usa-o para escolher o horário certo, por exemplo quando há horário de sábado num feriado.

Quando o GTFS publicado expira, a app usa o último horário do mesmo tipo de dia e avisa que as horas são estimadas.

## Arquitetura

```
GitHub Actions (push + diário 05:20 UTC)
  ├─ scripts/build-data.ts  GTFS mais recente → public/data/*.json (limpo e compactado)
  ├─ vite build             React + TypeScript → dist/
  └─ GitHub Pages
proxy/ (Cloudflare Worker ou Node) → stcp.pt   (o stcp.pt não tem CORS)
Browser → FIWARE e Pelias diretamente (têm CORS)
```

- `src/`: app React 18 com TypeScript, Vite, Tailwind 4, TanStack Query, Zustand e MapLibre.
  - `domain/`: lógica pura (nomes, tipo de dia/feriados, ETA, junção tempo real + horário).
  - `data/`: formatos dos ficheiros gerados, índices e pesquisa.
  - `planner/`: RAPTOR e Web Worker.
  - `pages/`: Home, Pesquisa, Paragem, Linhas, Linha, Viagem, Planeador e Definições.
- `scripts/build-data.ts`:
  - descarrega o GTFS através da API CKAN (com cache em `.cache/`);
  - normaliza nomes ("AV.ALIADOS" → "Av. Aliados") e unifica variantes de grafia;
  - remove paragens sem serviço;
  - calcula o sentido de cada paragem;
  - comprime horários em padrões e perfis de tempos.
- `proxy/handler.ts`: handler Fetch API com cache (12 s no tempo real, 15 min nos avisos), validação e CORS. Rotas: `/realtime/:stop`, `/vehicles`, `/alerts`, `/alerts/:id`. Usado por `worker.ts` (Cloudflare) e `node.ts` (Render, VPS…).

## Desenvolvimento

Requisitos: Node 20 ou superior.

```bash
npm install
```

```bash
npm run build:data
```

```bash
npm run proxy
```

```bash
npm run dev
```

O `build:data` gera `public/data/` (cerca de 5 s). O `proxy` arranca o proxy em http://localhost:8787 e o `dev` arranca a app em http://localhost:5173.

Outros comandos: `npm test` (testes unitários), `npm run typecheck`, `npm run build` e `npm run icons` (regenera os PNG a partir de `public/icon.svg`).

A app procura o proxy em `VITE_PROXY_URL` (por omissão `http://localhost:8787`).

## Publicação

### 1. Proxy (Cloudflare Worker, gratuito)

```bash
cd proxy && npx wrangler deploy
```

Edita `ALLOWED_ORIGINS` em `proxy/wrangler.toml` se o domínio da app for outro. Para publicar automaticamente, define os segredos `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no repositório: o workflow `proxy.yml` faz o deploy sempre que `proxy/` muda.

Alternativa (Render ou outro serviço Node): usa o comando de arranque `npx tsx proxy/node.ts`, com as variáveis `PORT` e `ALLOWED_ORIGINS`.

### 2. App (GitHub Pages)

1. Em **Settings → Pages → Source**, escolhe **GitHub Actions**.
2. Em **Settings → Secrets and variables → Actions → Variables**, cria `VITE_PROXY_URL` com o URL do proxy (ex.: `https://stcp-realtime-proxy.<conta>.workers.dev`).
3. Faz push para `main`. O workflow `deploy.yml` gera os dados, testa, faz o build e publica. Volta a correr todos os dias para acompanhar o GTFS.

## Contribuir

Sugestões, bugs e ideias são bem-vindos: abre uma _issue_ ou um _pull request_.
