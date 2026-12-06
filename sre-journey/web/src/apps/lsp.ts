// O servidor de linguagem do editor. O gopls roda dentro da máquina da fase
// (onde o código está) e a engine faz a ponte por WebSocket (/ws/lsp): aqui é
// só o transporte e um cliente por máquina, reaberto quando a fase troca.
import { LSPClient, languageServerExtensions, type Transport } from '@codemirror/lsp-client';

/** Linguagens com servidor na imagem das máquinas: extensão → id do LSP. */
export function lspDe(path: string): string | null {
  return /\.go$/i.test(path) ? 'go' : null;
}

type Conexao = { client: LSPClient; sock: WebSocket; pronto: Promise<LSPClient> };
const conexoes = new Map<string, Conexao>();

function transporte(sock: WebSocket): Transport {
  let handlers: ((m: string) => void)[] = [];
  sock.addEventListener('message', (e) => { for (const h of handlers) h(String(e.data)); });
  return {
    send: (m) => { if (sock.readyState === WebSocket.OPEN) sock.send(m); },
    subscribe: (h) => { handlers.push(h); },
    unsubscribe: (h) => { handlers = handlers.filter((x) => x !== h); },
  };
}

/** O cliente LSP da máquina (abre a conexão na primeira vez). */
export function clienteLSP(node: string, lang: string): Promise<LSPClient> {
  const chave = `${node}/${lang}`;
  const tem = conexoes.get(chave);
  if (tem && tem.sock.readyState <= WebSocket.OPEN) return tem.pronto;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const sock = new WebSocket(`${proto}://${location.host}/ws/lsp?node=${encodeURIComponent(node)}&lang=${lang}`);
  // o gopls manda avisos de rotina ("Finished loading packages.") como
  // showMessage informativo; só erro e alerta chegam na tela
  const client = new LSPClient({ rootUri: 'file:///root', timeout: 8000, extensions: languageServerExtensions(),
    notificationHandlers: { 'window/showMessage': (_c, params: { type: number }) => params.type > 2 } });
  const pronto = new Promise<LSPClient>((ok, falha) => {
    sock.addEventListener('open', () => ok(client.connect(transporte(sock))));
    sock.addEventListener('error', () => falha(new Error('servidor de linguagem indisponível')));
  });
  sock.addEventListener('close', () => { if (conexoes.get(chave)?.sock === sock) conexoes.delete(chave); client.disconnect(); });
  conexoes.set(chave, { client, sock, pronto });
  return pronto;
}

/** Fecha tudo (a fase acabou: as máquinas e os gopls vão embora). */
export function fecharLSP() {
  for (const c of conexoes.values()) c.sock.close();
  conexoes.clear();
}
