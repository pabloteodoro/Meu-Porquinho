import ExcelJS from "exceljs";
import type { Lancamento } from "./db.js";
import { emojiDa } from "./categorias.js";
import { dataCurta, reais, type Periodo } from "./formato.js";

interface Totais {
  gastos: number;
  receitas: number;
  porCategoria: Array<{ categoria: string; total: number }>;
}

export function calcularTotais(lancamentos: Lancamento[]): Totais {
  let gastos = 0;
  let receitas = 0;
  const mapa = new Map<string, number>();
  for (const l of lancamentos) {
    if (l.tipo === "receita") {
      receitas += l.valor_centavos;
    } else {
      gastos += l.valor_centavos;
      mapa.set(l.categoria, (mapa.get(l.categoria) ?? 0) + l.valor_centavos);
    }
  }
  const porCategoria = [...mapa.entries()]
    .map(([categoria, total]) => ({ categoria, total }))
    .sort((a, b) => b.total - a.total);
  return { gastos, receitas, porCategoria };
}

function barra(fracao: number, tamanho = 10): string {
  const cheios = Math.round(fracao * tamanho);
  return "▓".repeat(cheios) + "░".repeat(tamanho - cheios);
}

export function textoResumo(lancamentos: Lancamento[], periodo: Periodo): string {
  if (lancamentos.length === 0) {
    return `🐷 Nenhum lançamento em ${periodo.rotulo}.`;
  }
  const t = calcularTotais(lancamentos);
  const saldo = t.receitas - t.gastos;
  const linhas = [
    `🐷 *Resumo de ${periodo.rotulo}*`,
    "",
    `💸 Gastos: *${reais(t.gastos)}*`,
    `💰 Receitas: *${reais(t.receitas)}*`,
    `${saldo >= 0 ? "✅" : "⚠️"} Saldo: *${reais(saldo)}*`,
  ];
  if (t.porCategoria.length > 0) {
    linhas.push("", "*Gastos por categoria:*");
    for (const { categoria, total } of t.porCategoria) {
      const fracao = t.gastos ? total / t.gastos : 0;
      linhas.push(
        `${emojiDa(categoria)} ${categoria}: ${reais(total)} (${Math.round(fracao * 100)}%)`,
        `\`${barra(fracao)}\``,
      );
    }
  }
  linhas.push("", `_${lancamentos.length} lançamento(s)_`);
  return linhas.join("\n");
}

export function linhaLancamento(l: Lancamento): string {
  const sinal = l.tipo === "receita" ? "+" : "−";
  const desc = l.descricao && l.descricao.toLowerCase() !== l.categoria.toLowerCase() ? ` · ${l.descricao}` : "";
  return `#${l.id} ${dataCurta(l.data)} ${emojiDa(l.categoria)} ${sinal}${reais(l.valor_centavos)} ${l.categoria}${desc}`;
}

export function textoExtrato(lancamentos: Lancamento[]): string {
  if (lancamentos.length === 0) return "🐷 Ainda não tem nenhum lançamento.";
  return ["🧾 *Últimos lançamentos*", "", ...lancamentos.map(linhaLancamento), "", "Para apagar um: /apagar NÚMERO"].join("\n");
}

/** Gera a planilha .xlsx com uma aba de lançamentos e uma de resumo por categoria. */
export async function gerarPlanilha(lancamentos: Lancamento[], periodo: Periodo): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Meu Porquinho";

  const aba = wb.addWorksheet("Lançamentos", { views: [{ state: "frozen", ySplit: 1 }] });
  aba.columns = [
    { header: "Data", key: "data", width: 12 },
    { header: "Tipo", key: "tipo", width: 10 },
    { header: "Categoria", key: "categoria", width: 16 },
    { header: "Descrição", key: "descricao", width: 32 },
    { header: "Valor (R$)", key: "valor", width: 14, style: { numFmt: '"R$" #,##0.00' } },
    { header: "Origem", key: "origem", width: 10 },
    { header: "ID", key: "id", width: 6 },
  ];
  for (const l of lancamentos) {
    const [a, m, d] = l.data.split("-").map(Number) as [number, number, number];
    aba.addRow({
      data: new Date(Date.UTC(a, m - 1, d)),
      tipo: l.tipo === "receita" ? "Receita" : "Gasto",
      categoria: l.categoria,
      descricao: l.descricao,
      valor: (l.tipo === "receita" ? 1 : -1) * (l.valor_centavos / 100),
      origem: l.origem,
      id: l.id,
    });
  }
  aba.getColumn("data").numFmt = "dd/mm/yyyy";
  estilizarCabecalho(aba);
  aba.autoFilter = { from: "A1", to: "G1" };

  const t = calcularTotais(lancamentos);
  const resumo = wb.addWorksheet("Resumo");
  resumo.columns = [
    { header: `Resumo: ${periodo.rotulo}`, key: "a", width: 22 },
    { header: "Valor (R$)", key: "b", width: 16, style: { numFmt: '"R$" #,##0.00' } },
    { header: "% dos gastos", key: "c", width: 14, style: { numFmt: "0.0%" } },
  ];
  estilizarCabecalho(resumo);
  resumo.addRow({ a: "Receitas", b: t.receitas / 100 });
  resumo.addRow({ a: "Gastos", b: t.gastos / 100 });
  resumo.addRow({ a: "Saldo", b: (t.receitas - t.gastos) / 100 }).font = { bold: true };
  resumo.addRow({});
  resumo.addRow({ a: "Gastos por categoria" }).font = { bold: true };
  for (const { categoria, total } of t.porCategoria) {
    resumo.addRow({ a: categoria, b: total / 100, c: t.gastos ? total / t.gastos : 0 });
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

function estilizarCabecalho(aba: ExcelJS.Worksheet) {
  const cab = aba.getRow(1);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE75480" } };
}
