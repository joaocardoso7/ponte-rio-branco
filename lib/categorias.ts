/**
 * Tipos/categorias de lançamento e de pendência.
 * Fica num arquivo só para a tela, o servidor e o resumo
 * usarem sempre os mesmos nomes.
 */
export const CATEGORIAS = [
  { valor: "doacao", rotulo: "Doação", icone: "🤝" },
  { valor: "material", rotulo: "Material / madeira", icone: "🪵" },
  { valor: "ferragens", rotulo: "Ferragens", icone: "🔩" },
  { valor: "combustivel", rotulo: "Combustível / diesel", icone: "⛽" },
  { valor: "diaria", rotulo: "Diária / mão de obra", icone: "👷" },
  { valor: "transporte", rotulo: "Transporte", icone: "🚚" },
  { valor: "alimentacao", rotulo: "Alimentação", icone: "🍲" },
  { valor: "outros", rotulo: "Outros", icone: "📦" },
] as const;

export type Categoria = (typeof CATEGORIAS)[number]["valor"];

export const VALORES_CATEGORIA = CATEGORIAS.map((c) => c.valor) as [
  Categoria,
  ...Categoria[],
];

export function rotuloCategoria(valor: string): string {
  return CATEGORIAS.find((c) => c.valor === valor)?.rotulo ?? "Outros";
}

export function iconeCategoria(valor: string): string {
  return CATEGORIAS.find((c) => c.valor === valor)?.icone ?? "📦";
}
