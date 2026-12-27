import { asc, isNull } from "drizzle-orm";

import { rotuloCategoria } from "@/lib/categorias";
import { db } from "@/lib/db";
import { formatarData } from "@/lib/formatar";
import { lancamentos } from "@/lib/schema";

export const dynamic = "force-dynamic";

/**
 * Baixar planilha: gera um arquivo CSV com todo o extrato,
 * para abrir no Excel/Google Planilhas e prestar contas.
 * Separador ";" e vírgula nos centavos, do jeito que o Excel
 * brasileiro espera. O BOM no começo faz os acentos abrirem certos.
 */
export async function GET() {
  const linhas = [
    "Data;Entrou ou saiu;O que foi;Tipo;Quem;Valor (R$)",
  ];

  if (db) {
    // Só o que está valendo: apagado não entra na planilha.
    const todos = await db
      .select()
      .from(lancamentos)
      .where(isNull(lancamentos.apagadoEm))
      .orderBy(asc(lancamentos.data), asc(lancamentos.id));

    for (const lancamento of todos) {
      const valor = (lancamento.valorCentavos / 100)
        .toFixed(2)
        .replace(".", ",");
      linhas.push(
        [
          formatarData(String(lancamento.data)),
          lancamento.tipo === "entrada" ? "Entrou" : "Saiu",
          escapar(lancamento.descricao),
          rotuloCategoria(lancamento.categoria),
          escapar(lancamento.pessoa),
          lancamento.tipo === "entrada" ? valor : `-${valor}`,
        ].join(";"),
      );
    }
  }

  const csv = "﻿" + linhas.join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="caixa-ponte-rio-branco.csv"',
    },
  });
}

function escapar(texto: string): string {
  return texto.includes(";") || texto.includes('"')
    ? `"${texto.replace(/"/g, '""')}"`
    : texto;
}
