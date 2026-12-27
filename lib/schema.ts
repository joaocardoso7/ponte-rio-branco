import {
  date,
  integer,
  jsonb,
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
 *
 * Nada é apagado de verdade pela tela: apagar só preenche a coluna
 * `apagado_em`. O item some das listas e do saldo, mas fica guardado
 * na área "Apagados" e pode ser restaurado. Toda mudança (anotar,
 * corrigir, apagar, restaurar, marcar como pago) fica registrada
 * na tabela `historico`, com o antes e o depois.
 */

/** Tudo que já entrou ou saiu do caixa da obra. */
export const lancamentos = pgTable("lancamentos", {
  id: serial("id").primaryKey(),
  /** "entrada" (entrou dinheiro) ou "saida" (saiu dinheiro) */
  tipo: text("tipo", { enum: ["entrada", "saida"] }).notNull(),
  valorCentavos: integer("valor_centavos").notNull(),
  descricao: text("descricao").notNull(),
  categoria: text("categoria").notNull(),
  /** Quem deu o dinheiro (entrada) ou quem recebeu (saída). */
  pessoa: text("pessoa").notNull(),
  /** Dia do lançamento, no formato AAAA-MM-DD. */
  data: date("data").notNull(),
  criadoEm: timestamp("criado_em").notNull().defaultNow(),
  /** Preenchido quando apagam: vai para a lixeira, não some do banco. */
  apagadoEm: timestamp("apagado_em", { withTimezone: true }),
});

/** Contas que ainda faltam pagar. Ao marcar como paga, a pendência
 *  ganha `pago_em` e vira um lançamento de saída no caixa. */
export const pendencias = pgTable("pendencias", {
  id: serial("id").primaryKey(),
  categoria: text("categoria").notNull(),
  valorCentavos: integer("valor_centavos").notNull(),
  descricao: text("descricao").notNull(),
  /** Para quem tem que pagar. */
  paraQuem: text("para_quem").notNull(),
  /** Vencimento opcional, no formato AAAA-MM-DD. */
  vencimento: date("vencimento"),
  criadoEm: timestamp("criado_em").notNull().defaultNow(),
  /** Preenchido quando apagam sem pagar: vai para a lixeira. */
  apagadoEm: timestamp("apagado_em", { withTimezone: true }),
  /** Preenchido ao marcar como pago. Conta paga não vai para a
   *  lixeira nem pode ser restaurada (a saída já está no caixa). */
  pagoEm: timestamp("pago_em", { withTimezone: true }),
});

/**
 * Histórico de tudo que muda no caixa: quem mexeu não é registrado
 * (o sistema não tem login), mas fica guardado o que era antes e
 * como ficou depois, com dia e hora.
 */
export const historico = pgTable("historico", {
  id: serial("id").primaryKey(),
  acao: text("acao", {
    enum: ["criou", "editou", "apagou", "restaurou", "pagou"],
  }).notNull(),
  tabela: text("tabela", { enum: ["lancamentos", "pendencias"] }).notNull(),
  /** Id do lançamento ou da pendência que mudou. */
  itemId: integer("item_id"),
  /** Como o item estava antes (null quando acabou de ser criado). */
  antes: jsonb("antes").$type<Record<string, unknown> | null>(),
  /** Como o item ficou depois (null se não fizer sentido). */
  depois: jsonb("depois").$type<Record<string, unknown> | null>(),
  criadoEm: timestamp("criado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Lancamento = typeof lancamentos.$inferSelect;
export type Pendencia = typeof pendencias.$inferSelect;
export type Historico = typeof historico.$inferSelect;
