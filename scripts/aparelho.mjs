/* Trava o que só quebra em aparelho de verdade. Sem navegador, sem device.
 *
 *   npm run teste:aparelho
 *
 * Três defeitos apareceram juntos no PRIMEIRO teste num iPhone, depois de
 * o app estar meses em Android sem nenhum deles dar sinal. Build passou,
 * lint passou, 455 testes passaram — porque os três dependem de coisas que
 * nenhum jsdom tem: recorte de tela e folha de estilo padrão do WebKit.
 *
 * 1. O ✕ de voltar nasceu embaixo do relógio. `viewport-fit=cover` manda a
 *    web até a borda; no iPhone com ilha dinâmica a barra de status come
 *    uns 54px. O padding do topo era 14px fixos. O botão aparecia pela
 *    metade e não recebia o toque.
 * 2. "Primeiros passos" saiu AZUL. Texto de <button> sem `color` herda o
 *    azul do sistema no iOS; no Android não. Faltava o reset.
 * 3. "Primeiros passosUm micro-passo por tela" — nome e descrição são
 *    <span> dentro do botão, e sem display:block correm na mesma linha.
 *    Esse valia nos dois sistemas e passou despercebido no Android.
 *
 * O que este guarda faz é modesto de propósito: lê o CSS do fonte e cobra
 * as regras que consertaram os três. Não substitui olhar num aparelho —
 * nada substitui. Mas impede que a correção seja desfeita em silêncio.
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ler = (p) => readFileSync(resolve(RAIZ, p), 'utf8');

let falhas = 0;
const ok = (nome, passou, detalhe = '') => {
  console.log(`${passou ? '  ✓' : '  ✗'} ${nome}${passou || !detalhe ? '' : `\n      ${detalhe}`}`);
  if (!passou) falhas++;
};

const app = ler('src/App.jsx');
const html = ler('index.html');

console.log('\nO que só quebra em aparelho\n');

/* ------------------------------------------------- 1. área segura */

ok('index.html pede viewport-fit=cover',
  /viewport-fit\s*=\s*cover/.test(html),
  'sem isso o app não usa a tela toda — mas com isso as bordas viram problema');

/* O container raiz precisa do inset de topo. Procura o padding de `.rt`. */
const blocoRt = app.match(/\n\.rt \{[\s\S]*?\n\}/);
ok('o bloco .rt existe no CSS', !!blocoRt);

if (blocoRt) {
  const corpo = blocoRt[0];
  ok('.rt afasta o conteúdo da barra de status',
    /padding:[^;]*env\(safe-area-inset-top\)/.test(corpo),
    'o ✕ de voltar nasce embaixo do relógio e não recebe o toque');
  ok('.rt afasta o conteúdo da barra de gesto',
    /padding:[^;]*env\(safe-area-inset-bottom\)/.test(corpo));
}

/* Todo elemento preso ao rodapé da tela tem de subir acima da barra de
   gesto. O caso que importa é o botão de pedir ajuda: barreira na frente
   de um pedido de ajuda é o que o AGENTS.md proíbe. */
const presosEmbaixo = [...app.matchAll(/\n(\.[\w-]+) \{([^}]*position: fixed[^}]*)\}/g)]
  /* Só os que ancoram numa distância do rodapé. `inset: 0` ocupa a tela
     inteira e quem resolve a borda ali é o padding, não o bottom. */
  .filter(([, , corpo]) => /bottom:\s*(?:[0-9]|calc\()/.test(corpo));

for (const [, nome, corpo] of presosEmbaixo) {
  ok(`${nome} sobe acima da barra de gesto`,
    /bottom:\s*calc\([^)]*env\(safe-area-inset-bottom\)/.test(corpo),
    `bottom fixo em pixels: no iPhone encosta na barra de gesto, que rouba o toque`);
}
ok('há elementos presos ao rodapé para conferir', presosEmbaixo.length > 0,
  'se nenhum casou, a varredura quebrou e está passando à toa');

/* ------------------------------------------- 2. azul do sistema no iOS */

ok('o reset devolve a cor herdada aos botões',
  /\.rt \*\s*\{[^}]*color:\s*inherit/.test(app),
  'sem isso, texto de <button> sem color sai azul do sistema no iOS');

/* ------------------------------------------- 3. span que vira uma linha */

for (const classe of ['nivel-nome', 'nivel-desc']) {
  const bloco = app.match(new RegExp(`\\n\\.${classe} \\{([^}]*)\\}`));
  ok(`.${classe} é bloco`,
    !!bloco && /display:\s*block/.test(bloco[1]),
    'span dentro de botão corre na mesma linha e cola nome e descrição');
}

/* -------------------------------------------------------------- crase */

/* O CSS mora num literal de crase. Uma crase dentro de um comentário do
   CSS termina a string e quebra o build — já aconteceu duas vezes, e a
   segunda fui eu, com o AGENTS.md aberto avisando. */
const css = app.match(/const CSS = `([\s\S]*?)\n`;/);
ok('o literal de CSS foi encontrado', !!css);
if (css) {
  ok('nenhuma crase dentro do CSS', !css[1].includes('`'),
    'crase dentro do literal termina a string e o build quebra');
}

console.log(falhas === 0 ? '\nTodos passaram.\n' : `\n${falhas} falha(s).\n`);
process.exit(falhas === 0 ? 0 : 1);
