import { config } from "../config.js";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function reais(centavos: number): string {
  return moeda.format(centavos / 100);
}

/** Data de hoje no fuso configurado, no formato AAAA-MM-DD. */
export function hoje(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: config.fuso }).format(new Date());
}

export function diaDaSemanaHoje(): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: config.fuso, weekday: "long" }).format(new Date());
}

/** "2026-12-04" -> "04/12" */
export function dataCurta(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export function nomeDoMes(mes: number): string {
  return MESES[mes - 1] ?? "?";
}

export interface Periodo {
  inicio: string; // AAAA-MM-DD (inclusive)
  fim: string; // AAAA-MM-DD (inclusive)
  rotulo: string;
}

export function periodoDoMes(ano: number, mes: number): Periodo {
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, "0");
  return {
    inicio: `${ano}-${mm}-01`,
    fim: `${ano}-${mm}-${String(ultimoDia).padStart(2, "0")}`,
    rotulo: `${nomeDoMes(mes)} de ${ano}`,
  };
}

/**
 * Entende o argumento dos comandos /resumo e /planilha:
 * vazio = mês atual; "11" ou "novembro" = esse mês (do ano atual, ou do ano passado se ainda não chegou);
 * "11/2026" = mês/ano; "tudo" = sem filtro.
 */
export function interpretarPeriodo(arg: string): Periodo | null {
  const [anoAtual, mesAtual] = hoje().split("-").map(Number) as [number, number];
  const a = arg.trim().toLowerCase();
  if (!a) return periodoDoMes(anoAtual, mesAtual);
  if (a === "tudo" || a === "todos" || a === "geral") {
    return { inicio: "0000-01-01", fim: "9999-12-31", rotulo: "todo o período" };
  }
  const mmaaaa = a.match(/^(\d{1,2})[/-](\d{4})$/);
  if (mmaaaa) {
    const mes = Number(mmaaaa[1]);
    if (mes >= 1 && mes <= 12) return periodoDoMes(Number(mmaaaa[2]), mes);
  }
  let mes = /^\d{1,2}$/.test(a) ? Number(a) : MESES.findIndex((m) => m.startsWith(a.slice(0, 3))) + 1;
  if (mes >= 1 && mes <= 12) {
    const ano = mes > mesAtual ? anoAtual - 1 : anoAtual;
    return periodoDoMes(ano, mes);
  }
  return null;
}
