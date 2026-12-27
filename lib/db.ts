import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "./schema";

/**
 * Conexão com o banco Postgres do Neon.
 *
 * A DATABASE_URL vem de variável de ambiente (.env localmente,
 * Settings > Environment Variables na Vercel) — nunca fica no código.
 *
 * Se ela não estiver configurada, `db` fica null e a página mostra
 * um aviso amigável de "falta configurar o banco" em vez de quebrar.
 */
const url = process.env.DATABASE_URL;

export const bancoConfigurado = Boolean(url);

export const db = url ? drizzle(neon(url), { schema }) : null;

/** Use dentro das ações: garante que o banco existe antes de mexer nele. */
export function exigirDb() {
  if (!db) {
    throw new Error(
      "O banco de dados ainda não foi configurado (falta a DATABASE_URL).",
    );
  }
  return db;
}
