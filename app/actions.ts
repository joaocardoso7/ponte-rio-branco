"use server";

/**
 * Server Actions: funções que rodam NO SERVIDOR, mas são chamadas
 * direto dos botões/formulários da tela, como se fossem funções comuns.
 * É aqui que o dinheiro é de fato gravado no banco.
 *
 * Antes de gravar, tudo passa pela conferência do Zod: valor maior
 * que zero, descrição preenchida, categoria válida, data no formato
 * certo. Se algo estiver errado, nada é salvo e a tela recebe o aviso.
 *
 * Nada é apagado de verdade: apagar só marca `apagado_em` e o item
 * vai para a área "Apagados", de onde pode ser restaurado. Toda
 * mudança também fica registrada na tabela `historico`, com o
 * antes e o depois — assim, se alguém apagar ou corrigir algo por
 * engano (ou de propósito), dá para ver o que aconteceu e desfazer.
 *
 * Ver é liberado para todo mundo; mexer pede PIN (lib/pin.ts).
 * A conferência é feita aqui no servidor, no começo de cada ação
 * que altera dados — não adianta burlar a tela.
 */
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { VALORES_CATEGORIA } from "@/lib/categorias";
import { exigirDb } from "@/lib/db";
import { lerValorEmCentavos } from "@/lib/formatar";
import {
  guardarPinNaSessao,
  pinDigitadoConfere,
  pinLiberadoNestaSessao,
} from "@/lib/pin";
import {
  historico,
  lancamentos,
  pendencias,
  type Lancamento,
  type Pendencia,
} from "@/lib/schema";

const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha um dia válido.");

const valorCentavos = z
  .string()
  .transform((texto) => lerValorEmCentavos(texto))
  .refine((centavos) => centavos !== null, {
    message: "Digite um valor válido, por exemplo 150 ou 49,90.",
  })
  .transform((centavos) => centavos as number);

const esquemaLancamento = z.object({
  tipo: z.enum(["entrada", "saida"]),
  valorCentavos,
  descricao: z.string().trim().min(1, "Conte rapidinho o que foi."),
  categoria: z.enum(VALORES_CATEGORIA),
  pessoa: z
    .string()
    .trim()
    .min(1, "Escreva o nome de quem deu ou recebeu o dinheiro."),
  data: dataIso,
});

const esquemaPendencia = z.object({
  categoria: z.enum(VALORES_CATEGORIA),
  valorCentavos,
  descricao: z.string().trim().min(1, "Conte rapidinho o que é a conta."),
  paraQuem: z.string().trim().min(1, "Escreva para quem tem que pagar."),
  vencimento: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(dataIso.nullable()),
});

export type ResultadoAcao =
  | { ok: true }
  | { ok: false; erro: string; precisaPin?: boolean };

/**
 * Confere o PIN antes de mexer no caixa. Devolve o erro pronto
 * para a tela, ou null se pode seguir (PIN já digitado nesta
 * sessão, ou nenhum PIN configurado na variável CAIXA_PIN).
 */
async function conferirPinParaMexer(): Promise<ResultadoAcao | null> {
  if (await pinLiberadoNestaSessao()) return null;
  return {
    ok: false,
    erro: "Digite o PIN para mexer no caixa.",
    precisaPin: true,
  };
}

/**
 * A pessoa digitou o PIN na telinha: se estiver certo, guarda a
 * liberação na sessão (cookie httpOnly) e não pede de novo
 * enquanto o navegador ficar aberto.
 */
export async function desbloquearCaixa(
  pinDigitado: string,
): Promise<ResultadoAcao> {
  if (!pinDigitadoConfere(pinDigitado)) {
    return { ok: false, erro: "PIN errado. Tente de novo." };
  }
  await guardarPinNaSessao();
  return { ok: true };
}

function conferir<T>(
  esquema: z.ZodType<T, z.ZodTypeDef, unknown>,
  dados: unknown,
): { ok: true; dados: T } | { ok: false; erro: string } {
  const resultado = esquema.safeParse(dados);
  if (resultado.success) return { ok: true, dados: resultado.data };
  const primeiroErro =
    resultado.error.issues[0]?.message ?? "Confira os campos e tente de novo.";
  return { ok: false, erro: primeiroErro };
}

function dadosDoFormulario(formData: FormData) {
  return {
    tipo: formData.get("tipo"),
    valorCentavos: formData.get("valor"),
    descricao: formData.get("descricao"),
    categoria: formData.get("categoria"),
    pessoa: formData.get("pessoa"),
    paraQuem: formData.get("paraQuem"),
    data: formData.get("data"),
    vencimento: formData.get("vencimento") ?? undefined,
  };
}

/** Hoje no Brasil, no formato AAAA-MM-DD. */
function hojeNoBrasil(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function paraTextoIso(valor: Date | string | null): string | null {
  if (!valor) return null;
  return valor instanceof Date ? valor.toISOString() : String(valor);
}

/** "Foto" do lançamento para guardar no histórico (antes/depois). */
function fotoLancamento(lancamento: Lancamento): Record<string, unknown> {
  return {
    id: lancamento.id,
    tipo: lancamento.tipo,
    valorCentavos: lancamento.valorCentavos,
    descricao: lancamento.descricao,
    categoria: lancamento.categoria,
    pessoa: lancamento.pessoa,
    data: String(lancamento.data),
    apagadoEm: paraTextoIso(lancamento.apagadoEm),
  };
}

/** "Foto" da pendência para guardar no histórico (antes/depois). */
function fotoPendencia(pendencia: Pendencia): Record<string, unknown> {
  return {
    id: pendencia.id,
    categoria: pendencia.categoria,
    valorCentavos: pendencia.valorCentavos,
    descricao: pendencia.descricao,
    paraQuem: pendencia.paraQuem,
    vencimento: pendencia.vencimento ? String(pendencia.vencimento) : null,
    apagadoEm: paraTextoIso(pendencia.apagadoEm),
    pagoEm: paraTextoIso(pendencia.pagoEm),
  };
}

type Db = ReturnType<typeof exigirDb>;
type AcaoHistorico = "criou" | "editou" | "apagou" | "restaurou" | "pagou";

/** Monta (sem executar) o registro no histórico, para ir junto
 *  da mudança principal na mesma operação (batch). */
function montarHistorico(
  db: Db,
  acao: AcaoHistorico,
  tabela: "lancamentos" | "pendencias",
  itemId: number,
  antes: Record<string, unknown> | null,
  depois: Record<string, unknown> | null,
) {
  return db.insert(historico).values({ acao, tabela, itemId, antes, depois });
}

async function buscarLancamento(db: Db, id: number) {
  const [lancamento] = await db
    .select()
    .from(lancamentos)
    .where(eq(lancamentos.id, id))
    .limit(1);
  return lancamento ?? null;
}

async function buscarPendencia(db: Db, id: number) {
  const [pendencia] = await db
    .select()
    .from(pendencias)
    .where(eq(pendencias.id, id))
    .limit(1);
  return pendencia ?? null;
}

/** Anota que entrou ou saiu dinheiro do caixa. */
export async function anotarLancamento(
  formData: FormData,
): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const conferencia = conferir(esquemaLancamento, dadosDoFormulario(formData));
  if (!conferencia.ok) return conferencia;

  const db = exigirDb();
  const [novo] = await db
    .insert(lancamentos)
    .values(conferencia.dados)
    .returning();
  await montarHistorico(db, "criou", "lancamentos", novo.id, null, fotoLancamento(novo));
  revalidatePath("/");
  return { ok: true };
}

/** Corrige uma anotação já feita. O jeito anterior fica no histórico. */
export async function corrigirLancamento(
  id: number,
  formData: FormData,
): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const conferencia = conferir(esquemaLancamento, dadosDoFormulario(formData));
  if (!conferencia.ok) return conferencia;

  const db = exigirDb();
  const antes = await buscarLancamento(db, id);
  if (!antes || antes.apagadoEm) {
    return { ok: false, erro: "Essa anotação não existe mais." };
  }

  const depois: Lancamento = { ...antes, ...conferencia.dados };
  if (
    JSON.stringify(fotoLancamento(antes)) ===
    JSON.stringify(fotoLancamento(depois))
  ) {
    return { ok: true }; // nada mudou, não suja o histórico
  }

  await db.batch([
    db
      .update(lancamentos)
      .set(conferencia.dados)
      .where(and(eq(lancamentos.id, id), isNull(lancamentos.apagadoEm))),
    montarHistorico(
      db,
      "editou",
      "lancamentos",
      id,
      fotoLancamento(antes),
      fotoLancamento(depois),
    ),
  ]);
  revalidatePath("/");
  return { ok: true };
}

/** Apaga uma anotação: ela vai para "Apagados" e pode voltar. */
export async function apagarLancamento(id: number): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const db = exigirDb();
  const antes = await buscarLancamento(db, id);
  if (!antes || antes.apagadoEm) {
    return { ok: false, erro: "Essa anotação não existe mais." };
  }

  const agora = new Date();
  await db.batch([
    db
      .update(lancamentos)
      .set({ apagadoEm: agora })
      .where(and(eq(lancamentos.id, id), isNull(lancamentos.apagadoEm))),
    montarHistorico(
      db,
      "apagou",
      "lancamentos",
      id,
      fotoLancamento(antes),
      fotoLancamento({ ...antes, apagadoEm: agora }),
    ),
  ]);
  revalidatePath("/");
  return { ok: true };
}

/** Traz de volta uma anotação que estava em "Apagados". */
export async function restaurarLancamento(id: number): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const db = exigirDb();
  const antes = await buscarLancamento(db, id);
  if (!antes || !antes.apagadoEm) {
    return { ok: false, erro: "Essa anotação não está nos apagados." };
  }

  await db.batch([
    db
      .update(lancamentos)
      .set({ apagadoEm: null })
      .where(and(eq(lancamentos.id, id), isNotNull(lancamentos.apagadoEm))),
    montarHistorico(
      db,
      "restaurou",
      "lancamentos",
      id,
      fotoLancamento(antes),
      fotoLancamento({ ...antes, apagadoEm: null }),
    ),
  ]);
  revalidatePath("/");
  return { ok: true };
}

/** Anota uma conta que ainda falta pagar. */
export async function anotarPendencia(
  formData: FormData,
): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const conferencia = conferir(esquemaPendencia, dadosDoFormulario(formData));
  if (!conferencia.ok) return conferencia;

  const db = exigirDb();
  const [nova] = await db
    .insert(pendencias)
    .values(conferencia.dados)
    .returning();
  await montarHistorico(db, "criou", "pendencias", nova.id, null, fotoPendencia(nova));
  revalidatePath("/");
  return { ok: true };
}

/** Corrige uma pendência. O jeito anterior fica no histórico. */
export async function corrigirPendencia(
  id: number,
  formData: FormData,
): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const conferencia = conferir(esquemaPendencia, dadosDoFormulario(formData));
  if (!conferencia.ok) return conferencia;

  const db = exigirDb();
  const antes = await buscarPendencia(db, id);
  if (!antes || antes.apagadoEm || antes.pagoEm) {
    return { ok: false, erro: "Essa conta não existe mais." };
  }

  const depois: Pendencia = { ...antes, ...conferencia.dados };
  if (
    JSON.stringify(fotoPendencia(antes)) ===
    JSON.stringify(fotoPendencia(depois))
  ) {
    return { ok: true };
  }

  await db.batch([
    db
      .update(pendencias)
      .set(conferencia.dados)
      .where(
        and(
          eq(pendencias.id, id),
          isNull(pendencias.apagadoEm),
          isNull(pendencias.pagoEm),
        ),
      ),
    montarHistorico(
      db,
      "editou",
      "pendencias",
      id,
      fotoPendencia(antes),
      fotoPendencia(depois),
    ),
  ]);
  revalidatePath("/");
  return { ok: true };
}

/** Apaga uma pendência sem pagar: vai para "Apagados" e pode voltar. */
export async function apagarPendencia(id: number): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const db = exigirDb();
  const antes = await buscarPendencia(db, id);
  if (!antes || antes.apagadoEm || antes.pagoEm) {
    return { ok: false, erro: "Essa conta não existe mais." };
  }

  const agora = new Date();
  await db.batch([
    db
      .update(pendencias)
      .set({ apagadoEm: agora })
      .where(
        and(
          eq(pendencias.id, id),
          isNull(pendencias.apagadoEm),
          isNull(pendencias.pagoEm),
        ),
      ),
    montarHistorico(
      db,
      "apagou",
      "pendencias",
      id,
      fotoPendencia(antes),
      fotoPendencia({ ...antes, apagadoEm: agora }),
    ),
  ]);
  revalidatePath("/");
  return { ok: true };
}

/** Traz de volta uma conta que estava em "Apagados". */
export async function restaurarPendencia(id: number): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const db = exigirDb();
  const antes = await buscarPendencia(db, id);
  if (!antes || !antes.apagadoEm || antes.pagoEm) {
    return { ok: false, erro: "Essa conta não está nos apagados." };
  }

  await db.batch([
    db
      .update(pendencias)
      .set({ apagadoEm: null })
      .where(
        and(
          eq(pendencias.id, id),
          isNotNull(pendencias.apagadoEm),
          isNull(pendencias.pagoEm),
        ),
      ),
    montarHistorico(
      db,
      "restaurou",
      "pendencias",
      id,
      fotoPendencia(antes),
      fotoPendencia({ ...antes, apagadoEm: null }),
    ),
  ]);
  revalidatePath("/");
  return { ok: true };
}

/**
 * "Marcar como pago": lança a saída no caixa e dá baixa na conta
 * de uma vez, para ninguém precisar anotar duas vezes. A conta não
 * é apagada: ganha `pago_em`, some do "Falta pagar" e não vai para
 * a lixeira (restaurar duplicaria a saída). Fica tudo no histórico.
 * As operações vão juntas (batch): ou acontecem todas, ou nenhuma.
 */
export async function marcarComoPago(id: number): Promise<ResultadoAcao> {
  const bloqueioPin = await conferirPinParaMexer();
  if (bloqueioPin) return bloqueioPin;

  const db = exigirDb();

  const pendencia = await buscarPendencia(db, id);
  if (!pendencia || pendencia.apagadoEm || pendencia.pagoEm) {
    return { ok: false, erro: "Essa conta não existe mais." };
  }

  const agora = new Date();
  const saida = {
    tipo: "saida" as const,
    valorCentavos: pendencia.valorCentavos,
    descricao: pendencia.descricao,
    categoria: pendencia.categoria,
    pessoa: pendencia.paraQuem,
    data: hojeNoBrasil(),
  };

  await db.batch([
    db.insert(lancamentos).values(saida),
    db
      .update(pendencias)
      .set({ pagoEm: agora })
      .where(
        and(
          eq(pendencias.id, id),
          isNull(pendencias.apagadoEm),
          isNull(pendencias.pagoEm),
        ),
      ),
    montarHistorico(db, "pagou", "pendencias", id, fotoPendencia(pendencia), {
      ...fotoPendencia({ ...pendencia, pagoEm: agora }),
      lancamentoCriado: saida,
    }),
  ]);

  revalidatePath("/");
  return { ok: true };
}

/** Busca tudo que a página inicial precisa mostrar. */
export async function buscarTudo() {
  const db = exigirDb();
  const [
    listaLancamentos,
    listaPendencias,
    lancamentosApagados,
    pendenciasApagadas,
    listaHistorico,
  ] = await Promise.all([
    db
      .select()
      .from(lancamentos)
      .where(isNull(lancamentos.apagadoEm))
      .orderBy(desc(lancamentos.data), desc(lancamentos.id)),
    db
      .select()
      .from(pendencias)
      .where(and(isNull(pendencias.apagadoEm), isNull(pendencias.pagoEm)))
      .orderBy(pendencias.vencimento, pendencias.id),
    db
      .select()
      .from(lancamentos)
      .where(isNotNull(lancamentos.apagadoEm))
      .orderBy(desc(lancamentos.apagadoEm), desc(lancamentos.id)),
    db
      .select()
      .from(pendencias)
      .where(and(isNotNull(pendencias.apagadoEm), isNull(pendencias.pagoEm)))
      .orderBy(desc(pendencias.apagadoEm), desc(pendencias.id)),
    db
      .select()
      .from(historico)
      .orderBy(desc(historico.criadoEm), desc(historico.id))
      .limit(100),
  ]);
  return {
    lancamentos: listaLancamentos,
    pendencias: listaPendencias,
    lancamentosApagados,
    pendenciasApagadas,
    historico: listaHistorico,
  };
}
