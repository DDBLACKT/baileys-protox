// Helper de pareamento (pairing): QR e código de 8 dígitos.
//
// O que o oficial já faz certo (conferido no código instalado, até a base 7.3.1):
// - printQRInTerminal virou só um aviso de deprecação; o QR chega no
//   evento connection.update ({ qr }). Refs são finitas: 1º QR vive
//   qrTimeout||60s, os seguintes qrTimeout||20s; quando acabam, fecha
//   com timedOut (408, iniciado localmente).
// - companion_reg_refresh rotaciona o adv secret e re-renderiza o QR
//   sem gastar outra ref (corrige o "QR escaneado e não pareia").
// - requestPairingCode aguarda a resposta do companion_hello: recusa
//   do servidor (bad-request, rate-overlimit) rejeita a promise em vez
//   de devolver código morto, e desfaz o creds.me provisório.
// - companion_platform_display é normalizado (nome customizado cai pra
//   Chrome/Mac OS) — exceto identidade Android, que o servidor recusa
//   com bad-request no código de pareamento (relato na issue #3210).
//
// O que faltava e este helper resolve:
// - normalização/validação do número (o oficial joga a string crua no
//   JID: "+55 11 99999-9999" vira JID inválido);
// - single-flight (duas chamadas concorrentes disputam creds.me);
// - esperar a conexão estar pronta (1º QR) antes de pedir o código,
//   em vez de chamar no escuro e tomar "Connection Closed";
// - estados claros em português e causa traduzida dos erros;
// - limite de tentativas e limpeza de listener/timer (dispose).

export class PairingError extends Error {
  constructor(message, { code = 'pairing-error', cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'PairingError';
    this.code = code;
  }
}

/**
 * Normaliza um número pro formato que o requestPairingCode espera:
 * só dígitos, com DDI, sem '+' nem zero de tronco.
 * Aceita "+55 (11) 99999-9999", "005511999999999", "011999999999"
 * (com defaultCountryCode) e devolve { phone, warnings }.
 * Lança PairingError com mensagem em português se não der pra confiar.
 */
export function normalizePairingPhoneNumber(input, { defaultCountryCode = '55' } = {}) {
  const warnings = [];
  let digits = String(input ?? '').replace(/\D/g, '');
  if (!digits) {
    throw new PairingError('Número vazio: informe DDI + DDD + número, ex.: 5511999999999.', { code: 'phone-empty' });
  }
  if (digits.startsWith('00')) digits = digits.slice(2); // prefixo internacional
  if (digits.startsWith('0')) {
    // Zero de tronco nacional: só expande se sobrar um número nacional plausível.
    const national = digits.replace(/^0+/, '');
    if (defaultCountryCode && national.length >= 10 && national.length <= 11) {
      digits = defaultCountryCode + national;
      warnings.push(`Zero inicial removido e DDI ${defaultCountryCode} assumido. Confira se o país está certo.`);
    } else {
      throw new PairingError(
        'Número começa com 0 e não dá pra saber o país. Informe com DDI, ex.: 5511999999999.',
        { code: 'phone-trunk-zero' }
      );
    }
  }
  if (digits.length < 8 || digits.length > 15) {
    throw new PairingError(
      `Número com ${digits.length} dígitos não parece válido (esperado: DDI + DDD + número, 8 a 15 dígitos). Ex.: 5511999999999.`,
      { code: 'phone-length' }
    );
  }
  if (digits.startsWith('55')) {
    // Brasil: 55 + DDD (2) + 8 (fixo) ou 9 (celular) dígitos.
    if (digits.length !== 12 && digits.length !== 13) {
      throw new PairingError(
        'Número brasileiro deve ter DDI 55 + DDD + número (12 ou 13 dígitos no total). Ex.: 5511999999999.',
        { code: 'phone-br-length' }
      );
    }
    const ddd = Number(digits.slice(2, 4));
    if (ddd < 11 || ddd > 99) {
      throw new PairingError(`DDD "${digits.slice(2, 4)}" não existe. Confira o número.`, { code: 'phone-br-ddd' });
    }
    if (digits.length === 13 && digits[4] !== '9') {
      warnings.push('Celular brasileiro de 13 dígitos normalmente começa com 9 depois do DDD. Confira se não faltou dígito.');
    }
    if (digits.length === 12) {
      warnings.push('Número de 12 dígitos: se for celular, provavelmente falta o 9 depois do DDD.');
    }
  } else if (digits.length <= 11 && defaultCountryCode && !digits.startsWith(defaultCountryCode)) {
    warnings.push(`Sem DDI reconhecido: usando "${digits}" como está. Se faltar o código do país, o pareamento falha.`);
  }
  return { phone: digits, warnings };
}

export function formatPairingCode(code) {
  const clean = String(code ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

/**
 * Valida/normaliza o código personalizado.
 * Conferido no oficial 7.3.1 (lib/Socket/socket.d.ts): a assinatura é
 * requestPairingCode(phoneNumber, customPairingCode?) e a única
 * validação dele é `customPairingCode.length !== 8` → lança
 * "Custom pairing code must be exactly 8 chars". Sem custom, ele gera
 * 8 caracteres Crockford aleatórios (bytesToCrockford(randomBytes(5)),
 * alfabeto sem 0/I/O/U). O fork é um pouco mais estrito que o oficial
 * de propósito: só letras e números (hífen/espaço ignorados, caixa
 * normalizada), porque quem digita é uma pessoa no celular — símbolo
 * ou acento passaria no oficial e travaria na tela do WhatsApp.
 */
export function validateCustomPairingCode(code) {
  if (code === undefined || code === null || code === '') return undefined;
  const clean = String(code).replace(/[-\s]/g, '').toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(clean)) {
    throw new PairingError(
      'Código personalizado inválido: deve ter exatamente 8 caracteres, só letras e números ' +
      '(hífen é ignorado). Formato: AB12-CD34. Corrija na configuração (pairing.customCode), ' +
      'não precisa mexer no código da biblioteca.',
      { code: 'custom-code-invalid' }
    );
  }
  return clean;
}

/**
 * Normaliza a configuração declarativa de pareamento — é aqui que a
 * pessoa muda o comportamento, sem tocar na biblioteca:
 *   pairing: { method: 'qr' }                                  // padrão
 *   pairing: { method: 'code', phoneNumber: '5511999999999' }   // código aleatório
 *   pairing: { method: 'code', phoneNumber, customCode: 'AB12CD34' }
 * Erro de configuração lança PairingError em português na hora de
 * criar o helper, antes de qualquer pedido ao servidor.
 */
export function normalizePairingConfig(opts = {}) {
  const methodRaw = String(opts.method ?? 'qr').toLowerCase();
  const method = methodRaw === 'codigo' || methodRaw === 'código' ? 'code' : methodRaw;
  if (method !== 'qr' && method !== 'code') {
    throw new PairingError(
      `pairing.method inválido: "${opts.method}". Use 'qr' (QR code) ou 'code' (código de 8 caracteres).`,
      { code: 'method-invalid' }
    );
  }
  // customCode pode ficar guardado mesmo com method 'qr': ele só é
  // usado se um código for pedido (automático no 'code', ou manual
  // via requestCode()). Trocar qr ↔ code é mudar uma linha da config.
  const customCode = validateCustomPairingCode(opts.customCode);
  const phoneInput = opts.phoneNumber ?? opts.phone;
  let phone;
  let phoneWarnings = [];
  if (phoneInput !== undefined && phoneInput !== null && phoneInput !== '') {
    ({ phone, warnings: phoneWarnings } = normalizePairingPhoneNumber(phoneInput, {
      defaultCountryCode: opts.defaultCountryCode
    }));
  } else if (method === 'code') {
    throw new PairingError(
      "pairing.method: 'code' precisa de pairing.phoneNumber (DDI + DDD + número, ex.: '5511999999999'). " +
      'Defina na configuração ou na variável de ambiente do seu bot.',
      { code: 'phone-required' }
    );
  }
  return { method, phone, phoneWarnings, customCode };
}

/** Traduz código de desconexão/erro de pareamento pra causa em português. */
export function explainPairingError(errorOrCode) {
  const statusCode = typeof errorOrCode === 'number'
    ? errorOrCode
    : errorOrCode?.output?.statusCode ?? errorOrCode?.statusCode;
  const message = String(errorOrCode?.message || errorOrCode || '');
  const table = {
    400: 'O servidor recusou o pedido (bad-request). Causas comuns: número sem DDI ou errado, identidade Android no código de pareamento, ou conta que não aceita esse método. Confira o número e tente por QR.',
    401: 'Sessão desconectada pelo WhatsApp (loggedOut). A credencial não serve mais: apague a sessão e pareie de novo.',
    403: 'Conta proibida/restrita pelo WhatsApp (forbidden). Reconectar ou reparear em loop só piora; resolva a restrição no app primeiro.',
    405: 'Versão do WhatsApp Web recusada (405). Atualize a versão (resolveWaVersion) e tente de novo.',
    408: 'Tempo esgotado: os QRs acabaram sem ninguém escanear, ou a conexão caiu. Gere um QR novo chamando connect() de novo — não adianta deixar em loop.',
    411: 'Incompatibilidade multi-dispositivo (411). Apague a sessão e pareie de novo.',
    428: 'Conexão fechada pelo servidor (428), muitas vezes versão velha do WhatsApp Web. Atualize a versão e tente de novo.',
    429: 'Limite de tentativas atingido (rate-overlimit). Espere alguns minutos antes de pedir outro código/QR.',
    463: 'Restrição temporária do servidor (463, timelock). Não é sessão quebrada: espere o período passar, use o app oficial normalmente e não repareie nem troque de sessão pra fugir — insistir pode prolongar.',
    440: 'Outra sessão assumiu este número (connectionReplaced). Feche a outra instância antes de ligar esta.',
    500: 'Erro interno do servidor (500). A sessão não está necessariamente ruim: tente reconectar com espera.',
    503: 'Serviço indisponível no momento (503). Espere e tente de novo.',
    515: 'Reinício esperado após parear (515 restartRequired): a conexão fecha e reabre sozinha já pareada. Não é erro.'
  };
  if (statusCode && table[statusCode]) return { statusCode, explanation: table[statusCode] };
  if (/rate-overlimit|too many/i.test(message)) return { statusCode: 429, explanation: table[429] };
  if (/bad-request/i.test(message)) return { statusCode: 400, explanation: table[400] };
  if (/connection closed/i.test(message)) {
    return {
      statusCode,
      explanation: 'A conexão fechou antes de concluir. Peça o código só depois do primeiro QR/evento de conexão, e confira se não há outra instância com a mesma sessão.'
    };
  }
  return { statusCode, explanation: message || 'Erro desconhecido no pareamento.' };
}

/**
 * QR no terminal sem dependência nova no pacote: se o projeto já tiver
 * `qrcode-terminal` instalado, usa; senão devolve false e quem chamou
 * mostra o link/instrução. Nunca instala nada sozinho.
 */
export async function printQrToTerminal(qr, { importer = (m) => import(m), write = (s) => process.stdout.write(s) } = {}) {
  try {
    const mod = await importer('qrcode-terminal');
    const generate = mod?.default?.generate || mod?.generate;
    if (!generate) return false;
    generate(qr, { small: true }, (text) => write(text + '\n'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Acompanha o pareamento de um socket e expõe estados claros.
 *
 * // Forma declarativa (recomendada): muda só a configuração.
 * const pairing = createPairingHelper(sock, {
 *   method: 'code',                    // 'qr' (padrão) ou 'code'
 *   phoneNumber: '5511999999999',      // obrigatório no method 'code'
 *   customCode: 'AB12CD34',            // opcional; sem ele, aleatório
 *   onQr: (qr) => printQrToTerminal(qr),
 *   onCode: (code) => console.log('código:', code),
 *   onState: (s) => console.log(s.message)
 * });
 * // Com method 'code', o código é pedido sozinho quando a conexão
 * // fica pronta. Com 'qr', nenhum código é pedido.
 * pairing.dispose();
 *
 * Estados: waiting-qr | qr | code-requested | code | paired |
 * restarting (515) | open | closed (com explicação em português).
 */
export function createPairingHelper(sock, {
  method,
  phoneNumber,
  phone,
  customCode,
  defaultCountryCode,
  onState,
  onQr,
  onCode,
  renderQr,
  qrTimeoutMs,
  codeTtlMs = 3 * 60_000,
  maxCodeAttempts = 3,
  readyTimeoutMs = 30_000,
  now = () => Date.now(),
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout
} = {}) {
  // Configuração validada na criação: erro de config aparece na hora,
  // com explicação, em vez de virar recusa misteriosa do servidor.
  const config = normalizePairingConfig({ method, phoneNumber, phone, customCode, defaultCountryCode });
  let state = { status: 'waiting-qr', message: 'Aguardando o WhatsApp gerar o QR/código de pareamento…' };
  let qrCount = 0;
  let codeAttempts = 0;
  let inFlightCode = null;
  let codeTimer = null;
  let readyWaiters = [];
  let disposed = false;

  const emit = (next) => {
    state = { ...next, at: now() };
    try { onState?.(state); } catch { /* callback do usuário não derruba o pareamento */ }
    return state;
  };

  const settleReady = (value) => {
    const waiters = readyWaiters;
    readyWaiters = [];
    for (const w of waiters) { clearTimeoutFn(w.timer); w.resolve(value); }
  };

  const onConnectionUpdate = (update = {}) => {
    const { connection, qr, isNewLogin, lastDisconnect } = update;
    if (qr) {
      qrCount += 1;
      settleReady(true);
      emit({
        status: 'qr',
        qr,
        qrCount,
        // 1º QR vive qrTimeout||60s, seguintes qrTimeout||20s (oficial).
        expiresInMs: qrTimeoutMs || (qrCount === 1 ? 60_000 : 20_000),
        message: `QR ${qrCount} gerado: escaneie em WhatsApp > Aparelhos conectados > Conectar um aparelho. Ele expira rápido e um novo é gerado sozinho.`
      });
      try { renderQr?.(qr, state); } catch { /* render é do usuário */ }
      try { onQr?.(qr, state); } catch { /* callback do usuário não derruba o pareamento */ }
    }
    if (isNewLogin) {
      emit({ status: 'paired', message: 'Pareado! O WhatsApp vai fechar e reabrir a conexão (515) — isso é esperado, não desligue.' });
    }
    if (connection === 'open') {
      settleReady(true);
      if (codeTimer) { clearTimeoutFn(codeTimer); codeTimer = null; }
      emit({ status: 'open', message: 'Conectado e pareado.' });
    }
    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const { explanation } = explainPairingError(lastDisconnect?.error ?? statusCode);
      if (statusCode === 515) {
        emit({ status: 'restarting', statusCode, message: explanation });
      } else {
        settleReady(false);
        emit({ status: 'closed', statusCode, message: explanation });
      }
    }
  };

  sock.ev?.on('connection.update', onConnectionUpdate);

  const waitReady = () => {
    if (qrCount > 0 || state.status === 'open') return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeoutFn(() => {
        readyWaiters = readyWaiters.filter((w) => w.timer !== timer);
        resolve(false);
      }, readyTimeoutMs);
      readyWaiters.push({ resolve, timer });
    });
  };

  // Sem argumentos, usa o que veio da configuração (phoneNumber/
  // customCode); argumento explícito vence a configuração.
  async function requestCode(phoneInput, opts = {}) {
    if (disposed) throw new PairingError('Helper de pareamento já foi descartado (dispose).', { code: 'disposed' });
    if (sock.authState?.creds?.registered || sock.user) {
      throw new PairingError('Este socket já está pareado. Pra parear outro número, use uma sessão nova.', {
        code: 'already-paired'
      });
    }
    // Valida ANTES de qualquer pedido: config errada é recusada aqui,
    // sem gastar tentativa nem falar com o servidor.
    const effectivePhone = phoneInput ?? config.phone;
    if (!effectivePhone) {
      throw new PairingError(
        "Nenhum número informado: defina pairing.phoneNumber na configuração ou passe o número em requestCode('5511999999999').",
        { code: 'phone-required' }
      );
    }
    const { phone, warnings } = phoneInput
      ? normalizePairingPhoneNumber(phoneInput, { defaultCountryCode: opts.defaultCountryCode ?? defaultCountryCode })
      : { phone: config.phone, warnings: [...config.phoneWarnings] };
    const cleanCustom = validateCustomPairingCode(
      opts.customCode !== undefined ? opts.customCode : config.customCode
    );
    if (cleanCustom && /[01IO]/.test(cleanCustom)) {
      warnings.push('O código personalizado tem 0/O ou 1/I, que se confundem na hora de digitar no celular. Considere trocar esses caracteres.');
    }
    if (inFlightCode) return inFlightCode; // single-flight
    if (codeAttempts >= maxCodeAttempts) {
      throw new PairingError(
        `Limite de ${maxCodeAttempts} pedidos de código atingido nesta sessão. Espere alguns minutos (o servidor limita) e reinicie o processo.`,
        { code: 'code-attempts-exceeded' }
      );
    }

    inFlightCode = (async () => {
      const ready = await waitReady();
      if (!ready) {
        throw new PairingError(
          'A conexão não ficou pronta pra pedir o código (nenhum QR/evento chegou). Confira rede/versão e tente de novo.',
          { code: 'not-ready' }
        );
      }
      codeAttempts += 1;
      emit({
        status: 'code-requested',
        phoneMasked: `****${phone.slice(-4)}`,
        warnings,
        message: `Pedindo código de pareamento para ****${phone.slice(-4)}…`
      });
      let raw;
      try {
        raw = await sock.requestPairingCode(phone, cleanCustom);
      } catch (error) {
        const { explanation } = explainPairingError(error);
        emit({ status: 'closed', message: explanation });
        throw new PairingError(explanation, { code: 'code-refused', cause: error });
      }
      const code = formatPairingCode(raw);
      if (codeTimer) clearTimeoutFn(codeTimer);
      codeTimer = setTimeoutFn(() => {
        if (state.status === 'code') {
          emit({ status: 'waiting-qr', message: 'O código de pareamento expirou sem ser usado. Peça outro se ainda precisar.' });
        }
      }, codeTtlMs);
      emit({
        status: 'code',
        code,
        phoneMasked: `****${phone.slice(-4)}`,
        warnings,
        expiresInMs: codeTtlMs,
        message: `Código de pareamento: ${code} — digite no WhatsApp em Aparelhos conectados > Conectar com número de telefone. Vale por poucos minutos.`
      });
      try { onCode?.(code, state); } catch { /* callback do usuário não derruba o pareamento */ }
      return code;
    })();
    try {
      return await inFlightCode;
    } finally {
      inFlightCode = null;
    }
  }

  // method 'code': pede o código sozinho assim que a conexão ficar
  // pronta (requestCode já espera o 1º QR). Se a sessão já está
  // pareada, não pede nada — pareamento é só pra sessão nova.
  if (config.method === 'code' && !sock.authState?.creds?.registered && !sock.user) {
    queueMicrotask(() => {
      if (disposed) return;
      requestCode().catch((error) => {
        if (disposed) return;
        if (state.status !== 'closed') {
          emit({ status: 'closed', message: error?.message || 'Falha ao pedir o código de pareamento.' });
        }
      });
    });
  }

  return {
    get state() { return state; },
    get qrCount() { return qrCount; },
    // Config efetiva, sem expor número inteiro nem o código customizado.
    get config() {
      return {
        method: config.method,
        phoneMasked: config.phone ? `****${config.phone.slice(-4)}` : null,
        hasCustomCode: Boolean(config.customCode)
      };
    },
    requestCode,
    dispose() {
      disposed = true;
      if (codeTimer) { clearTimeoutFn(codeTimer); codeTimer = null; }
      settleReady(false);
      if (typeof sock.ev?.off === 'function') sock.ev.off('connection.update', onConnectionUpdate);
      else if (typeof sock.ev?.removeListener === 'function') {
        sock.ev.removeListener('connection.update', onConnectionUpdate);
      }
    }
  };
}
