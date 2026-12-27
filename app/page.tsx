import { buscarTudo } from "./actions";
import Caixa from "@/components/Caixa";
import { bancoConfigurado } from "@/lib/db";
import { pinExigido, pinLiberadoNestaSessao } from "@/lib/pin";

// O caixa muda a toda hora: a página é montada de novo a cada visita,
// nunca guardada pronta (cache) pelo servidor.
export const dynamic = "force-dynamic";

/** Data/hora do banco virando texto, para passar para a tela. */
function paraTextoIso(valor: Date | string | null): string | null {
  if (!valor) return null;
  return valor instanceof Date ? valor.toISOString() : String(valor);
}

/**
 * Página inicial. Roda no servidor: busca lançamentos, pendências,
 * apagados e histórico no banco e entrega prontos para a tela (Caixa).
 */
export default async function PaginaInicial() {
  if (!bancoConfigurado) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-stone-800">
          Controle da Ponte Rio Branco
        </h1>
        <p className="mt-4 rounded-lg border border-stone-200 bg-white p-5 text-lg">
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

  const {
    lancamentos,
    pendencias,
    lancamentosApagados,
    pendenciasApagadas,
    historico,
  } = await buscarTudo();

  return (
    <Caixa
      pinExigido={pinExigido()}
      pinLiberado={await pinLiberadoNestaSessao()}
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
      lancamentosApagados={lancamentosApagados.map((l) => ({
        id: l.id,
        tipo: l.tipo,
        valorCentavos: l.valorCentavos,
        descricao: l.descricao,
        categoria: l.categoria,
        pessoa: l.pessoa,
        data: String(l.data),
        apagadoEm: paraTextoIso(l.apagadoEm) ?? "",
      }))}
      pendenciasApagadas={pendenciasApagadas.map((p) => ({
        id: p.id,
        categoria: p.categoria,
        valorCentavos: p.valorCentavos,
        descricao: p.descricao,
        paraQuem: p.paraQuem,
        vencimento: p.vencimento ? String(p.vencimento) : null,
        apagadoEm: paraTextoIso(p.apagadoEm) ?? "",
      }))}
      historico={historico.map((h) => ({
        id: h.id,
        acao: h.acao,
        tabela: h.tabela,
        itemId: h.itemId,
        antes: h.antes ?? null,
        depois: h.depois ?? null,
        criadoEm: paraTextoIso(h.criadoEm) ?? "",
      }))}
    />
  );
}
