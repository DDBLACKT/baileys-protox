# Changelog

## 0.3.0 — 2026-12-31

**Base oficial nova: `@whiskeysockets/baileys` 7.3.1 → 7.4.0** (pin
exato). Bump minor do fork: a API da camada não quebra, mas o
comportamento herdado muda bastante — é a maior release do oficial
(mais de 100 correções), com correção de segurança e nada removido da
API pública. Não precisa parear de novo.

- **Segurança (GHSA-fx4p-8mp6-vxg4)**: base64 malformado em
  thumbnail/JSON de mensagem vindo de outra pessoa podia vazar memória
  do processo (texto, chaves de sessão, tokens) pra quem recebe;
  afetava a 7.3.1 e versões antigas. Correção herdada da base, sem
  mudança de código aqui. Dependências conferidas na instalação:
  `ws@8.23.4` (a base pede `^8.23.4`; abaixo disso há quatro formas de
  sobrecarregar/derrubar o processo via WebSocket) e
  `protococktail@3.1060740457.2`. Versão embutida do WhatsApp Web:
  `2.3000.1060740457`.
- **Comportamento herdado que muda** (nada removido da API): edição que
  chega junto da mensagem vem separada em `messages.update`; reentrega
  não chega segunda vez em `messages.upsert`; nota de voz ouvida em
  grupo usa `playedTimestamp`; mudança própria em grupo LID vem
  `fromMe: true`; history sync pode duplicar em parte após reconectar
  (store próprio tem que guardar campo desconhecido); pedido esperando
  quando a conexão cai falha na hora; `connection: 'close'` espera
  salvar tokens de contato (até 30 s se o key store travar); erro em
  listener `connection.update`/`creds.update` no login é logado e o
  login continua; log com menos campos; retry para em 5; botão de
  pagamento com parâmetro cru sai com o nome do próprio flow
  (`nativeFlow.bizMode: 'compat'` volta o antigo); `connection: 'open'`
  vem um round-trip antes.
- **Helpers que o oficial absorveu — revisados, nenhum removido**
  (remover quebraria API; legado sai só em major com aviso):
  `refreshSession` vira legado opt-in (retry/sessão corrigido no
  núcleo, PR #3593; fica pra recuperação manual);
  `resolveChannelJid` continua tentando o oficial primeiro — que na
  7.4.0 voltou a resolver link de convite (PR #3594) — e a query MEX
  vira só fallback; `SeenMessages` continua útil pra duplicada de
  history sync parcial; `sendCtaUrl` com `webview: true` mantém o
  formato cru provado em aparelho (`webview_presentation: 'full'`),
  porque o `webview` tipado novo do oficial emite só
  `webview_interaction` — delegar muda o payload sem prova, então só
  depois do reteste em aparelho.
- **Tipos**: `createSessionRefresher` era exportado sem declaração no
  `index.d.ts`; agora tem tipo (e nota de legado).
- **Publicação**: primeira versão preparada pra **trusted publishing**
  (GitHub Actions + OIDC, sem token, provenance automática). Workflow
  atualizado (actions v6, npm ≥ 11.15, instala a base antes de
  check/teste, confere o tarball, disparo por tag `v*` ou manual).
  A configuração do trusted publisher no npm é passo do autor com 2FA
  interativo (token que bypassa 2FA recebe 403 em governança) e a
  primeira publicação precisa sair em até 2 dias dela — passo a passo
  em `docs/publicacao-e-versoes.md`. Até publicar, o `latest` do npm
  segue `0.2.3`.

Conferido na base instalada: exports que o fork usa
(`generateWAMessage`, `QueryIds.METADATA`, `useSqliteAuthState`),
assinaturas de `requestPairingCode`, `assertSessions` e
`newsletterMetadata` (iguais), peers opcionais (`better-sqlite3`
ganhou `^13`) e Node ≥ 20.

Testado de verdade: instalação limpa com a base 7.4.0 pinada,
`npm run check` e suíte local 38/38 (inclui FFmpeg real na foto),
`ws` resolvido em 8.23.4. Simulação: socket simulado, sem conexão
real. Só o uso real prova: sessão existente atravessando a troca de
base, botões/webview renderizando no aparelho na base nova e a
primeira publicação trusted.

## 0.2.3 — 2026-12-28

- **`sock.fork.refreshSession(jid)`** (novo, opt-in): workaround pro
  bug relatado em WhiskeySockets/Baileys#3556 — na base 7.3.x o
  retry pedido pelo destinatário reenvia com a sessão existente e a
  entrega não se recupera; forçar `assertSessions([jid], true)`
  antes do envio recuperou nos testes do relator. O helper tem
  cooldown de 60 s por destinatário e single-flight pra não martelar
  busca de prekey, e não roda sozinho. Correção de verdade é do
  upstream (esperada na 7.4.0, ainda não lançada em 28/12 — npm
  segue 7.3.1). Doc: `docs/refresh-sessao-retry.md`.
- **CI**: `publish.yml` agora instala as dependências antes de
  check/teste (antes testava sem a base pinada instalada).

Testado de verdade: check + suíte local com a base 7.3.1 instalada.
Simulação: socket simulado no helper novo. Só conta real prova:
recuperação de entrega no destinatário que pede retry.

## 0.2.2 — 2026-12-25

**Base oficial nova: `@whiskeysockets/baileys` 7.3.0 → 7.3.1** (pin
exato, lançada em 2026-12-25). A 7.3.1 é só correção de segurança:
segundo as notas oficiais, sem mudança de código necessária, sem
relogin em 7.x e nada removido da API pública. Bump patch do fork
porque não muda API nem comportamento da camada — só herda as
correções. Os 6 advisories (todos afetando ≤7.3.0) e como o fork se
relaciona com cada um:

- **GHSA-x2pr-g2wh-m7pq** (médio, reenvio pra quem não era
  destinatário): a conferência de destinatário no retry é do oficial
  e vale com o store do fork, que só entrega o proto pro `getMessage`.
  Limite das notas oficiais: após restart o oficial não lembra quem
  recebeu status — o store do fork é em memória e esvazia junto; quem
  tem `getMessage` reserva persistente e manda status pra selecionados
  deve conferir `key.participant` (documentado em
  `docs/store-getmessage.md`).
- **GHSA-pp2h-42hr-fw78** (médio, media key/segredos em log): o
  logger seguro do fork já rodava em `warn` e redigia
  token/segredo/JID, mas `mediaKey`/`directPath` em string ainda
  passavam — agora redigem também (teste novo). Log antigo de base
  ≤7.3.0: trate como privado.
- **GHSA-9xf3-r85r-v86j** e **GHSA-mxpf-29q3-gxf6** (médios, histórico
  sem limite ao descompactar, teto de 256 MB na 7.3.1): o fork não
  descompacta histórico; só indexa o que chega em
  `messaging-history.set` nos caches com teto LRU. Correção herdada
  da base, sem código novo aqui.
- **GHSA-7jgx-6q7c-cxq7** (baixo, vídeo disfarçado fazia o ffmpeg ler
  outro arquivo): a thumbnail oficial ganhou whitelist de
  formato/protocolo e timeout de 60 s. O ffmpeg da foto do fork já
  lia só de pipe com timeout de 30 s; ganhou
  `-protocol_whitelist pipe` pra fechar a mesma classe aqui.
- **GHSA-jh5r-fcvq-7393** (baixo, histórico compartilhado confundia
  número e LID de mesmos dígitos): o resolvedor do fork sempre
  distinguiu domínio (`@lid` ≠ `@s.whatsapp.net`) e nunca tratou
  dígitos iguais como mesma pessoa. Sem mudança.

Conferido na base instalada: exports que o fork usa
(`generateWAMessage`, `QueryIds.METADATA`, `useSqliteAuthState`),
assinatura do `requestPairingCode`, peer opcional `better-sqlite3`
(igual) e versão embutida do WhatsApp Web (`2.3000.1060042243`,
igual à da 7.3.0). A 7.4.0 foi anunciada como "em breve" nas notas —
quando sair, é outro rebase.

Testado de verdade: `npm run check` e suíte local 37/37 com a base
7.3.1 instalada (inclui FFmpeg real na foto, já com a whitelist, e a
redação nova de `mediaKey`/`directPath`). Simulação: socket simulado,
sem conexão real. Só o uso real prova: sessão existente atravessando
a troca de base no painel e retry/status em aparelho de verdade.

## 0.2.1 — 2026-12-25

- **`sendCtaUrl`/`ctaUrlContent` ganham `webview: true`**: o botão vira
  o `cta_url` cru com `webview_interaction: true` +
  `webview_presentation: 'full'`, que abre o link no navegador
  **interno** do WhatsApp. Formato provado em aparelho real (Android,
  conta comum, 22/12/2026, laboratório do FRIEREN BOT, `*teste
  webview2`); sem a opção, comportamento igual ao de antes (abre
  fora). O `open_webview` segue fora: aceito pelo servidor e
  descartado em silêncio pelo cliente nesse teste. Documentado em
  `docs/botoes-interativos.md`.
- Varredura da comunidade de 25/12/2026: nenhum Baileys oficial novo
  (latest segue 7.3.0), nenhuma issue/PR no Protox, e as correções
  novas do oficial desde 22/12 são internas (retry/prekey, LID,
  socket, perf) — entram no próximo rebase, não copiadas pra camada
  fina. Relatório completo fora do pacote.

## 0.2.0 — 2026-12-22

**Base oficial nova: `@whiskeysockets/baileys` 7.2.4 → 7.3.0** (pin exato,
lançada em 2026-12-22). Bump minor do fork porque troca de base muda
comportamento herdado. Inclui também as correções preparadas como 0.1.2
(abaixo), que não foram publicadas separadamente. Auth state da 7.2.4
segue valendo sem reparear, segundo as notas oficiais; nada foi removido
da API pública do oficial.

O que a 7.3.0 traz e como o fork reage:

- **Botão interativo: remendo removido.** O oficial incorporou o
  `v="9"` (#3199 reply buttons voltaram; #3241 listas voltaram; #3254
  offer buttons com envio híbrido por aparelho). `sendInteractive`/
  `sendCtaUrl` agora delegam pro `sendMessage` oficial e só normalizam
  o formato antigo do fork (`body`/`footer` `{ text }`) pro novo
  (string). `ctaUrlContent` já monta o formato novo; `BIZ_NODE_V9`
  ficou depreciado, só pra relay manual. Nova exportação:
  `normalizeInteractiveContent`.
- **Cache de grupo**: metadata agora pode trazer `suspended` e
  `allowAdminReports` (#3194/#3132); o cache do fork guarda o objeto
  como veio, sem mudança. Enviar pra grupo grande não bloqueia mais o
  bot (#2957) e LID não busca chave nova a cada envio (#3221).
- **`userDevicesCache` com chave nova** (JID completo, #3203): o teto
  LRU do fork não muda (chave opaca); quem mexe nesse cache na mão deve
  usar a chave nova. Documentado em `docs/caches-e-tetos.md`.
- **LID**: mapeamento velho é apagado quando o número troca de LID e
  LID hospedado entrou no mapa (#3170/#3133); o resolvedor honesto do
  fork usa a mesma API `lidMapping`, sem mudança.
- **Foto**: `updateCoverPhoto` oficial consertado (#3225), mas foto de
  perfil oficial continua exigindo sharp/jimp — a foto via FFmpeg do
  fork segue necessária.
- **Álbum, canal por link (#3174) e dedupe de reentrega (#2123)**:
  sem correção correspondente nas notas da 7.3.0; as peças do fork
  continuam como estavam.
- **Reconexão/pareamento**: API `autoConnect`/`reconnect` e
  `requestPairingCode` conferidas no código da 7.3.0, sem mudança de
  assinatura. Fechar o socket no `connection.update` do QR não segura
  mais o processo (#3250).
- **Correções que dispensam remendo futuro**: cor de fundo de status
  como número (#3252), tipo/duração de áudio (#3240) e headers
  customizados em mídia (#3238) entraram no oficial.
- **Segurança/higiene**: resends só pro aparelho que pediu e passando
  por `patchMessageBeforeSending` (#3237, inclui o antigo #3236),
  app state com chave duplicada não trava mais a sincronização
  (#3227; conta já travada precisa reparear uma vez), rejeição de
  binário/protobuf malformado e tag AES-GCM cortada. Aviso oficial:
  não instalar `gifted-btns` junto (código ofuscado).
- Versão embutida do WhatsApp Web: `2.3000.1060042243` (exemplo em
  `docs/versao-whatsapp-web.md` atualizado).

Testado de verdade: suíte local 37/37 e `npm run check`, com o teste de
botão reescrito (delegação pro `sendMessage`, normalização do formato
antigo e relay de compatibilidade); código oficial 7.3.0 instalado e
lido nas peças que o fork toca (interativo, caches, LID, foto, canal,
pareamento, reconexão). Simulação: socket simulado, sem conexão real.
Só o uso real prova: botão/offer renderizando com a base nova em
aparelho de verdade e sessão existente atravessando a troca de base no
painel.

## 0.1.2 — preparado em 2026-12-21, incorporado na 0.2.0 (não publicado separadamente)

Segunda varredura na comunidade (issues/PRs do oficial + fontes fora do GitHub):

- **463 (timelock) tratado**: `classifyDisconnect(463)` = `restricted`; reconexão espera 5→30 min em vez de martelar, com `onRestricted` e explicação em `explainPairingError`. Não levanta a restrição — evita prolongar (issue #2688).
- **`sock.fork.lid.isMe(jid)`**: compara contra número e LID do próprio bot; menção em grupo com número oculto vem `@lid` e comparar só com o número falhava em silêncio. Sem identidade conhecida, `false` — nunca chuta.
- **Stub de decrypt detectável**: `detectDecryptStub`/`classifyDecryptError` + callback `onDecryptStub` reconhecem `BadMac` (nome novo na 7.1+) e `Bad MAC` (antigo), sem-session e chave reusada — diagnosticar sem apagar sessão.
- **`resolveWaVersion` avisa fetch velho**: helpers oficiais devolvem versão embutida com `isLatest:false` sem lançar; novo `onStaleFetch` expõe isso em vez de loop 405/428 silencioso.

Testado de verdade: suíte local 37/37 (3 novos) e `npm run check`. Simulação: socket/stub montados à mão. Só o uso real prova: 463 de verdade e stub sob reentrega real.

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
