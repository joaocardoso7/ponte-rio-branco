"use client";

/**
 * A tela do caixa. É um componente de cliente ("use client") porque
 * precisa reagir ao toque: abrir formulário, procurar no extrato,
 * filtrar entrou/saiu. Os dados chegam prontos do servidor (page.tsx)
 * e cada botão chama uma Server Action (app/actions.ts) para gravar.
 *
 * Ver é liberado; mexer pede PIN. Os botões continuam visíveis para
 * todo mundo — ao tocar em um deles, se o PIN ainda não foi digitado
 * nesta sessão, aparece a telinha do PIN antes de qualquer coisa.
 * A conferência de verdade é no servidor (lib/pin.ts); aqui é só a
 * parte de pedir e mostrar o aviso.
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
  desbloquearCaixa,
  marcarComoPago,
  restaurarLancamento,
  restaurarPendencia,
} from "@/app/actions";
import { CATEGORIAS, rotuloCategoria } from "@/lib/categorias";
import {
  centavosParaTexto,
  formatarData,
  formatarDataHora,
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

/** Lançamento apagado: fica guardado na área "Apagados". */
export type LancamentoApagadoTela = LancamentoTela & { apagadoEm: string };

/** Conta apagada sem pagar: também fica em "Apagados". */
export type PendenciaApagadaTela = PendenciaTela & { apagadoEm: string };

/** Uma linha do histórico: o que mudou, antes e depois. */
export type HistoricoTela = {
  id: number;
  acao: "criou" | "editou" | "apagou" | "restaurou" | "pagou";
  tabela: "lancamentos" | "pendencias";
  itemId: number | null;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  criadoEm: string;
};

type FormularioAberto =
  | { tipo: "lancamento"; movimento: "entrada" | "saida"; editando?: LancamentoTela }
  | { tipo: "pendencia"; editando?: PendenciaTela }
  | null;

type Filtro = "tudo" | "entrada" | "saida";

export default function Caixa({
  pinExigido,
  pinLiberado: pinLiberadoInicial,
  lancamentos,
  pendencias,
  lancamentosApagados,
  pendenciasApagadas,
  historico,
}: {
  /** Tem PIN cadastrado no servidor? (Nunca o PIN em si.) */
  pinExigido: boolean;
  /** Esta sessão já digitou o PIN certo? */
  pinLiberado: boolean;
  lancamentos: LancamentoTela[];
  pendencias: PendenciaTela[];
  lancamentosApagados: LancamentoApagadoTela[];
  pendenciasApagadas: PendenciaApagadaTela[];
  historico: HistoricoTela[];
}) {
  const router = useRouter();
  const [formulario, setFormulario] = useState<FormularioAberto>(null);
  const [filtro, setFiltro] = useState<Filtro>("tudo");
  const [procura, setProcura] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciarTransicao] = useTransition();
  const [pinLiberado, setPinLiberado] = useState(pinLiberadoInicial);
  // O que a pessoa queria fazer quando o PIN foi pedido: depois de
  // acertar, continua de onde parou, sem precisar tocar de novo.
  const [pedindoPin, setPedindoPin] = useState<{
    aoLiberar: () => void;
  } | null>(null);
  const [pinDigitado, setPinDigitado] = useState("");
  const [erroPin, setErroPin] = useState<string | null>(null);
  const [conferindoPin, setConferindoPin] = useState(false);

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

  /**
   * Porta de entrada de tudo que mexe no caixa: se tem PIN e ele
   * ainda não foi digitado nesta sessão, pede o PIN primeiro e só
   * depois faz o que a pessoa tocou.
   */
  function mexer(aoLiberar: () => void) {
    if (!pinExigido || pinLiberado) {
      aoLiberar();
      return;
    }
    setPinDigitado("");
    setErroPin(null);
    setPedindoPin({ aoLiberar });
  }

  async function enviarPin(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!pedindoPin || conferindoPin) return;
    setConferindoPin(true);
    setErroPin(null);
    try {
      const resultado = await desbloquearCaixa(pinDigitado);
      if (!resultado.ok) {
        setErroPin(resultado.erro);
        setPinDigitado("");
        return;
      }
      const { aoLiberar } = pedindoPin;
      setPinLiberado(true);
      setPedindoPin(null);
      setPinDigitado("");
      aoLiberar();
    } catch {
      setErroPin("Algo deu errado. Tente de novo.");
    } finally {
      setConferindoPin(false);
    }
  }

  function executar(
    acao: () => Promise<{ ok: boolean; erro?: string; precisaPin?: boolean }>,
  ) {
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await acao();
      if (!resultado.ok) {
        if (resultado.precisaPin) {
          // O servidor barrou (ex.: sessão venceu com o formulário
          // aberto): pede o PIN e a pessoa tenta salvar de novo.
          setPinLiberado(false);
          setPinDigitado("");
          setErroPin(null);
          setPedindoPin({ aoLiberar: () => {} });
          return;
        }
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
      <header className="border-b border-stone-200 py-6 text-center">
        <h1 className="text-xl font-bold text-stone-800">
          Controle da Ponte Rio Branco
        </h1>
        <p className="mt-1 text-stone-500">
          Entradas, saídas e contas a pagar da obra
        </p>
      </header>

      {/* Botões grandes */}
      <section className="mt-5 grid grid-cols-2 gap-3">
        <button
          onClick={() =>
            mexer(() =>
              setFormulario({ tipo: "lancamento", movimento: "entrada" }),
            )
          }
          className="rounded-lg bg-rio-600 px-4 py-5 text-xl font-bold text-white transition active:scale-95"
        >
          Entrou dinheiro
        </button>
        <button
          onClick={() =>
            mexer(() =>
              setFormulario({ tipo: "lancamento", movimento: "saida" }),
            )
          }
          className="rounded-lg bg-red-600 px-4 py-5 text-xl font-bold text-white transition active:scale-95"
        >
          Saiu dinheiro
        </button>
        <button
          onClick={() => mexer(() => setFormulario({ tipo: "pendencia" }))}
          className="col-span-2 rounded-lg bg-madeira-500 px-4 py-4 text-lg font-bold text-white transition active:scale-95"
        >
          Anotar conta a pagar
        </button>
      </section>

      {/* Quanto tem */}
      <section className="mt-5 rounded-lg border border-stone-200 bg-white p-5">
        <p className="text-center text-base font-semibold text-stone-500">
          Dinheiro em caixa
        </p>
        <p
          className={`text-center text-5xl font-bold ${
            emCaixa < 0 ? "text-red-600" : "text-rio-800"
          }`}
        >
          {formatarReais(emCaixa)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-lg bg-rio-50 p-3">
            <p className="text-sm font-semibold text-rio-700">Já entrou</p>
            <p className="text-xl font-bold text-rio-800">
              {formatarReais(totalEntrou)}
            </p>
          </div>
          <div className="rounded-lg bg-red-50 p-3">
            <p className="text-sm font-semibold text-red-700">Já saiu</p>
            <p className="text-xl font-bold text-red-700">
              {formatarReais(totalSaiu)}
            </p>
          </div>
        </div>

        {pendencias.length > 0 && (
          <div className="mt-3 rounded-lg bg-amber-50 p-3 text-center">
            <p className="text-sm font-semibold text-amber-800">
              Falta pagar ({pendencias.length}{" "}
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

      {erro && !formulario && (
        <p className="mt-4 rounded-lg bg-red-100 p-4 text-center font-semibold text-red-800">
          {erro}
        </p>
      )}

      {/* Pendências */}
      <section className="mt-8">
        <h2 className="text-xl font-bold text-stone-800">
          Falta pagar
        </h2>
        {pendencias.length === 0 ? (
          <p className="mt-2 rounded-lg border border-stone-200 bg-white p-4 text-stone-500">
            Nenhuma conta pendente.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {pendencias.map((pendencia) => (
              <li key={pendencia.id} className="rounded-lg border border-stone-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold">
                      {pendencia.descricao}
                    </p>
                    <p className="text-sm text-stone-500">
                      {rotuloCategoria(pendencia.categoria)} ·{" "}
                      {pendencia.paraQuem}
                      {pendencia.vencimento &&
                        ` · vence ${formatarData(pendencia.vencimento)}`}
                    </p>
                  </div>
                  <p className="whitespace-nowrap text-lg font-bold text-amber-700">
                    {formatarReais(pendencia.valorCentavos)}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    disabled={salvando}
                    onClick={() =>
                      mexer(() => executar(() => marcarComoPago(pendencia.id)))
                    }
                    className="rounded-xl bg-rio-600 px-4 py-2 font-bold text-white active:scale-95 disabled:opacity-50"
                  >
                    Marcar como pago
                  </button>
                  <button
                    onClick={() =>
                      mexer(() =>
                        setFormulario({ tipo: "pendencia", editando: pendencia }),
                      )
                    }
                    className="rounded-xl bg-stone-100 px-4 py-2 font-bold text-stone-700 active:scale-95"
                  >
                    Corrigir
                  </button>
                  <button
                    disabled={salvando}
                    onClick={() =>
                      mexer(() => {
                        if (
                          confirm(
                            `Apagar a conta "${pendencia.descricao}" sem pagar? Ela vai para "Apagados" e dá para restaurar depois.`,
                          )
                        ) {
                          executar(() => apagarPendencia(pendencia.id));
                        }
                      })
                    }
                    className="rounded-xl bg-red-50 px-4 py-2 font-bold text-red-700 active:scale-95 disabled:opacity-50"
                  >
                    Apagar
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
          <h2 className="text-xl font-bold text-stone-800">
            Entradas e saídas
          </h2>
          <a
            href="/api/extrato"
            className="rounded-xl bg-stone-800 px-4 py-2 font-bold text-white active:scale-95"
          >
            Baixar planilha
          </a>
        </div>

        <input
          value={procura}
          onChange={(e) => setProcura(e.target.value)}
          placeholder="Procurar: nome, madeira, diesel..."
          className="campo mt-3"
        />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              ["tudo", "Tudo"],
              ["entrada", "Entrou"],
              ["saida", "Saiu"],
            ] as [Filtro, string][]
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              onClick={() => setFiltro(valor)}
              className={`rounded-xl px-3 py-2 font-bold active:scale-95 ${
                filtro === valor
                  ? "bg-rio-700 text-white"
                  : "border border-stone-200 bg-white text-stone-600"
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>

        {extratoVisivel.length === 0 ? (
          <p className="mt-3 rounded-lg border border-stone-200 bg-white p-4 text-stone-500">
            {lancamentos.length === 0
              ? "Nenhum lançamento ainda."
              : "Nada encontrado com essa procura."}
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {extratoVisivel.map((lancamento) => (
              <li
                key={lancamento.id}
                className="rounded-lg border border-stone-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold">
                      {lancamento.descricao}
                    </p>
                    <p className="text-sm text-stone-500">
                      {rotuloCategoria(lancamento.categoria)} ·{" "}
                      {lancamento.pessoa} · {formatarData(lancamento.data)}
                    </p>
                  </div>
                  <p
                    className={`whitespace-nowrap text-lg font-bold ${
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
                      mexer(() =>
                        setFormulario({
                          tipo: "lancamento",
                          movimento: lancamento.tipo,
                          editando: lancamento,
                        }),
                      )
                    }
                    className="rounded-xl bg-stone-100 px-4 py-2 font-bold text-stone-700 active:scale-95"
                  >
                    Corrigir
                  </button>
                  <button
                    disabled={salvando}
                    onClick={() =>
                      mexer(() => {
                        if (
                          confirm(
                            `Apagar a anotação "${lancamento.descricao}"? Ela vai para "Apagados" e dá para restaurar depois.`,
                          )
                        ) {
                          executar(() => apagarLancamento(lancamento.id));
                        }
                      })
                    }
                    className="rounded-xl bg-red-50 px-4 py-2 font-bold text-red-700 active:scale-95 disabled:opacity-50"
                  >
                    Apagar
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
          <h2 className="text-xl font-bold text-stone-800">
            Resumo por tipo
          </h2>
          <div className="mt-3 overflow-hidden rounded-lg border border-stone-200 bg-white">
            {resumoPorCategoria.map((linha) => (
              <div
                key={linha.valor}
                className="flex items-center justify-between gap-3 border-b border-stone-100 px-4 py-3 last:border-0"
              >
                <p className="font-bold">
                  {linha.rotulo}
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

      {/* Apagados (lixeira): nada some de verdade */}
      <details className="mt-10 rounded-lg border border-stone-200 bg-white">
        <summary className="cursor-pointer px-4 py-4 text-lg font-bold text-stone-700">
          Apagados ({lancamentosApagados.length + pendenciasApagadas.length})
        </summary>
        <div className="border-t border-stone-100 px-4 py-4">
          <p className="text-stone-500">
            O que foi apagado fica guardado aqui e não conta no caixa.
            Se apagou sem querer, aperte <strong>Restaurar</strong> que
            volta tudo como estava.
          </p>
          {lancamentosApagados.length === 0 &&
          pendenciasApagadas.length === 0 ? (
            <p className="mt-3 text-stone-500">Nada apagado.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {lancamentosApagados.map((lancamento) => (
                <li
                  key={`lancamento-${lancamento.id}`}
                  className="rounded-lg bg-stone-50 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-bold text-stone-600">
                        {lancamento.descricao}
                      </p>
                      <p className="text-sm text-stone-500">
                        {lancamento.tipo === "entrada"
                          ? "Entrou dinheiro"
                          : "Saiu dinheiro"}{" "}
                        · {rotuloCategoria(lancamento.categoria)} ·{" "}
                        {lancamento.pessoa} · {formatarData(lancamento.data)}
                      </p>
                      <p className="text-sm text-stone-500">
                        Apagado em {formatarDataHora(lancamento.apagadoEm)}
                      </p>
                    </div>
                    <p className="whitespace-nowrap text-lg font-bold text-stone-500">
                      {lancamento.tipo === "entrada" ? "+" : "−"}{" "}
                      {formatarReais(lancamento.valorCentavos)}
                    </p>
                  </div>
                  <button
                    disabled={salvando}
                    onClick={() =>
                      mexer(() =>
                        executar(() => restaurarLancamento(lancamento.id)),
                      )
                    }
                    className="mt-3 rounded-xl bg-rio-600 px-5 py-3 text-lg font-bold text-white active:scale-95 disabled:opacity-50"
                  >
                    Restaurar
                  </button>
                </li>
              ))}
              {pendenciasApagadas.map((pendencia) => (
                <li
                  key={`pendencia-${pendencia.id}`}
                  className="rounded-lg bg-stone-50 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-bold text-stone-600">
                        {pendencia.descricao}
                      </p>
                      <p className="text-sm text-stone-500">
                        Conta a pagar · {rotuloCategoria(pendencia.categoria)}{" "}
                        · {pendencia.paraQuem}
                        {pendencia.vencimento &&
                          ` · vence ${formatarData(pendencia.vencimento)}`}
                      </p>
                      <p className="text-sm text-stone-500">
                        Apagado em {formatarDataHora(pendencia.apagadoEm)}
                      </p>
                    </div>
                    <p className="whitespace-nowrap text-lg font-bold text-stone-500">
                      {formatarReais(pendencia.valorCentavos)}
                    </p>
                  </div>
                  <button
                    disabled={salvando}
                    onClick={() =>
                      mexer(() =>
                        executar(() => restaurarPendencia(pendencia.id)),
                      )
                    }
                    className="mt-3 rounded-xl bg-rio-600 px-5 py-3 text-lg font-bold text-white active:scale-95 disabled:opacity-50"
                  >
                    Restaurar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      {/* Histórico: tudo que foi anotado, corrigido, apagado... */}
      <details className="mt-4 rounded-lg border border-stone-200 bg-white">
        <summary className="cursor-pointer px-4 py-4 text-lg font-bold text-stone-700">
          Histórico
        </summary>
        <div className="border-t border-stone-100 px-4 py-4">
          {historico.length === 0 ? (
            <p className="text-stone-500">Nada por aqui ainda.</p>
          ) : (
            <ul className="space-y-2">
              {historico.map((linha) => (
                <li
                  key={linha.id}
                  className="border-b border-stone-100 pb-2 text-stone-700 last:border-0"
                >
                  <span className="font-semibold text-stone-500">
                    {formatarDataHora(linha.criadoEm)}
                  </span>{" "}
                  — {descreverHistorico(linha)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      {/* Telinha do PIN: ver é liberado, mexer pede o PIN */}
      {pedindoPin && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/50 sm:items-center">
          <form
            onSubmit={enviarPin}
            className="w-full max-w-lg rounded-t-lg bg-papel p-5 sm:rounded-lg"
          >
            <h2 className="text-xl font-bold">
              Digite o PIN para mexer no caixa
            </h2>
            <p className="mt-2 text-stone-500">
              Ver o caixa é liberado para todo mundo. Para anotar,
              corrigir ou apagar, digite o PIN.
            </p>

            {erroPin && (
              <p className="mt-3 rounded-xl bg-red-100 p-3 text-center font-semibold text-red-800">
                {erroPin}
              </p>
            )}

            <input
              value={pinDigitado}
              onChange={(e) => setPinDigitado(e.target.value)}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              aria-label="PIN"
              placeholder="PIN"
              className="campo mt-4 text-center text-3xl font-bold tracking-[0.3em]"
            />

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setPedindoPin(null);
                  setPinDigitado("");
                  setErroPin(null);
                }}
                className="rounded-lg bg-stone-200 px-4 py-4 text-lg font-bold text-stone-700 active:scale-95"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={conferindoPin || pinDigitado.trim() === ""}
                className="rounded-lg bg-rio-600 px-4 py-4 text-lg font-bold text-white active:scale-95 disabled:opacity-50"
              >
                {conferindoPin ? "Conferindo..." : "Entrar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Formulário (janela por cima da tela) */}
      {formulario && (
        <div className="fixed inset-0 z-10 flex items-end justify-center bg-black/50 sm:items-center">
          <form
            onSubmit={enviarFormulario}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-lg bg-papel p-5 sm:rounded-lg"
          >
            <h2 className="text-xl font-bold">
              {formulario.tipo === "pendencia"
                ? formulario.editando
                  ? "Corrigir conta a pagar"
                  : "Anotar conta a pagar"
                : formulario.movimento === "entrada"
                  ? formulario.editando
                    ? "Corrigir entrada"
                    : "Entrou dinheiro"
                  : formulario.editando
                    ? "Corrigir saída"
                    : "Saiu dinheiro"}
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
                  Escolha o tipo
                </label>
                <select
                  id="categoria"
                  name="categoria"
                  defaultValue={formulario.editando?.categoria ?? "outros"}
                  className="campo"
                >
                  {CATEGORIAS.map((categoria) => (
                    <option key={categoria.valor} value={categoria.valor}>
                      {categoria.rotulo}
                    </option>
                  ))}
                </select>
              </div>

              {formulario.tipo === "pendencia" ? (
                <>
                  <div>
                    <label className="rotulo" htmlFor="paraQuem">
                      Para quem tem que pagar?
                    </label>
                    <input
                      id="paraQuem"
                      name="paraQuem"
                      required
                      placeholder="Ex.: Seu Zé, serraria do centro..."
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
                        ? "Quem deu o dinheiro?"
                        : "Quem recebeu o dinheiro?"}
                    </label>
                    <input
                      id="pessoa"
                      name="pessoa"
                      required
                      placeholder={
                        formulario.movimento === "entrada"
                          ? "Ex.: Seu Zé"
                          : "Ex.: Loja do material"
                      }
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
                className="rounded-lg bg-stone-200 px-4 py-4 text-lg font-bold text-stone-700 active:scale-95"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="rounded-lg bg-rio-600 px-4 py-4 text-lg font-bold text-white active:scale-95 disabled:opacity-50"
              >
                {salvando ? "Salvando..." : "Salvar"}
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

/** Lê um campo da "foto" guardada no histórico. */
function campo(
  foto: Record<string, unknown> | null,
  nome: string,
): string | number | null {
  const valor = foto?.[nome];
  return typeof valor === "string" || typeof valor === "number"
    ? valor
    : null;
}

/** Nome curto do item, do jeito que o pessoal fala. */
function nomeDoItem(linha: HistoricoTela): string {
  const foto = linha.depois ?? linha.antes;
  const descricao = campo(foto, "descricao") ?? "sem descrição";
  const valor = campo(foto, "valorCentavos");
  const valorTexto =
    typeof valor === "number" ? ` de ${formatarReais(valor)}` : "";
  if (linha.tabela === "pendencias") {
    return `conta a pagar${valorTexto} (${descricao})`;
  }
  const tipo = campo(foto, "tipo") === "entrada" ? "entrada" : "saída";
  return `${tipo}${valorTexto} (${descricao})`;
}

/**
 * Uma linha do histórico em linguagem simples, por exemplo:
 * "Apagaram: saída de R$ 500,00 (diesel)".
 */
function descreverHistorico(linha: HistoricoTela): string {
  const item = nomeDoItem(linha);
  switch (linha.acao) {
    case "criou":
      return `Anotaram: ${item}`;
    case "apagou":
      return `Apagaram: ${item}`;
    case "restaurou":
      return `Restauraram: ${item}`;
    case "pagou":
      return `Marcaram como pago: ${item}`;
    case "editou": {
      const valorAntes = campo(linha.antes, "valorCentavos");
      const valorDepois = campo(linha.depois, "valorCentavos");
      if (
        typeof valorAntes === "number" &&
        typeof valorDepois === "number" &&
        valorAntes !== valorDepois
      ) {
        return `Corrigiram: ${item} — antes era ${formatarReais(valorAntes)}`;
      }
      const descricaoAntes = campo(linha.antes, "descricao");
      const descricaoDepois = campo(linha.depois, "descricao");
      if (descricaoAntes && descricaoDepois && descricaoAntes !== descricaoDepois) {
        return `Corrigiram: ${item} — antes estava "${descricaoAntes}"`;
      }
      return `Corrigiram: ${item}`;
    }
  }
}
