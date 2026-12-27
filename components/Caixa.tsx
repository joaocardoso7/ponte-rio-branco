"use client";

/**
 * A tela do caixa. É um componente de cliente ("use client") porque
 * precisa reagir ao toque: abrir formulário, procurar no extrato,
 * filtrar entrou/saiu. Os dados chegam prontos do servidor (page.tsx)
 * e cada botão chama uma Server Action (app/actions.ts) para gravar.
 */
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  anotarLancamento,
  anotarPendencia,
  apagarLancamento,
  apagarPendencia,
  corrigirLancamento,
  corrigirPendencia,
  marcarComoPago,
} from "@/app/actions";
import {
  CATEGORIAS,
  iconeCategoria,
  rotuloCategoria,
} from "@/lib/categorias";
import {
  centavosParaTexto,
  formatarData,
  formatarReais,
  hojeIso,
} from "@/lib/formatar";

export type LancamentoTela = {
  id: number;
  tipo: "entrada" | "saida";
  valorCentavos: number;
  descricao: string;
  categoria: string;
  pessoa: string;
  data: string;
};

export type PendenciaTela = {
  id: number;
  categoria: string;
  valorCentavos: number;
  descricao: string;
  paraQuem: string;
  vencimento: string | null;
};

type FormularioAberto =
  | { tipo: "lancamento"; movimento: "entrada" | "saida"; editando?: LancamentoTela }
  | { tipo: "pendencia"; editando?: PendenciaTela }
  | null;

type Filtro = "tudo" | "entrada" | "saida";

export default function Caixa({
  lancamentos,
  pendencias,
}: {
  lancamentos: LancamentoTela[];
  pendencias: PendenciaTela[];
}) {
  const router = useRouter();
  const [formulario, setFormulario] = useState<FormularioAberto>(null);
  const [filtro, setFiltro] = useState<Filtro>("tudo");
  const [procura, setProcura] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciarTransicao] = useTransition();

  const totalEntrou = somar(lancamentos.filter((l) => l.tipo === "entrada"));
  const totalSaiu = somar(lancamentos.filter((l) => l.tipo === "saida"));
  const emCaixa = totalEntrou - totalSaiu;
  const faltaPagar = somar(pendencias);
  const sePagarTudo = emCaixa - faltaPagar;

  const extratoVisivel = useMemo(() => {
    const termo = procura.trim().toLowerCase();
    return lancamentos.filter((l) => {
      if (filtro !== "tudo" && l.tipo !== filtro) return false;
      if (!termo) return true;
      const texto =
        `${l.descricao} ${l.pessoa} ${rotuloCategoria(l.categoria)}`.toLowerCase();
      return texto.includes(termo);
    });
  }, [lancamentos, filtro, procura]);

  const resumoPorCategoria = useMemo(() => {
    return CATEGORIAS.map((categoria) => {
      const daCategoria = lancamentos.filter(
        (l) => l.categoria === categoria.valor,
      );
      return {
        ...categoria,
        entrou: somar(daCategoria.filter((l) => l.tipo === "entrada")),
        saiu: somar(daCategoria.filter((l) => l.tipo === "saida")),
      };
    }).filter((linha) => linha.entrou > 0 || linha.saiu > 0);
  }, [lancamentos]);

  function executar(acao: () => Promise<{ ok: boolean; erro?: string }>) {
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await acao();
      if (!resultado.ok) {
        setErro(resultado.erro ?? "Algo deu errado. Tente de novo.");
        return;
      }
      setFormulario(null);
      router.refresh();
    });
  }

  function enviarFormulario(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!formulario) return;
    const dados = new FormData(evento.currentTarget);

    if (formulario.tipo === "lancamento") {
      dados.set("tipo", formulario.movimento);
      executar(() =>
        formulario.editando
          ? corrigirLancamento(formulario.editando.id, dados)
          : anotarLancamento(dados),
      );
    } else {
      executar(() =>
        formulario.editando
          ? corrigirPendencia(formulario.editando.id, dados)
          : anotarPendencia(dados),
      );
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 pb-6">
      {/* Cabeçalho */}
      <header className="overflow-hidden rounded-b-3xl bg-rio-800 text-white shadow-lg">
        <div className="px-5 pb-2 pt-6 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight">
            🌉 Caixa da Ponte
          </h1>
          <p className="mt-1 text-rio-100">
            Rio Branco · obra da comunidade, contas à vista de todos
          </p>
        </div>
        <PonteIlustracao />
      </header>

      {/* Quanto tem */}
      <section className="mt-5 rounded-3xl bg-white p-5 shadow">
        <p className="text-center text-base font-semibold text-stone-500">
          Tem em caixa agora
        </p>
        <p
          className={`text-center text-5xl font-extrabold ${
            emCaixa < 0 ? "text-red-600" : "text-rio-800"
          }`}
        >
          {formatarReais(emCaixa)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-2xl bg-rio-50 p-3">
            <p className="text-sm font-semibold text-rio-700">⬇️ Já entrou</p>
            <p className="text-xl font-bold text-rio-800">
              {formatarReais(totalEntrou)}
            </p>
          </div>
          <div className="rounded-2xl bg-red-50 p-3">
            <p className="text-sm font-semibold text-red-700">⬆️ Já saiu</p>
            <p className="text-xl font-bold text-red-700">
              {formatarReais(totalSaiu)}
            </p>
          </div>
        </div>

        {pendencias.length > 0 && (
          <div className="mt-3 rounded-2xl bg-amber-50 p-3 text-center">
            <p className="text-sm font-semibold text-amber-800">
              ⏳ Falta pagar ({pendencias.length}{" "}
              {pendencias.length === 1 ? "conta" : "contas"})
            </p>
            <p className="text-xl font-bold text-amber-800">
              {formatarReais(faltaPagar)}
            </p>
            <p className="text-sm text-amber-700">
              {sePagarTudo >= 0
                ? `Se pagar tudo agora, ainda sobram ${formatarReais(sePagarTudo)} no caixa.`
                : `Se pagar tudo agora, faltam ${formatarReais(-sePagarTudo)} no caixa.`}
            </p>
          </div>
        )}
      </section>

      {/* Botões grandes */}
      <section className="mt-5 grid grid-cols-2 gap-3">
        <button
          onClick={() =>
            setFormulario({ tipo: "lancamento", movimento: "entrada" })
          }
          className="rounded-3xl bg-rio-600 px-4 py-5 text-xl font-extrabold text-white shadow transition active:scale-95"
        >
          ⬇️ Entrou
          <br />
          dinheiro
        </button>
        <button
          onClick={() =>
            setFormulario({ tipo: "lancamento", movimento: "saida" })
          }
          className="rounded-3xl bg-red-600 px-4 py-5 text-xl font-extrabold text-white shadow transition active:scale-95"
        >
          ⬆️ Saiu
          <br />
          dinheiro
        </button>
        <button
          onClick={() => setFormulario({ tipo: "pendencia" })}
          className="col-span-2 rounded-3xl bg-madeira-500 px-4 py-4 text-lg font-extrabold text-white shadow transition active:scale-95"
        >
          ⏳ Anotar conta que falta pagar
        </button>
      </section>

      {erro && !formulario && (
        <p className="mt-4 rounded-2xl bg-red-100 p-4 text-center font-semibold text-red-800">
          {erro}
        </p>
      )}

      {/* Pendências */}
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold text-stone-800">
          ⏳ Falta pagar
        </h2>
        {pendencias.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white p-4 text-stone-500 shadow">
            Nenhuma conta pendente. 🎉
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {pendencias.map((pendencia) => (
              <li key={pendencia.id} className="rounded-2xl bg-white p-4 shadow">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold">
                      {iconeCategoria(pendencia.categoria)}{" "}
                      {pendencia.descricao}
                    </p>
                    <p className="text-sm text-stone-500">
                      {rotuloCategoria(pendencia.categoria)} · para{" "}
                      {pendencia.paraQuem}
                      {pendencia.vencimento &&
                        ` · vence ${formatarData(pendencia.vencimento)}`}
                    </p>
                  </div>
                  <p className="whitespace-nowrap text-lg font-extrabold text-amber-700">
                    {formatarReais(pendencia.valorCentavos)}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    disabled={salvando}
                    onClick={() =>
                      executar(() => marcarComoPago(pendencia.id))
                    }
                    className="rounded-xl bg-rio-600 px-4 py-2 font-bold text-white active:scale-95 disabled:opacity-50"
                  >
                    ✅ Marcar como pago
                  </button>
                  <button
                    onClick={() =>
                      setFormulario({ tipo: "pendencia", editando: pendencia })
                    }
                    className="rounded-xl bg-stone-100 px-4 py-2 font-bold text-stone-700 active:scale-95"
                  >
                    ✏️ Corrigir
                  </button>
                  <button
                    disabled={salvando}
                    onClick={() => {
                      if (
                        confirm(
                          `Apagar a conta "${pendencia.descricao}" sem pagar?`,
                        )
                      ) {
                        executar(() => apagarPendencia(pendencia.id));
                      }
                    }}
                    className="rounded-xl bg-red-50 px-4 py-2 font-bold text-red-700 active:scale-95 disabled:opacity-50"
                  >
                    🗑️ Apagar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Extrato */}
      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-stone-800">
            📒 Tudo que entrou e saiu
          </h2>
          <a
            href="/api/extrato"
            className="rounded-xl bg-stone-800 px-4 py-2 font-bold text-white active:scale-95"
          >
            ⬇️ Baixar planilha
          </a>
        </div>

        <input
          value={procura}
          onChange={(e) => setProcura(e.target.value)}
          placeholder="🔎 Procurar: nome, madeira, diesel..."
          className="campo mt-3"
        />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              ["tudo", "Tudo"],
              ["entrada", "⬇️ Entrou"],
              ["saida", "⬆️ Saiu"],
            ] as [Filtro, string][]
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              onClick={() => setFiltro(valor)}
              className={`rounded-xl px-3 py-2 font-bold active:scale-95 ${
                filtro === valor
                  ? "bg-rio-700 text-white"
                  : "bg-white text-stone-600 shadow"
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>

        {extratoVisivel.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-white p-4 text-stone-500 shadow">
            {lancamentos.length === 0
              ? "Ainda não tem nada anotado. Quando entrar ou sair dinheiro, toque num botão grande aí em cima. 👆"
              : "Nada encontrado com essa procura."}
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {extratoVisivel.map((lancamento) => (
              <li
                key={lancamento.id}
                className="rounded-2xl bg-white p-4 shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold">
                      {iconeCategoria(lancamento.categoria)}{" "}
                      {lancamento.descricao}
                    </p>
                    <p className="text-sm text-stone-500">
                      {rotuloCategoria(lancamento.categoria)} ·{" "}
                      {lancamento.tipo === "entrada"
                        ? `entregue por ${lancamento.pessoa}`
                        : `pago para ${lancamento.pessoa}`}{" "}
                      · {formatarData(lancamento.data)}
                    </p>
                  </div>
                  <p
                    className={`whitespace-nowrap text-lg font-extrabold ${
                      lancamento.tipo === "entrada"
                        ? "text-rio-700"
                        : "text-red-600"
                    }`}
                  >
                    {lancamento.tipo === "entrada" ? "+" : "−"}{" "}
                    {formatarReais(lancamento.valorCentavos)}
                  </p>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() =>
                      setFormulario({
                        tipo: "lancamento",
                        movimento: lancamento.tipo,
                        editando: lancamento,
                      })
                    }
                    className="rounded-xl bg-stone-100 px-4 py-2 font-bold text-stone-700 active:scale-95"
                  >
                    ✏️ Corrigir
                  </button>
                  <button
                    disabled={salvando}
                    onClick={() => {
                      if (
                        confirm(
                          `Apagar a anotação "${lancamento.descricao}"?`,
                        )
                      ) {
                        executar(() => apagarLancamento(lancamento.id));
                      }
                    }}
                    className="rounded-xl bg-red-50 px-4 py-2 font-bold text-red-700 active:scale-95 disabled:opacity-50"
                  >
                    🗑️ Apagar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Resumo por tipo */}
      {resumoPorCategoria.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl font-extrabold text-stone-800">
            📊 Resumo por tipo
          </h2>
          <div className="mt-3 overflow-hidden rounded-2xl bg-white shadow">
            {resumoPorCategoria.map((linha) => (
              <div
                key={linha.valor}
                className="flex items-center justify-between gap-3 border-b border-stone-100 px-4 py-3 last:border-0"
              >
                <p className="font-bold">
                  {linha.icone} {linha.rotulo}
                </p>
                <p className="text-right text-sm">
                  {linha.entrou > 0 && (
                    <span className="font-bold text-rio-700">
                      + {formatarReais(linha.entrou)}
                    </span>
                  )}
                  {linha.entrou > 0 && linha.saiu > 0 && <br />}
                  {linha.saiu > 0 && (
                    <span className="font-bold text-red-600">
                      − {formatarReais(linha.saiu)}
                    </span>
                  )}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Formulário (janela por cima da tela) */}
      {formulario && (
        <div className="fixed inset-0 z-10 flex items-end justify-center bg-black/50 sm:items-center">
          <form
            onSubmit={enviarFormulario}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-papel p-5 shadow-2xl sm:rounded-3xl"
          >
            <h2 className="text-2xl font-extrabold">
              {formulario.tipo === "pendencia"
                ? formulario.editando
                  ? "✏️ Corrigir conta a pagar"
                  : "⏳ Anotar conta que falta pagar"
                : formulario.movimento === "entrada"
                  ? formulario.editando
                    ? "✏️ Corrigir entrada"
                    : "⬇️ Entrou dinheiro"
                  : formulario.editando
                    ? "✏️ Corrigir saída"
                    : "⬆️ Saiu dinheiro"}
            </h2>

            {erro && (
              <p className="mt-3 rounded-xl bg-red-100 p-3 font-semibold text-red-800">
                {erro}
              </p>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label className="rotulo" htmlFor="valor">
                  Quanto foi? (R$)
                </label>
                <input
                  id="valor"
                  name="valor"
                  required
                  inputMode="decimal"
                  placeholder="Ex.: 500 ou 49,90"
                  defaultValue={
                    formulario.editando
                      ? centavosParaTexto(formulario.editando.valorCentavos)
                      : ""
                  }
                  className="campo text-2xl font-bold"
                />
              </div>

              <div>
                <label className="rotulo" htmlFor="descricao">
                  O que foi?
                </label>
                <input
                  id="descricao"
                  name="descricao"
                  required
                  placeholder={
                    formulario.tipo === "pendencia"
                      ? "Ex.: diária do seu Zé, 10 tábuas..."
                      : formulario.movimento === "entrada"
                        ? "Ex.: doação da festa, rifa..."
                        : "Ex.: diesel da retro, pregos..."
                  }
                  defaultValue={formulario.editando?.descricao ?? ""}
                  className="campo"
                />
              </div>

              <div>
                <label className="rotulo" htmlFor="categoria">
                  Tipo
                </label>
                <select
                  id="categoria"
                  name="categoria"
                  defaultValue={formulario.editando?.categoria ?? "outros"}
                  className="campo"
                >
                  {CATEGORIAS.map((categoria) => (
                    <option key={categoria.valor} value={categoria.valor}>
                      {categoria.icone} {categoria.rotulo}
                    </option>
                  ))}
                </select>
              </div>

              {formulario.tipo === "pendencia" ? (
                <>
                  <div>
                    <label className="rotulo" htmlFor="paraQuem">
                      Para quem é devido?
                    </label>
                    <input
                      id="paraQuem"
                      name="paraQuem"
                      required
                      placeholder="Ex.: seu Zé, serraria do centro..."
                      defaultValue={formulario.editando?.paraQuem ?? ""}
                      className="campo"
                    />
                  </div>
                  <div>
                    <label className="rotulo" htmlFor="vencimento">
                      Vence quando? (se tiver prazo)
                    </label>
                    <input
                      id="vencimento"
                      name="vencimento"
                      type="date"
                      defaultValue={formulario.editando?.vencimento ?? ""}
                      className="campo"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="rotulo" htmlFor="pessoa">
                      {formulario.movimento === "entrada"
                        ? "Quem entregou?"
                        : "Quem recebeu?"}
                    </label>
                    <input
                      id="pessoa"
                      name="pessoa"
                      required
                      placeholder="Nome da pessoa ou da loja"
                      defaultValue={formulario.editando?.pessoa ?? ""}
                      className="campo"
                    />
                  </div>
                  <div>
                    <label className="rotulo" htmlFor="data">
                      Que dia foi?
                    </label>
                    <input
                      id="data"
                      name="data"
                      type="date"
                      required
                      defaultValue={formulario.editando?.data ?? hojeIso()}
                      className="campo"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setFormulario(null);
                  setErro(null);
                }}
                className="rounded-2xl bg-stone-200 px-4 py-4 text-lg font-extrabold text-stone-700 active:scale-95"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="rounded-2xl bg-rio-600 px-4 py-4 text-lg font-extrabold text-white active:scale-95 disabled:opacity-50"
              >
                {salvando ? "Salvando..." : "✅ Salvar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

function somar(itens: { valorCentavos: number }[]): number {
  return itens.reduce((total, item) => total + item.valorCentavos, 0);
}

/** Desenho simples da ponte de madeira sobre o rio, feito em SVG. */
function PonteIlustracao() {
  return (
    <svg
      viewBox="0 0 400 90"
      className="block w-full"
      role="img"
      aria-label="Desenho de uma ponte de madeira sobre o rio"
    >
      {/* rio */}
      <path
        d="M0 68 Q 50 60 100 68 T 200 68 T 300 68 T 400 68 V90 H0 Z"
        fill="#2a9d8f"
        opacity="0.55"
      />
      <path
        d="M0 78 Q 50 71 100 78 T 200 78 T 300 78 T 400 78 V90 H0 Z"
        fill="#2a9d8f"
        opacity="0.8"
      />
      {/* margens */}
      <path d="M0 90 V58 L70 58 L95 90 Z" fill="#7a5024" />
      <path d="M400 90 V58 L330 58 L305 90 Z" fill="#7a5024" />
      {/* pilares (2 apoios no rio) */}
      <rect x="150" y="46" width="10" height="34" rx="2" fill="#96662f" />
      <rect x="240" y="46" width="10" height="34" rx="2" fill="#96662f" />
      {/* tabuleiro */}
      <rect x="40" y="40" width="320" height="9" rx="3" fill="#b07d45" />
      {/* guarda-corpo */}
      <rect x="40" y="24" width="320" height="5" rx="2" fill="#dcb98c" />
      {[55, 95, 135, 175, 215, 255, 295, 335].map((x) => (
        <rect key={x} x={x} y="24" width="5" height="18" rx="2" fill="#dcb98c" />
      ))}
    </svg>
  );
}
