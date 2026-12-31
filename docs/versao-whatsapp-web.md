# Versão do WhatsApp Web que nunca regride

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

`resolveWaVersion` resolve qual versão do WhatsApp Web anunciar na conexão,
escolhendo **sempre a maior** entre três fontes: a versão embutida (fallback),
um cache opcional em disco e uma busca opcional da versão mais nova. A
versão escolhida é salva no cache em disco — e o cache só anda pra frente,
nunca pra trás.

É uma função que você chama **antes** de criar o socket e passa o resultado
em `version` na config. Ela não roda sozinha: sem você chamar, vale a versão
embutida na base oficial, como no Baileys comum.

## Por que existe (dor)

A versão do WhatsApp Web embutida em cada release do Baileys envelhece. O
servidor passa a recusar versão velha demais e a conexão entra em loop de
erro **405/428** — o bot não conecta, e o erro não diz "atualize a versão",
então muita gente caça problema de rede/auth à toa.

A saída conhecida é buscar a versão atual antes de conectar (o oficial tem
`fetchLatestWaWebVersion` pra isso). Mas buscar sem guardar tem o problema
inverso: se a fonte responder uma versão velha (cache de CDN, resposta
parcial, rede estranha), você **regride** em relação ao que já funcionava —
e volta pro loop de 405/428 mesmo tendo tido a versão certa ontem.

Aqui a regra é simples: fica a maior versão já vista entre embutida, disco e
busca. Falha de rede não derruba nada: usa o melhor que já tem.

## Como usar

Exemplo completo ligando com a busca oficial — **exemplo, exige rede** (a
busca faz uma requisição externa) e exige conexão real pra valer:

```js
import makeWASocket, { resolveWaVersion } from 'baileys-protox';
import { fetchLatestWaWebVersion } from '@whiskeysockets/baileys';

// exemplo — exige rede
const version = await resolveWaVersion({
  fallback: [2, 3000, 1060740457], // versão embutida na base 7.4.0 pinada
  cacheFile: './.cache/wa-version.json',
  fetchLatest: fetchLatestWaWebVersion
});

const sock = makeWASocket({ auth: meuAuthState, version });
```

Notas sobre esse exemplo:

- `fetchLatestWaWebVersion` é export do oficial (conferido no
  `@whiskeysockets/baileys` 7.4.0 instalado): ele retorna
  `{ version, isLatest, error? }`. O `resolveWaVersion` aceita tanto esse
  formato quanto uma função sua retornando direto `[x, y, z]`.
- Quando a busca oficial falha, ela **não lança**: retorna a versão embutida
  dela com `error` preenchido. Como o `resolveWaVersion` fica com a maior
  entre as fontes, essa resposta velha simplesmente perde pro cache em
  disco. Se a sua função lançar, também está coberto: o erro é engolido e a
  resolução segue com cache/embutida.
- O `fallback` do exemplo é a versão embutida na base pinada hoje; ao
  atualizar a base (ver [publicação e versões](publicacao-e-versoes.md)),
  confira se ele mudou. Se preferir, qualquer versão válida que você já
  saiba que funciona serve de piso.

Sem rede e sem disco, dá pra usar só como "maior entre duas versões":

```js
import { resolveWaVersion, pickNewestVersion, compareVersion } from 'baileys-protox';

await resolveWaVersion({ fallback: [2, 3000, 5] }); // [2, 3000, 5]

pickNewestVersion([[2, 3000, 1], [2, 3000, 9], null, 'lixo']); // [2, 3000, 9]
compareVersion([2, 3000, 9], [2, 3000, 5]); // 1 (a maior); -1 se menor, 0 se igual
```

## Opções

`resolveWaVersion({ fallback, cacheFile, fetchLatest })` — todas opcionais,
mas passe pelo menos o `fallback`:

| Opção | Padrão | O que faz |
| --- | --- | --- |
| `fallback` | — | Versão embutida/conhecida `[x, y, z]`, o piso da resolução. |
| `cacheFile` | — (sem cache em disco) | Caminho de um JSON onde a maior versão vista fica guardada entre restarts. A pasta é criada se não existir; o arquivo guarda `{ version, savedAt }`. Só grava se for maior que o que já está lá. |
| `fetchLatest` | — (sem busca) | Função async retornando `[x, y, z]` ou `{ version: [x, y, z] }`. Erro lançado é ignorado (segue com as outras fontes). |

Retorno: `Promise<[x, y, z] | null>` — a maior versão válida entre as
fontes, ou `null` se nenhuma fonte deu uma versão válida (sem fallback, sem
cache legível e busca falhando/inválida). Versão válida é array de 3
inteiros ≥ 0; qualquer outra coisa é descartada em silêncio.

Exportados do pacote: `resolveWaVersion`, `pickNewestVersion`,
`compareVersion`. (As funções internas de ler/gravar o cache em disco não
são exportadas — o caminho é o `cacheFile`.)

## Se não configurar

Nada muda em relação ao oficial: o socket usa a versão embutida na base
pinada (7.4.0, versão embutida `2.3000.1060740457`). Funciona enquanto o servidor aceitar aquela versão; quando
envelhecer, o sintoma é o loop de 405/428 — aí ou você atualiza a base, ou
liga o `resolveWaVersion` com busca. Ver também
[FAQ de erros](faq-de-erros.md).

## Erros comuns

- **Passar `version: null` pro socket.** Se o `resolveWaVersion` retornou
  `null` (nenhuma fonte válida), não passe `version` — deixe o padrão do
  oficial. Só inclua a chave se tiver uma versão de verdade:

  ```js
  const version = await resolveWaVersion({ fallback: [2, 3000, 1058448691], cacheFile, fetchLatest });
  const sock = makeWASocket({ auth: meuAuthState, ...(version ? { version } : {}) });
  ```

- **Esperar que ele atualize sozinho durante a conexão.** Não atualiza: é
  uma resolução antes de conectar. Se o servidor recusar no meio da vida do
  processo, quem reconecta é a [reconexão](reconexao.md) — e ela usa a
  config que você montou. Pra re-resolver, recrie o socket chamando
  `resolveWaVersion` de novo.
- **Apontar `cacheFile` pra lugar sem permissão de escrita** (painel com
  filesystem somente-leitura, por exemplo): a gravação falha em silêncio e a
  resolução segue funcionando — só não persiste entre restarts.
- **Editar o JSON do cache na mão pra uma versão menor:** não adianta pra
  regredir de propósito via função (ela só grava pra frente), mas o arquivo
  editado é lido como está na próxima resolução — e perde pro `fallback` se
  for menor que ele.

## Limites honestos

- **Não inventa versão:** se todas as fontes estiverem velhas, o resultado é
  a menos velha delas. Versão nova de verdade só vem da busca (rede) ou de
  atualizar a base pinada.
- **A busca depende de rede e da fonte externa.** Sem rede, vale cache +
  embutida. A fonte pode mudar de formato um dia; nesse caso a busca passa a
  ser descartada como inválida e o comportamento volta a ser o da versão
  embutida/cache — sem quebrar a conexão por isso.
- **Cache em disco é um arquivo JSON simples**, sem trava: dois processos
  gravando ao mesmo tempo podem se sobrescrever. Como a regra é "só anda pra
  frente" por leitura-comparação-gravação, o pior caso realista é perder uma
  atualização, não regredir abaixo do fallback.
- Anunciar versão mais nova não muda mais nada no comportamento do socket —
  não é truque de compatibilidade nem promessa sobre restrição de conta; é só
  não ficar preso numa versão que o servidor já aposentou.

Veja também: [reconexão](reconexao.md), [FAQ de erros](faq-de-erros.md),
[publicação e versões](publicacao-e-versoes.md).
