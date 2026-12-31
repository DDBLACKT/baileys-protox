# Publicação e versões

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

O estado honesto deste pacote — o que ele é hoje, o que ainda não é, como a
versão dele se relaciona com a do Baileys oficial e o que falta pra publicar.
Sem maquiagem: se algo aqui disser "ainda não", é porque ainda não.

## Por que existe (dor)

Fork de biblioteca é onde a confiança mora ou morre. Quem instala um fork
precisa saber: isso está publicado onde? Qual versão do oficial tem dentro?
Se sair correção no oficial, como ela chega aqui? O número da versão promete
o quê? Página de publicação vaga ("em breve no npm!") esconde exatamente as
respostas que importam. Esta página existe pra responder direto.

## Estado atual (honesto)

- **Nome:** `baileys-protox` (Baileys Protox) — protótipo em evolução
  contínua, acompanhando as atualizações do Baileys oficial.
- **Publicado no npm**: `0.1.0` em 2026-12-20, `0.1.1` em 2026-12-21,
  `0.2.0` em 2026-12-22, `0.2.1` e `0.2.2` em 2026-12-25 e `0.2.3` em
  2026-12-28, em
  [npmjs.com/package/baileys-protox](https://www.npmjs.com/package/baileys-protox),
  instala com `npm install baileys-protox`. O código-fonte e a
  documentação completa vivem no GitHub
  ([DDBLACKT/baileys-protox](https://github.com/DDBLACKT/baileys-protox)).
- **Versão atual: `0.3.0`** (campo `version` do `package.json`, base
  oficial 7.4.0). Ela é a primeira versão preparada pra sair por
  **trusted publishing** (GitHub Actions + OIDC, sem token): o workflow
  e a tag `v0.3.0` estão prontos e a publicação acontece assim que o
  trusted publisher estiver configurado na página do pacote no npm
  (passo do autor, com 2FA — ver Publicação). Até lá, o `latest` do
  npm segue `0.2.3`.
  `0.x` aqui
  significa exatamente o que o semver diz: API ainda pode mudar sem
  cerimônia.
- **Base oficial pinada exata:** `@whiskeysockets/baileys` **`7.4.0`**, sem
  `^` nem `~` — a dependência é `"7.4.0"` cravada. O fork é uma camada fina
  em `src/` sobre o oficial; cripto, protocolo e sessão são do oficial, não
  reescritos aqui. Requer Node ≥ 20 (`engines`), é ESM (`"type": "module"`).

### Por que pin exato

Com `^7.4.0`, um `npm install` futuro poderia puxar uma versão nova do
oficial sem ninguém ter testado o fork contra ela — e comportamento de
protocolo muda entre versões. Pin exato troca conveniência por previsibilidade:
todo mundo roda exatamente a base que foi testada, e atualizar a base é um
ato deliberado (abaixo), com changelog dizendo o que mudou. O custo honesto:
correção do oficial **não** chega sozinha; ela espera o bump do pin.

## Como usar (atualizar a base quando sair Baileys novo)

Procedimento pra quem mantém o fork — **exemplo de manutenção, exige rede**
pra baixar a versão nova do oficial:

1. **Trocar o pin** no `package.json`: `"@whiskeysockets/baileys": "X.Y.Z"`
   (exata, sem `^`) e rodar `npm install`.
2. **Rodar a suíte:** `npm test` (testes locais) e `npm run check` (sintaxe
   de todos os arquivos). Teste quebrar aqui é o sistema funcionando: é o
   aviso de que o oficial mudou algo embaixo da camada.
3. **Conferir as correções upstream:** ler o changelog/release do oficial
   entre a base antiga e a nova, procurando o que afeta as peças do fork
   (pareamento, reconexão, caches, botões, LID, versão do WhatsApp Web
   embutida — o `fallback` citado em
   [versão do WhatsApp Web](versao-whatsapp-web.md) pode mudar). Se o oficial
   corrigiu algo que o fork contornava, o contorno sai ou se ajusta — fork
   fino só continua fino se não carregar remendo morto.
4. **Testar de verdade** o que a suíte local não prova (conexão real, conta
   secundária) antes de declarar a base nova boa — o `CHANGELOG.md` deste
   projeto separa "testado de verdade" de "simulação", e essa separação
   vale aqui também.
5. **Registrar no `CHANGELOG.md`** a troca de base, o que foi conferido e o
   que ficou sem prova, e bumpar a versão do fork (abaixo).

## Opções (versionamento)

| Item | Valor atual | O que significa |
| --- | --- | --- |
| Versão do fork | `0.3.0` (GitHub; npm `latest` ainda `0.2.3` até a publicação trusted) | Semver próprio do fork. `0.x` = API pode mudar; a partir de `1.0.0`, quebra de API pede major. |
| Base oficial | `@whiskeysockets/baileys` `7.4.0` pinada exata | A versão do oficial que vai dentro. Troca de base é registrada no changelog e, em geral, pede pelo menos bump minor do fork — porque comportamento herdado pode mudar mesmo sem API do fork mudar. |
| Declaração da base | `package.json` (`dependencies`) + `CHANGELOG.md` | Quem quiser saber "o que tem dentro" olha esses dois lugares; a intenção é que a base apareça também na descrição/release quando houver publicação. |
| Node | `>=20` | `engines` do `package.json`. |
| Licença | MIT | Ver abaixo. |

A regra de bump pretendida, pra ficar registrada: correção sem mudança de
comportamento = patch; função nova ou troca de base do oficial = minor;
quebra de API do fork = major (depois do 1.0). Enquanto for `0.x`, minor
pode quebrar — leia o changelog antes de atualizar.

## Publicação

A primeira versão (`0.1.0`) foi publicada no npm em 2026-12-20, com o
tarball conferido antes (`npm pack --dry-run`, conteúdo revisado) e conta
com 2FA. Metadados do `package.json` (`repository`, `homepage`, `bugs`,
autor, `publishConfig.access: public`) apontam pro GitHub.

**Trusted publishing** (publicar a partir do GitHub Actions com OIDC,
sem token guardado, provenance automática): o workflow
`.github/workflows/publish.yml` já está pronto (tag `v*` ou disparo
manual, confere tag = `package.json`, instala a base pinada, roda
check + testes e só então `npm publish`). Falta o passo que só o autor
faz, com 2FA interativo — token que bypassa 2FA recebe 403 do npm em
operação de governança, então não dá pra automatizar:

1. npmjs.com → pacote `baileys-protox` → **Settings → Trusted
   publishing** → GitHub Actions.
2. Organization or user: `DDBLACKT` · Repository: `baileys-protox` ·
   Workflow filename: `publish.yml` (só o nome, sem caminho) ·
   Environment: deixar vazio.
3. Allowed actions: marcar **Allow `npm publish`** (sem isso, config
   nova só permite staged publishing e o workflow falha).
4. Salvar e, **em até 2 dias**, disparar a publicação da `0.3.0`
   (tag `v0.3.0`): configuração nova que não completa a primeira
   publicação em 2 dias expira e precisa ser refeita.
5. Depois da primeira publicação trusted confirmada: Settings →
   Publishing access → **Require two-factor authentication and
   disallow tokens**, e revogar o token granular antigo.

### Arquivos que vão no pacote

O campo `files` do `package.json` lista exatamente:
`index.js`, `index.d.ts`, `src`, `README.md`, `CHANGELOG.md`, `LICENSE`.

Ou seja: só código, tipos, README, changelog e licença vão no tarball —
pacote leve pra quem instala. `docs/`, `examples/` e `test/` ficam fora
de propósito: a documentação completa e os exemplos vivem no GitHub
(links no README), não precisam pesar em cada `npm install`.

## Erros comuns

- **"Instalei do npm e veio outra coisa."** Confira o nome exato:
  `baileys-protox`, mantenedor `ddblackt`, página em
  [npmjs.com/package/baileys-protox](https://www.npmjs.com/package/baileys-protox).
  Nome parecido não é este projeto.
- **Atualizar o oficial por conta própria** (`npm update` forçando base
  nova): o pin exato existe pra impedir isso. Base nova sem rodar a suíte é
  comportamento não testado.
- **Tratar `0.x` como estável.** Não é. Leia o `CHANGELOG.md` a cada
  atualização enquanto for `0.x`.
- **Achar que troca de base é invisível:** mesmo sem API do fork mudar,
  protocolo e padrões do oficial mudam — por isso troca de base é bump e
  changelog, não detalhe interno.

## Limites honestos

- **Licença MIT, com atribuição:** o fork é MIT (copyright do autor e
  contribuidores) e o `LICENSE` atribui o Baileys oficial ao WhiskeySockets
  (Rajeh Taher e contribuidores), também MIT. Cripto, protocolo e sessão são
  do oficial; este fork **não é afiliado ao WhatsApp nem à Meta**.
- **Changelog honesto é compromisso, não enfeite:** cada versão separa o que
  foi testado de verdade, o que foi simulação e o que só uso real prova. Se
  um dia uma entrada não separar, cobre — é o padrão declarado do projeto.
- **Sem promessa de cadência:** base nova do oficial não significa fork
  atualizado no mesmo dia. O pin exato assume esse atraso em troca de não
  quebrar ninguém em silêncio.
- **Nome, registro e publicação são decisões futuras do autor.** Até lá,
  qualquer instrução de instalação pública deste pacote é especulação.

Veja também: [migração do oficial](migracao-do-oficial.md),
[segurança e manifesto](seguranca-e-manifesto.md),
[configuração geral](configuracao-geral.md).
