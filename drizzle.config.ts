import { defineConfig } from "drizzle-kit";

/**
 * Configuração do drizzle-kit: a ferramenta que lê o schema
 * (lib/schema.ts) e cria/atualiza as tabelas no banco Postgres.
 * Rode `npm run db:push` uma vez para criar as tabelas no Neon.
 */
export default defineConfig({
  schema: "./lib/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
