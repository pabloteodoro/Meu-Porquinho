// Edite à vontade: a IA só usa as categorias desta lista.
export const CATEGORIAS_GASTO = [
  "Alimentação",
  "Mercado",
  "Transporte",
  "Moradia",
  "Contas",
  "Saúde",
  "Educação",
  "Entretenimento",
  "Compras",
  "Assinaturas",
  "Viagem",
  "Academia",
  "Presentes",
  "Outros",
] as const;

export const CATEGORIAS_RECEITA = ["Salário", "Freelance", "Reembolso", "Investimentos", "Outros"] as const;

export const TODAS_CATEGORIAS = [...new Set([...CATEGORIAS_GASTO, ...CATEGORIAS_RECEITA])];

const EMOJI: Record<string, string> = {
  Alimentação: "🍔",
  Mercado: "🛒",
  Transporte: "🚗",
  Moradia: "🏠",
  Contas: "💡",
  Saúde: "💊",
  Educação: "📚",
  Entretenimento: "🎮",
  Compras: "🛍️",
  Assinaturas: "📺",
  Viagem: "✈️",
  Academia: "🏋️",
  Presentes: "🎁",
  Salário: "💼",
  Freelance: "💻",
  Reembolso: "↩️",
  Investimentos: "📈",
  Outros: "📦",
};

export function emojiDa(categoria: string): string {
  return EMOJI[categoria] ?? "📦";
}

/** Acha a categoria da lista mesmo com acento/maiúscula diferente; senão devolve "Outros". */
export function normalizarCategoria(texto: string): string {
  const limpar = (s: string) =>
    s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const alvo = limpar(texto);
  return TODAS_CATEGORIAS.find((c) => limpar(c) === alvo) ?? "Outros";
}
