import {
  date,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * As tabelas do banco, descritas em TypeScript.
 * O Drizzle usa esta descrição para montar as consultas SQL
 * e o drizzle-kit usa para criar as tabelas no Postgres (Neon).
 *
 * Dinheiro é guardado em CENTAVOS (número inteiro): R$ 49,90 vira 4990.
 * Assim nunca aparece erro de arredondamento de centavo.
 */

/** Tudo que já entrou ou saiu do caixa da obra. */
export const lancamentos = pgTable("lancamentos", {
  id: serial("id").primaryKey(),
  /** "entrada" (entrou dinheiro) ou "saida" (saiu dinheiro) */
  tipo: text("tipo", { enum: ["entrada", "saida"] }).notNull(),
  valorCentavos: integer("valor_centavos").notNull(),
  descricao: text("descricao").notNull(),
  categoria: text("categoria").notNull(),
  /** Quem entregou (entrada) ou quem recebeu (saída) / quem lançou. */
  pessoa: text("pessoa").notNull(),
  /** Dia do lançamento, no formato AAAA-MM-DD. */
  data: date("data").notNull(),
  criadoEm: timestamp("criado_em").notNull().defaultNow(),
});

/** Contas que ainda faltam pagar. Ao marcar como paga, a pendência
 *  sai daqui e vira um lançamento de saída no caixa. */
export const pendencias = pgTable("pendencias", {
  id: serial("id").primaryKey(),
  categoria: text("categoria").notNull(),
  valorCentavos: integer("valor_centavos").notNull(),
  descricao: text("descricao").notNull(),
  /** Para quem é devido. */
  paraQuem: text("para_quem").notNull(),
  /** Vencimento opcional, no formato AAAA-MM-DD. */
  vencimento: date("vencimento"),
  criadoEm: timestamp("criado_em").notNull().defaultNow(),
});

export type Lancamento = typeof lancamentos.$inferSelect;
export type Pendencia = typeof pendencias.$inferSelect;
