# Changelog


## 0.1.1 — 2026-12-21

- Canal por link: `sock.fork.resolveChannelJid(link)` resolve o JID de `whatsapp.com/channel/...` mesmo quando o oficial retorna null (issue WhiskeySockets/Baileys#3174).
- Dedupe de mensagens reentregues: `sock.fork.seenMessages.filter(messages)` com teto e validade (issue #2123 / PR #3116).
- FAQ: solução do ERESOLVE com better-sqlite3 13 (issue #3217).

Formato honesto: cada versão separa o que foi **testado de verdade** do
que foi **simulação** e do que **só o uso real prova**.

## Não publicado — correções vindas da comunidade (2026-12-21)

Verificação nas issues/PRs abertos do WhiskeySockets/Baileys:

- **Canal por link** (`sock.fork.resolveChannelJid`): workaround da issue
  #3174 — `newsletterMetadata('invite', ...)` retorna null pro código de
  `whatsapp.com/channel/...`; fallback com query MEX manual lendo o JID
  de JSON ou binário. Doc nova: `docs/canal-por-link-e-dedupe.md`.
- **Mensagens duplicadas** (`sock.fork.seenMessages`): filtro explícito
  de reentrega (#2123; PR #3116 ainda aberto no oficial), com teto e TTL.
- **FAQ**: `ERESOLVE` com better-sqlite3 13 (#3217) e o override na raiz.

Testado de verdade: suíte local 34/34 (2 testes novos, socket simulado)
e `npm run check`. Simulação: respostas MEX JSON/binário montadas à mão.
Só o uso real prova: resolver canal de verdade numa sessão conectada.
Não publicado no npm nesta rodada.

## 0.1.0 — publicado no npm e no GitHub (2026-12-20)

Primeira versão pública: `npm install baileys-protox`
([npmjs.com/package/baileys-protox](https://www.npmjs.com/package/baileys-protox)),
código e documentação em
[github.com/DDBLACKT/baileys-protox](https://github.com/DDBLACKT/baileys-protox).
Tarball conferido antes de publicar (22 arquivos, 32,7 kB, sem segredo);
suíte local 32/32 e `npm run check` OK. O que só o uso real prova segue
pendente: teste em painel com número secundário. Trusted publishing
(publicação automática pelo GitHub) é o próximo passo de higiene.

## Nome final: Baileys Protox (baileys-protox)

Nome decidido pelo Ronaldo em 2026-12-20: **baileys-protox** (Protox),
protótipo em evolução contínua acompanhando as atualizações do Baileys
oficial. Placeholder trocado em pacote, README, docs, exemplos e código.

Correções das pendências achadas na revisão da documentação:

- `index.d.ts` completo: todos os exports reais do `index.js` declarados
  (LID, foto, interativos, classes, `PairingError` etc.) e
  `PairingOptions` com `qrTimeoutMs`/`codeTtlMs`/`maxCodeAttempts`/
  `readyTimeoutMs`.
- `caches.max` agora alcança também `callOfferCache` e `mediaCache`
  (padrão dos dois segue 200 sem `caches.max`; definindo, os seis caches
  usam o valor).
- Bindings iniciais do `createSafeLogger` passam pela mesma redação dos
  de `child(...)`.

Testes novos cobrindo caches e bindings.

## Não publicado — documentação completa por tópicos

Pedido do Ronaldo: máximo de explicação para cada função, sem entulhar
tudo num README só — tópico clicável leva pra página que explica só
aquilo. README principal enxuto (instalação, exemplo mínimo, tabela
oficial × fork, índice clicável) + `docs/` com 19 páginas (pareamento,
reconexão, cache de grupo, store, álbum, view-once, botões, foto, LID,
logger, caches, versão WA, preset, pacer, configuração geral, migração,
publicação, FAQ de erros, segurança/manifesto) + índice em
`docs/README.md`. Cada página: o que é, dor que resolve, exemplo
copiável, opções com padrões conferidos no código, erros comuns e
limites honestos; exemplos que exigem WhatsApp real marcados como
exemplo. `docs/` e `examples/` entraram no campo `files` do
`package.json` pros links funcionarem também no pacote npm.

Conferido de verdade: 220 links relativos, nenhum quebrado; navegação
de volta ao índice em todas as páginas; `npm run check` OK; suíte
30/30; trechos locais executados (redação do logger, validação de
código/número de pareamento, resolvedor LID sem mapa, versão, álbum
vazio, preset). Pendência registrada: `index.d.ts` ainda não declara
todos os exports do `index.js` (tipos parciais; runtime é a fonte da
verdade) — completar antes de publicar.

## Não publicado — pareamento por configuração

Pedido do Ronaldo: mudar a forma que o código de pareamento chega
(QR, código aleatório ou código personalizado) sem entrar no código
da biblioteca, caçar linha e deixar o bot parado. Agora é só
configuração: `pairing: { method: 'qr' | 'code', phoneNumber,
customCode, onQr, onCode, onState }` — no painel, variável de
ambiente (`PAIRING_METHOD`/`PAIRING_PHONE`/`PAIRING_CUSTOM_CODE`,
ver `examples/pareamento.js`) e reiniciar.

- `method: 'code'` pede o código sozinho quando a conexão fica
  pronta; `method: 'qr'` nunca pede código. `requestCode()` sem
  argumentos usa a configuração; argumento explícito sobrescreve.
- Formato do código personalizado conferido no oficial 7.2.4
  (`lib/Socket/socket.js`): `requestPairingCode(phoneNumber,
  customPairingCode?)`, única validação é exatamente 8 caracteres
  (`Custom pairing code must be exactly 8 chars`); sem custom, gera
  8 caracteres Crockford aleatórios. O fork normaliza (maiúsculas,
  hífen/espaço ignorados) e aceita só letras/números, porque quem
  digita é uma pessoa no celular; avisa se tiver 0/O ou 1/I.
- Configuração errada (method inválido, `code` sem número, customCode
  fora do formato) é recusada na criação do helper, em português,
  antes de qualquer pedido ao servidor.
- Aviso honesto no README: código personalizado é conveniência, não
  segurança — quem tem código + número pareia; não usar código óbvio
  ou compartilhado.

Testado de verdade (local, mocks): 5 testes novos (customCode válido
passa normalizado ao `requestPairingCode` e dispara sozinho no
`method: 'code'`; sem customCode vai `undefined` = aleatório;
`method: 'qr'` não pede código e entrega em `onQr`; config inválida
recusada antes; `requestCode()` usa a config e inválido manual nem
chega ao oficial) — suíte em 30/30, `npm run check` OK.

Simulação / não provado ainda:
- Código personalizado digitado num celular real e aceito pelo
  servidor: só o teste no painel com número secundário prova. Aqui o
  `requestPairingCode` foi mockado; o formato segue o código oficial.

## Não publicado — pareamento (auditoria + helper)

Auditoria do pairing no oficial 7.2.4 (código instalado lido, não só
doc): o grosso já está certo — `printQRInTerminal` depreciado (QR no
`connection.update`, 1º ~60s, seguintes ~20s, refs finitas),
`companion_reg_refresh` rotacionando o adv secret e re-renderizando o
QR, `requestPairingCode` aguardando o `companion_hello` (recusa rejeita
em vez de devolver código morto) com rollback do `creds.me` provisório,
e `companion_platform_display` normalizado (exceto identidade Android,
recusada com bad-request — relato na issue #3210). Issues antigas de
QR/código (#2737/#2512) estão tratadas nessa base; #2784 é de init
queries, não de pareamento.

Correção neste fork:
- A política de reconexão ignorava `isLoggedIn`/`initiatedBy`: QR
  esgotado (408 local, não pareado) entraria em loop gerando QR pra
  sempre. Agora para como o padrão oficial; 515 pós-pareamento
  reconecta já nas primeiras tentativas e vira backoff se repetir.

Entrou:
- Helper de pareamento opt-in (`{ pairing: {...} }` ou
  `createPairingHelper`): estados em português (aguardando QR, QR com
  validade, código gerado, pareado, 515 reiniciando, fechado com causa
  traduzida), `requestCode()` com normalização/validação do número
  (DDI/DDD, zero de tronco, avisos), espera do 1º QR, single-flight,
  limite de tentativas, expiração do código e `dispose()` sem vazar
  listener/timer. Número nunca aparece inteiro no estado (mascarado).
- `printQrToTerminal`: usa `qrcode-terminal` só se o projeto já tiver;
  nenhuma dependência nova no pacote.
- Guia de pareamento em português no README (QR, código, 515, tabela
  de erros, aviso de número secundário, o que o servidor decide).

Testado de verdade (local, mocks): 9 testes novos de pareamento
(normalização, código, erro traduzido, QR opcional, estados/dispose,
single-flight, recusa, limite/expiração, política 408/515) — suíte em
25/25, `npm run check` OK.

Simulação / não provado ainda:
- Nenhum pareamento real foi feito nesta rodada: QR escaneado, código
  digitado no celular, 515 contra o servidor e recusa real só o teste
  no painel com número secundário prova.

## 0.1.0 — fase 1 (não publicado)

Base: `@whiskeysockets/baileys` 7.2.4 pinado, camada própria em `src/`.

Entrou:
- Botão interativo com nó `<native_flow v="9">` (`sendInteractive`, `sendCtaUrl`).
- Cache interno de groupMetadata ligado por padrão (single-flight,
  invalidação por evento, teto LRU, callback do usuário com prioridade).
- Reconexão embutida com backoff + jitter e classificação (para em
  401/403/411/440), com opt-out documentado.
- Store enxuto com teto fiado no `getMessage`.
- Cache de álbum citado: `getAlbumMessages` com status
  complete/partial/not-found/expired.
- Evento de view-once indisponível (`onViewOnceUnavailable`).
- Logger seguro com redação de número/JID/segredo, nível warn.
- Tetos LRU nos caches internos; versão WA que nunca regride
  (`resolveWaVersion` com cache em disco opcional).
- Resolvedor LID honesto (nunca inventa número).
- Foto de perfil/thumbnail sem sharp/jimp via FFmpeg, escada contra 406.
- Preset opt-in `panel-bot`; pacer/fila por chat opt-in sem promessa anti-ban.
- Merge profundo de `transactionOpts`/`appStateMacVerification`.
- README em português com manifesto anti-surpresa, exemplo testável,
  LICENSE MIT com atribuição.

Testado de verdade (local, 16 testes automatizados):
- LRU teto/TTL, redação do logger, classificação/backoff de reconexão,
  single-flight e invalidação do cache de grupo, store/fromMe, álbum
  (ordem, dedup, status, expiração), detecção de stub view-once, LID sem
  mapa não inventando número, versão nunca regredindo (inclusive busca
  velha e falha de rede), preset, pacer, relay do botão com nó v="9"
  (mock), montagem de config e attach via eventos (mock).
- Foto: FFmpeg real gerando JPEG quadrado e thumbnail; escada 640→512→320
  contra 406 simulado no `sock.query`.

Simulação / não provado ainda:
- Nada foi conectado a um WhatsApp real nesta fase: pareamento, envio de
  botão, cache de grupo e reconexão contra o servidor só o teste em conta
  secundária/painel prova. O botão com v="9" já foi provado antes, no bot
  do autor em Android real — aqui o relay é o mesmo desenho, testado com mock.
- Sem benchmark publicado ainda: nenhuma alegação de velocidade nesta versão.

Ficou pra fase 2:
- Prova real com bot rodando sobre o fork em painel (comparar com oficial).
- Benchmarks antes/depois com número publicado (cache de grupo, RAM).
- Helper de auth com migração automática e save ligado. (Helper de QR/pareamento entrou depois — ver entrada acima.)
- Tradutor de botão clássico, anti-chamada fino, health snapshot HTTP-less
  já existe como `sock.fork.health()` puro — expor melhor na doc.
- Nome definitivo do pacote e publicação no npm/GitHub (decisão do autor).
