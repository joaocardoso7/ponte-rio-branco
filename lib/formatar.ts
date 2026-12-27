/** Funções de formatação usadas na tela inteira. */

/** 4990 -> "R$ 49,90" */
export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/**
 * Lê o valor digitado pela pessoa e devolve em centavos.
 * Aceita os jeitos que o pessoal escreve: "500", "49,90", "1.234,56",
 * "R$ 1.200". Retorna null se não der para entender.
 */
export function lerValorEmCentavos(texto: string): number | null {
  const limpo = texto.replace(/[R$\s]/g, "");
  if (!limpo) return null;

  let normalizado: string;
  if (limpo.includes(",")) {
    // Formato brasileiro: ponto separa milhar, vírgula separa centavo.
    normalizado = limpo.replace(/\./g, "").replace(",", ".");
  } else {
    normalizado = limpo;
  }

  const numero = Number(normalizado);
  if (!Number.isFinite(numero) || numero <= 0) return null;
  return Math.round(numero * 100);
}

/** 4990 -> "49,90" (para preencher o formulário ao corrigir) */
export function centavosParaTexto(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

/** "2026-12-26" -> "26/12/2026" */
export function formatarData(dataIso: string): string {
  const [ano, mes, dia] = dataIso.split("-");
  if (!ano || !mes || !dia) return dataIso;
  return `${dia}/${mes}/${ano}`;
}

/** Hoje no formato AAAA-MM-DD, para pré-preencher os formulários. */
export function hojeIso(): string {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

/**
 * Data e hora curtas no horário do Brasil, para a lixeira e o
 * histórico: "2026-12-27T02:32:00Z" -> "26/12 23:32".
 */
export function formatarDataHora(dataHoraIso: string): string {
  const data = new Date(dataHoraIso);
  if (Number.isNaN(data.getTime())) return dataHoraIso;
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(data);
  const pegar = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)?.value ?? "";
  return `${pegar("day")}/${pegar("month")} ${pegar("hour")}:${pegar("minute")}`;
}
