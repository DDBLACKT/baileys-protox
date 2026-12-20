# Segurança e manifesto

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

O manifesto anti-surpresa deste fork e as regras de segurança que valem
para quem usa — escritas para serem **conferidas no código**, não para
serem acreditadas. Nome do pacote: `baileys-protox` (Baileys Protox).

Resumo de uma linha: é uma camada fina em `src/` sobre o Baileys oficial
pinado, sem comportamento escondido, e **sem promessa anti-ban** — porque
nenhum fork pode prometer isso.

## Por que existe (dor)

Quem roda bot de WhatsApp já viu fork que, além do prometido, seguia
canal sozinho, entrava em grupo, inseria link/assinatura nas mensagens,
baixava binário no install ou mandava dado pra servidor do autor. A
sessão do bot é a conta de uma pessoa: surpresa aqui não é inconveniente,
é comprometimento.

Este fork parte do contrário: padrão certo ligado, proteção invisível, e
nada além disso. O que está abaixo é verificável item a item.

## Como usar

Não é uma função — é como conferir e como se proteger.

### Conferir o manifesto no código

```bash
# 1) Única dependência, pinada, sem script de install:
cat package.json
#    "dependencies": { "@whiskeysockets/baileys": "7.2.4" }
#    scripts: só "check" e "test" — nenhum preinstall/install/postinstall

# 2) O código próprio é pequeno e legível:
ls src/        # um arquivo por frente (album, lid, photo, ...)
wc -l src/*.js index.js

# 3) Testes locais, sem rede WhatsApp:
npm test
npm run check
```

Procurando especificamente: não há código de seguir canal/newsletter,
entrar em grupo, enviar mensagem por conta própria, inserir link nas suas
mensagens ou mandar telemetria. A única rede que o fork faz é a do
próprio Baileys oficial com o WhatsApp — e, se **você** ligar a busca de
versão do WhatsApp Web, a função que você injetar para isso (ver
[versão do WhatsApp Web](versao-whatsapp-web.md)). O único processo
externo que o fork executa é o FFmpeg, e só quando você chama as funções
de [foto de perfil](foto-de-perfil.md).

### Proteger a sessão e os segredos

> Exemplo de `.gitignore` — ajuste aos nomes que o seu projeto usa.

```gitignore
# Sessão do WhatsApp: quem tem isto, tem a conta pareada
sessao/
sessao.sqlite
auth_info*/
*.sqlite

# Segredos do seu bot/painel
.env
```

Regras práticas:

- **Sessão não se compartilha**: nem em repositório, nem em ZIP pra
  "alguém testar", nem em print. Vazou, remova o aparelho em
  WhatsApp > Aparelhos conectados e pareie de novo.
- Chave de API, token e senha ficam em variável de ambiente/`.env` fora
  do código — nunca hardcoded, nunca dentro de pacote distribuído.
- Teste primeiro com **número secundário**. Cliente não oficial tem risco
  de restrição; não estreie pareamento nem função nova no número
  principal. Ver [pareamento](pareamento.md).

## Opções ou retorno

### Manifesto anti-surpresa (verificável)

| Compromisso | Como conferir |
|---|---|
| Sem auto-follow: não segue canal/newsletter, não entra em grupo sozinho | Nenhuma chamada desse tipo em `src/`; o preset, quando ligado, **ignora** status/canais em vez de segui-los |
| Sem link inserido nem assinatura escondida nas suas mensagens | O fork só envia o que você manda enviar (ex.: [botões interativos](botoes-interativos.md) com a sua URL) |
| Sem binário no install, sem `postinstall`, sem dependência de GitHub sem pin | `package.json`: única dependência é `@whiskeysockets/baileys` pinado em `7.2.4`; scripts são só `check`/`test` |
| Sem telemetria | Nenhum envio para servidor do autor; rede só via Baileys oficial/WhatsApp e o que você injetar |
| Changelog honesto | Cada versão separa o que foi testado de verdade, o que foi simulação e o que só o uso real prova |

### Licença e atribuição

- Este fork é **MIT** (arquivo `LICENSE` na raiz do repositório).
- Ele é uma camada sobre o **Baileys**, do WhiskeySockets (Rajeh Taher e
  contribuidores), também MIT. Criptografia, protocolo e formato de
  sessão são do Baileys oficial — a atribuição está no `LICENSE` e deve
  ser mantida ao redistribuir.
- **Sem afiliação com WhatsApp ou Meta.** É biblioteca não oficial, feita
  por terceiros, sem endosso de nenhuma das duas.

## Se não configurar

Segurança aqui não é um modo que se liga: o manifesto vale no padrão. O
que é opt-in são comportamentos visíveis (preset, pacer, pareamento
assistido), justamente para nada mudar sem você pedir — ver
[configuração geral](configuracao-geral.md) e
[preset bot de painel](preset-bot-de-painel.md).

O que **não** vem pronto e continua sendo sua responsabilidade: guardar a
sessão, guardar segredos, decidir quem pode usar comando restrito (ver
[resolvedor LID](resolvedor-lid.md)) e o que o seu bot responde.

## Erros comuns

- **Achar que código de pareamento personalizado é segurança.** Não é: é
  conveniência. Quem tiver o código + o número pareia um aparelho na
  conta. Não use código óbvio, repetido entre bots ou compartilhado em
  grupo; na dúvida, código aleatório. Ver [pareamento](pareamento.md).
- **Achar que o logger seguro substitui cuidado.** Ele redige número,
  JID e segredo conhecido nos logs do fork (ver
  [logger seguro](logger-seguro.md)), mas não protege o que o **seu**
  código imprime, nem sessão vazada, nem print que você manda.
- **Commitar a sessão "só no repositório privado".** Privado hoje não é
  garantia amanhã: clone, backup e acesso de terceiro vazam igual.
  Sessão fora do Git, sempre.
- **Confiar em fork pelo README.** Inclusive neste: confira `src/`, o
  `package.json` e os testes. O código próprio é pequeno de propósito
  para caber nessa conferência.
- **Reparear em loop depois de restrição/403.** Isso não resolve e pode
  piorar. Resolva no app oficial e entenda a causa antes. Ver
  [FAQ de erros](faq-de-erros.md).

## Limites honestos

- **Cliente não oficial tem risco de restrição da conta.** Vale para
  qualquer fork, inclusive este, e para o Baileys oficial. Ritmo de
  envio, preset e cache são higiene de funcionamento — **nada aqui é
  anti-ban nem promete ser**. Quem promete anti-ban está vendendo
  certeza que não tem.
- O fork não reescreve cripto nem protocolo: a segurança da sessão é a
  do Baileys oficial pinado. Correção de segurança do upstream só entra
  aqui quando o pin sobe e os testes passam — ver
  [publicação e versões](publicacao-e-versoes.md) e
  [migração do oficial](migracao-do-oficial.md).
- Manifesto é compromisso verificável, não auditoria externa: ninguém de
  fora auditou este código. A conferência disponível é a sua, no `src/`
  e nos testes — que rodam localmente, com mocks, sem provar
  comportamento contra o servidor real.
- Decisões do servidor (limite de aparelhos, retenção de view-once,
  renderização de botão, aceitação de foto) são da Meta e podem mudar
  sem aviso, quebrando função que ontem funcionava. As páginas de cada
  frente dizem onde isso morde.
