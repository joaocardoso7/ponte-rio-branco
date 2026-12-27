import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";

/**
 * PIN para mexer no caixa.
 *
 * Ver o caixa (saldo, extrato, apagados, histórico, planilha) é
 * liberado para qualquer pessoa com o link — a ideia é transparência.
 * Já anotar, corrigir, apagar, restaurar e marcar como pago pede um
 * PIN simples, para quem só achou o link não mexer nas contas.
 *
 * O PIN de verdade fica só na variável de ambiente CAIXA_PIN
 * (Settings > Environment Variables na Vercel, ou no .env local).
 * Ele nunca aparece no código, nunca é enviado para o navegador e
 * nunca é gravado no banco.
 *
 * Se a CAIXA_PIN não estiver configurada, mexer continua liberado
 * como antes, para não travar a comunidade antes da configuração.
 * Assim que a variável é cadastrada (e um novo deploy acontece),
 * o PIN passa a ser pedido.
 *
 * Quando a pessoa acerta o PIN, o servidor grava um cookie
 * httpOnly (invisível para o JavaScript da página) com uma
 * assinatura feita a partir do próprio PIN. Nas ações seguintes,
 * o servidor confere essa assinatura antes de gravar qualquer
 * coisa. Se o PIN for trocado na Vercel, os cookies antigos
 * param de valer sozinhos. O cookie é de sessão: fechou o
 * navegador, na próxima vez pede o PIN de novo.
 */

const NOME_COOKIE = "caixa_pin_ok";

/** O PIN configurado, ou null se a variável não foi cadastrada. */
function pinConfiguradoValor(): string | null {
  const pin = process.env.CAIXA_PIN?.trim();
  return pin ? pin : null;
}

/** Tem PIN cadastrado? (Só diz sim/não, nunca revela o PIN.) */
export function pinExigido(): boolean {
  return pinConfiguradoValor() !== null;
}

/** Compara dois textos sem vazar, pelo tempo de resposta, onde diferem. */
function textosIguais(a: string, b: string): boolean {
  const resumoA = createHash("sha256").update(a).digest();
  const resumoB = createHash("sha256").update(b).digest();
  return timingSafeEqual(resumoA, resumoB);
}

/** Assinatura que vai no cookie quando o PIN é acertado. */
function assinaturaDoPin(pin: string): string {
  return createHmac("sha256", pin).update("caixa-ponte-rio-branco").digest("hex");
}

/** O PIN digitado é o certo? Sem PIN configurado, tudo passa. */
export function pinDigitadoConfere(pinDigitado: string): boolean {
  const pin = pinConfiguradoValor();
  if (!pin) return true;
  return textosIguais(pinDigitado.trim(), pin);
}

/**
 * Esta visita já digitou o PIN certo? Confere o cookie httpOnly
 * no servidor. Sem PIN configurado, considera liberado.
 */
export async function pinLiberadoNestaSessao(): Promise<boolean> {
  const pin = pinConfiguradoValor();
  if (!pin) return true;
  const guardado = (await cookies()).get(NOME_COOKIE)?.value;
  if (!guardado) return false;
  return textosIguais(guardado, assinaturaDoPin(pin));
}

/** Grava o cookie de sessão depois que o PIN é acertado. */
export async function guardarPinNaSessao(): Promise<void> {
  const pin = pinConfiguradoValor();
  if (!pin) return;
  (await cookies()).set(NOME_COOKIE, assinaturaDoPin(pin), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // Sem maxAge: é cookie de sessão, some ao fechar o navegador.
  });
}
