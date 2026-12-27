"use server";

/**
 * Server Actions: funções que rodam NO SERVIDOR, mas são chamadas
 * direto dos botões/formulários da tela, como se fossem funções comuns.
 * É aqui que o dinheiro é de fato gravado no banco.
 *
 * Antes de gravar, tudo passa pela conferência do Zod: valor maior
 * que zero, descrição preenchida, categoria válida, data no formato
 * certo. Se algo estiver errado, nada é salvo e a tela recebe o aviso.
 */
import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { VALORES_CATEGORIA } from "@/lib/categorias";
import { exigirDb } from "@/lib/db";
import { lerValorEmCentavos } from "@/lib/formatar";
import { lancamentos, pendencias } from "@/lib/schema";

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

export type ResultadoAcao = { ok: true } | { ok: false; erro: string };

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

/** Anota que entrou ou saiu dinheiro do caixa. */
export async function anotarLancamento(
  formData: FormData,
): Promise<ResultadoAcao> {
  const conferencia = conferir(esquemaLancamento, dadosDoFormulario(formData));
  if (!conferencia.ok) return conferencia;

  const db = exigirDb();
  await db.insert(lancamentos).values(conferencia.dados);
  revalidatePath("/");
  return { ok: true };
}

/** Corrige uma anotação já feita. */
export async function corrigirLancamento(
  id: number,
  formData: FormData,
): Promise<ResultadoAcao> {
  const conferencia = conferir(esquemaLancamento, dadosDoFormulario(formData));
  if (!conferencia.ok) return conferencia;

  const db = exigirDb();
  await db
    .update(lancamentos)
    .set(conferencia.dados)
    .where(eq(lancamentos.id, id));
  revalidatePath("/");
  return { ok: true };
}

/** Apaga uma anotação (a tela pede confirmação antes). */
export async function apagarLancamento(id: number): Promise<ResultadoAcao> {
  const db = exigirDb();
  await db.delete(lancamentos).where(eq(lancamentos.id, id));
  revalidatePath("/");
  return { ok: true };
}

/** Anota uma conta que ainda falta pagar. */
export async function anotarPendencia(
  formData: FormData,
): Promise<ResultadoAcao> {
  const conferencia = conferir(esquemaPendencia, dadosDoFormulario(formData));
  if (!conferencia.ok) return conferencia;

  const db = exigirDb();
  await db.insert(pendencias).values(conferencia.dados);
  revalidatePath("/");
  return { ok: true };
}

/** Corrige uma pendência (pode ser editada a qualquer momento). */
export async function corrigirPendencia(
  id: number,
  formData: FormData,
): Promise<ResultadoAcao> {
  const conferencia = conferir(esquemaPendencia, dadosDoFormulario(formData));
  if (!conferencia.ok) return conferencia;

  const db = exigirDb();
  await db
    .update(pendencias)
    .set(conferencia.dados)
    .where(eq(pendencias.id, id));
  revalidatePath("/");
  return { ok: true };
}

/** Apaga uma pendência sem pagar (a tela pede confirmação antes). */
export async function apagarPendencia(id: number): Promise<ResultadoAcao> {
  const db = exigirDb();
  await db.delete(pendencias).where(eq(pendencias.id, id));
  revalidatePath("/");
  return { ok: true };
}

/**
 * "Marcar como pago": tira a conta das pendências e lança a saída
 * no caixa de uma vez, para ninguém precisar anotar duas vezes.
 * As duas operações vão juntas (batch): ou acontecem as duas, ou nenhuma.
 */
export async function marcarComoPago(id: number): Promise<ResultadoAcao> {
  const db = exigirDb();

  const [pendencia] = await db
    .select()
    .from(pendencias)
    .where(eq(pendencias.id, id))
    .limit(1);
  if (!pendencia) return { ok: false, erro: "Essa conta não existe mais." };

  const hoje = new Date().toISOString().slice(0, 10);

  await db.batch([
    db.insert(lancamentos).values({
      tipo: "saida",
      valorCentavos: pendencia.valorCentavos,
      descricao: pendencia.descricao,
      categoria: pendencia.categoria,
      pessoa: pendencia.paraQuem,
      data: hoje,
    }),
    db.delete(pendencias).where(eq(pendencias.id, id)),
  ]);

  revalidatePath("/");
  return { ok: true };
}

/** Busca tudo que a página inicial precisa mostrar. */
export async function buscarTudo() {
  const db = exigirDb();
  const [listaLancamentos, listaPendencias] = await Promise.all([
    db
      .select()
      .from(lancamentos)
      .orderBy(desc(lancamentos.data), desc(lancamentos.id)),
    db
      .select()
      .from(pendencias)
      .orderBy(pendencias.vencimento, pendencias.id),
  ]);
  return { lancamentos: listaLancamentos, pendencias: listaPendencias };
}
