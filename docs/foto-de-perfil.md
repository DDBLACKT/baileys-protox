# Foto de perfil sem sharp/jimp

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Troca de foto de perfil (do próprio número ou de um grupo) e geração de
thumbnail JPEG **sem as bibliotecas pesadas sharp/jimp**, usando o FFmpeg
do sistema — que painel de bot normalmente já tem instalado.

No socket:

- `sock.fork.updateProfilePicture(targetJid, buffer, opts?)` — recorta,
  converte e envia a foto; devolve `{ size, bytes }`.
- `sock.fork.makeProfileJpeg(buffer, opts?)` — só gera o JPEG quadrado.
- `sock.fork.makeThumbnailJpeg(buffer, opts?)` — só gera o thumbnail.

As três também são exportadas do pacote (`updateProfilePicture`,
`makeProfileJpeg`, `makeThumbnailJpeg`); a versão solta de
`updateProfilePicture` recebe o socket como primeiro argumento:
`updateProfilePicture(sock, targetJid, buffer, opts?)`.

## Por que existe (dor)

O `updateProfilePicture` oficial exige sharp ou jimp só para recortar a
imagem em quadrado e gerar o JPEG no padrão que o servidor aceita. Num
painel Docker enxuto, isso é dependência nativa pesada (sharp) ou lenta
(jimp) para uma operação boba — e sem uma das duas, a função oficial
simplesmente falha.

Aqui o corte é feito no FFmpeg: escala cobrindo o quadrado, recorta o
centro, gera JPEG `yuvj420p` sem metadados. E há um segundo problema que
o oficial não trata: o servidor pode recusar a foto com
**406 `not-acceptable`** (foi o erro real visto em bot de verdade). Em vez
de desistir na primeira recusa, o fork desce uma **escada de tamanhos**
até o servidor aceitar.

## Como usar

> Exemplo — exige conexão real com o WhatsApp para trocar a foto, e
> FFmpeg instalado no ambiente.

Foto do próprio número (`targetJid` como `undefined`) e foto de grupo:

```js
import { readFile } from 'node:fs/promises';

const buffer = await readFile('./foto.png'); // PNG, JPEG etc. — o FFmpeg lê

// Próprio número:
const r1 = await sock.fork.updateProfilePicture(undefined, buffer);
console.log(`foto trocada: ${r1.size}x${r1.size}, ${r1.bytes} bytes`);

// Grupo:
const r2 = await sock.fork.updateProfilePicture('120363000000000000@g.us', buffer);
```

Só gerar os JPEGs, sem enviar (não exige conexão; exige FFmpeg):

```js
const jpeg = await sock.fork.makeProfileJpeg(buffer);          // 640x640
const thumb = await sock.fork.makeThumbnailJpeg(buffer);       // largura até 192
```

O thumbnail mantém a proporção (não recorta quadrado) e serve pra prévia
de mídia — por exemplo, o `jpegThumbnail` de uma mensagem de imagem.

## Opções ou retorno

### `sock.fork.updateProfilePicture(targetJid, buffer, opts?)`

| Parâmetro | Significado |
|---|---|
| `targetJid` | JID do grupo, ou `undefined` para o próprio número. Qualquer valor truthy é enviado como `target` do IQ — confira o JID antes |
| `buffer` | Bytes da imagem de origem, em formato que o FFmpeg leia |
| `opts.ffmpegPath` | Caminho/nome do executável do FFmpeg (padrão: `'ffmpeg'` do PATH) |
| `opts.onRefused` | Callback chamado a cada recusa com `{ size, bytes, error }` — inclusive na recusa final ou em erro que não é 406. Útil pra logar a escada |

Retorno: `{ size, bytes }` do degrau que o servidor aceitou.

A escada, na ordem (tamanho × qualidade FFmpeg `-q:v`, onde número menor =
mais qualidade):

| Degrau | `size` | qualidade (`-q:v`) |
|---|---|---|
| 1 | 640 | 10 |
| 2 | 512 | 12 |
| 3 | 320 | 12 |
| 4 | 192 | 14 |

Só desce de degrau se a recusa for 406/`not-acceptable`. Qualquer outro
erro (ex.: `forbidden`, sem permissão no grupo) é lançado na hora, sem
tentar os degraus seguintes. Se todos os degraus forem recusados com 406,
o último erro é lançado.

O envio usa o mesmo IQ `w:profile:picture` que o oficial usa por dentro —
não é um protocolo inventado.

### `makeProfileJpeg(buffer, opts?)` e `makeThumbnailJpeg(buffer, opts?)`

| Função | Opções (padrões) | Resultado |
|---|---|---|
| `makeProfileJpeg` | `size = 640`, `quality = 10`, `ffmpegPath` | `Buffer` JPEG quadrado `size×size`, recorte central, `yuvj420p`, sem metadados |
| `makeThumbnailJpeg` | `width = 192`, `quality = 12`, `ffmpegPath` | `Buffer` JPEG com largura máxima `width` (não amplia imagem menor), altura proporcional par, `yuvj420p`, sem metadados |

`quality` é a escala do FFmpeg (`-q:v`), **não** porcentagem: menor =
melhor qualidade e arquivo maior. Não confunda com o `quality: 80` de
outras bibliotecas.

Cada chamada ao FFmpeg tem timeout interno de 30 s (não configurável) e
roda com `-protocol_whitelist pipe` (entrada/saída são pipe): arquivo
disfarçado de playlist não faz o FFmpeg ler outro arquivo do disco
(mesma classe do GHSA-7jgx-6q7c-cxq7 da base 7.3.1);
passou disso, o processo é morto e a chamada rejeita.

## Se não configurar

Não há configuração global: sem `opts`, vale FFmpeg do PATH e os padrões
acima. A função só roda quando você chama — nada é trocado por conta
própria.

## Erros comuns

- **`ffmpeg não executou (ENOENT). Instale o FFmpeg ou forneça sharp/jimp.`**
  O FFmpeg não está no PATH do ambiente. Instale no painel ou passe
  `opts.ffmpegPath` apontando pro executável. Sem FFmpeg, só esta frente
  falha — o resto do fork não depende dele.
- **`ffmpeg não conseguiu processar a imagem`** — o buffer não é uma
  imagem que o FFmpeg leia (arquivo corrompido, formato exótico, buffer
  vazio) ou o processo estourou o timeout. Confira o que você está
  passando: é o buffer da imagem, não um caminho de arquivo nem uma URL.
- **Passar `quality: 90` achando que é porcentagem.** Na escala `-q:v`,
  90 é qualidade péssima. Para foto de perfil, os padrões já estão no
  ponto que o servidor costuma aceitar; mexa só se souber por quê.
- **Trocar foto de grupo sem ser admin.** O servidor recusa com erro que
  não é 406, e ele sobe direto — a escada não resolve permissão.
- **Esperar que `makeProfileJpeg` valide a imagem.** Ele devolve o JPEG
  que o FFmpeg gerar; aceitação é decisão do servidor, no envio.

## Limites honestos

- **FFmpeg é requisito** desta frente. Sem ele, erro claro — mas erro.
  Não há fallback embutido em JavaScript puro.
- **Só a prova real no servidor confirma aceitação.** A escada existe
  porque 406 acontece de verdade, mas tamanho/qualidade aceitos podem
  mudar do lado da Meta; se todos os degraus forem recusados, você recebe
  o erro, não uma foto trocada.
- O recorte é central e quadrado, sem detecção de rosto nem ajuste fino:
  foto com o assunto na borda pode cortar mal. Recorte antes se o
  enquadramento importar.
- Thumbnail é prévia, não substituto da mídia: largura máxima padrão de
  192 px, qualidade baixa de propósito.
