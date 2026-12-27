/**
 * Tipos/categorias de lançamento e de pendência.
 * Fica num arquivo só para a tela, o servidor e o resumo
 * usarem sempre os mesmos nomes.
 */
export const CATEGORIAS = [
  { valor: "doacao", rotulo: "Doação" },
  { valor: "material", rotulo: "Material / madeira" },
  { valor: "ferragens", rotulo: "Ferragens" },
  { valor: "combustivel", rotulo: "Combustível / diesel" },
  { valor: "diaria", rotulo: "Diária / mão de obra" },
  { valor: "transporte", rotulo: "Transporte" },
  { valor: "alimentacao", rotulo: "Alimentação" },
  { valor: "outros", rotulo: "Outros" },
] as const;

export type Categoria = (typeof CATEGORIAS)[number]["valor"];

export const VALORES_CATEGORIA = CATEGORIAS.map((c) => c.valor) as [
  Categoria,
  ...Categoria[],
];

export function rotuloCategoria(valor: string): string {
  return CATEGORIAS.find((c) => c.valor === valor)?.rotulo ?? "Outros";
}
