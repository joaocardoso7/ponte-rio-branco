import { buscarTudo } from "./actions";
import Caixa from "@/components/Caixa";
import { bancoConfigurado } from "@/lib/db";

// O caixa muda a toda hora: a página é montada de novo a cada visita,
// nunca guardada pronta (cache) pelo servidor.
export const dynamic = "force-dynamic";

/**
 * Página inicial. Roda no servidor: busca lançamentos e pendências
 * no banco e entrega prontos para o componente da tela (Caixa).
 */
export default async function PaginaInicial() {
  if (!bancoConfigurado) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-6xl">🌉</p>
        <h1 className="mt-4 text-3xl font-extrabold text-rio-800">
          Caixa da Ponte Rio Branco
        </h1>
        <p className="mt-4 rounded-3xl bg-white p-5 text-lg shadow">
          O sistema está quase pronto: falta só ligar o banco de dados.
          <br />
          <br />
          Configure a variável <strong>DATABASE_URL</strong> (no arquivo{" "}
          <code>.env</code> ou nas configurações da Vercel), rode{" "}
          <code>npm run db:push</code> uma vez para criar as tabelas e
          recarregue esta página. O passo a passo está no README do projeto.
        </p>
      </main>
    );
  }

  const { lancamentos, pendencias } = await buscarTudo();

  return (
    <Caixa
      lancamentos={lancamentos.map((l) => ({
        id: l.id,
        tipo: l.tipo,
        valorCentavos: l.valorCentavos,
        descricao: l.descricao,
        categoria: l.categoria,
        pessoa: l.pessoa,
        data: String(l.data),
      }))}
      pendencias={pendencias.map((p) => ({
        id: p.id,
        categoria: p.categoria,
        valorCentavos: p.valorCentavos,
        descricao: p.descricao,
        paraQuem: p.paraQuem,
        vencimento: p.vencimento ? String(p.vencimento) : null,
      }))}
    />
  );
}
