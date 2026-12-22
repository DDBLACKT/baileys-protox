# Documentação

[← README principal](../README.md)

Cada função tem sua própria página: clique num tópico e lá está só
aquilo, explicado inteiro — o que é, por que existe, como usar com
exemplo, todas as opções, erros comuns e limites honestos.

## Começando

- [Migração do Baileys oficial](migracao-do-oficial.md) — troca de uma
  linha, mesma sessão, sem reparear.
- [Configuração geral](configuracao-geral.md) — todas as opções do
  fork numa tabela só.
- [Pareamento](pareamento.md) — QR, código aleatório ou código
  personalizado, mudando só a configuração.
- [Preset "bot de painel"](preset-bot-de-painel.md) — perfil certo pra
  bot em painel/Termux, numa linha.

## Padrão certo já ligado

- [Cache de grupo](cache-de-grupo.md) — fim do `rate-overlimit` em grupo.
- [Reconexão embutida](reconexao.md) — caiu, voltou; deslogou, para.
- [Store / getMessage](store-getmessage.md) — fim do "aguardando esta
  mensagem".
- [Logger seguro](logger-seguro.md) — log que não vaza número nem segredo.
- [Caches e tetos](caches-e-tetos.md) — memória com limite em tudo.
- [Versão do WhatsApp Web](versao-whatsapp-web.md) — versão que nunca
  regride, fim do loop 405/428.

## Funções que todo bot reimplementa

- [Álbum citado](album-citado.md) — as fotos do álbum, mesmo com o
  quote vazio.
- [Botões interativos](botoes-interativos.md) — botão que renderiza no
  celular.
- [Foto de perfil e thumbnail](foto-de-perfil.md) — sem sharp, sem jimp.
- [Resolvedor LID](resolvedor-lid.md) — número ↔ LID sem nunca inventar.
- [View-once indisponível](view-once.md) — aviso honesto quando o
  servidor retém a mídia.
- [Pacer / fila por chat](pacer-fila-por-chat.md) — ritmo de envio por
  conversa (não é anti-ban).

## Erros, segurança e publicação

- [FAQ de erros](faq-de-erros.md) — 401, 403, 405, 408, 411, 428, 440,
  463, 515 e os sintomas clássicos.
- [Segurança e manifesto](seguranca-e-manifesto.md) — sem auto-follow,
  sem link inserido, sem telemetria; e os riscos honestos.
- [Publicação e versões](publicacao-e-versoes.md) — base pinada,
  versionamento e como publicar no npm.
- [Canal por link e mensagens duplicadas](canal-por-link-e-dedupe.md)
