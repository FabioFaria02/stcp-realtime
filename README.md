# STCP Realtime

Aplicação web para consultar **horários em tempo real** dos autocarros da STCP (Serviço de Transportes Colectivos do Porto), com visualização em mapa e personalização, disponível em:  
👉 https://horariostcp.pt

> ⚠️ Projeto não oficial e sem qualquer afiliação à STCP. Os horários em tempo real são fornecidos pela STCP através dos seus serviços públicos e podem deixar de funcionar ou mudar sem aviso prévio.

---

## Funcionalidades

- Ver tempos de chegada **em tempo real** para qualquer paragem da STCP, usando o código da paragem ou pesquisa por linha.
- Adicionar paragens aos **favoritos** para acesso rápido.
- Ver autocarros em tempo real no **mapa**, com a sua posição aproximada e direção.
- Consultar paragens **próximas da localização** do telemóvel e ver os respetivos horários em tempo real.
- Pesquisar por **linhas** (ex.: 600, 901) e ver as paragens e horários associados.
- Personalizar a interface com **mudança de cores/tema**, conforme a preferência do utilizador.
- Instalar a aplicação como **app no telemóvel** (PWA), para abrir em ecrã completo como se fosse uma aplicação nativa. 

---

## Como instalar no telemóvel (PWA)

A aplicação pode ser instalada no telemóvel diretamente a partir do browser, sem passar pelas lojas de apps.

1. Abre o site https://horariostcp.pt no teu browser móvel (Chrome/Edge/Brave/Firefox, etc.).
2. No Android (Chrome/Edge):
   - Toca no menu (três pontos) no canto superior direito.
   - Escolhe **“Instalar app”** ou **“Adicionar ao ecrã principal”**.
   - Confirma a instalação.
3. No iOS (Safari):
   - Toca no ícone de **partilha** (quadrado com seta para cima).
   - Escolhe **“Adicionar ao ecrã principal”**.
   - Confirma o nome e toca em **Adicionar**.

Depois disso, a app aparece no ecrã inicial como uma aplicação normal, abre em ecrã completo e pode usar algumas capacidades de PWA (cache, ícone próprio, etc.). 

---

## Tecnologias utilizadas

- **Frontend:** HTML, CSS e JavaScript vanilla (`index.html`, `style.css`, `script.js`). 
- **Backend / Servidor:** Node.js com ECMAScript modules (`server.mjs`) para servir a app e fazer proxy para os serviços da STCP quando necessário.
- **PWA:** `manifest.webmanifest` para configuração de ícone, nome, tema e comportamento de instalação.
- **Gestão de dependências:** `npm` com `package.json`.

---

## Pré‑requisitos (para desenvolvimento)

- Node.js (versão LTS recomendada).
- npm (instalado com o Node.js).

---

## Instalação e execução local

1. Clonar o repositório:
   ```bash
   git clone https://github.com/FabioFaria02/stcp-realtime.git
   cd stcp-realtime
   ```

2. Instalar dependências (se definido em `package.json`):
   ```bash
   npm install
   ```

3. Iniciar o servidor:
   ```bash
   node server.mjs
   ```

4. Abrir o browser e aceder ao endereço indicado no terminal  
   (por exemplo, `http://localhost:3000`, dependendo da configuração em `server.mjs`).

---

## Estrutura do projeto

```text
stcp-realtime/
├── index.html           # Página principal da aplicação
├── style.css            # Estilos da interface (cores/tema personalizáveis)
├── script.js            # Lógica de frontend: favoritos, mapa, pesquisas, etc.
├── server.mjs           # Servidor Node.js / proxy para os serviços STCP
├── manifest.webmanifest # Configuração PWA (nome, ícones, cores)
└── package.json         # Metadados do projeto e dependências
```

---

## Notas sobre dados em tempo real

- Os horários em tempo real são obtidos a partir dos serviços expostos pela STCP e podem conter atrasos, erros ou indisponibilidade pontual.
- Como se trata de um projeto não oficial, não há garantias de funcionamento contínuo ou de suporte caso a STCP altere os seus endpoints ou formato de resposta.

---

## Contribuições

Sugestões, _bug reports_ e ideias para novas funcionalidades são bem‑vindas.  
Podes abrir uma _issue_ ou _pull request_ neste repositório para contribuir com melhorias.
```
