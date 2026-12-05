/**
 * O "cérebro" do bot. Não sabe nada de Telegram nem de WhatsApp:
 * recebe uma Entrada e devolve uma Resposta. Cada plataforma só traduz.
 */
import * as db from "./db.js";
import type { Lancamento, Origem } from "./db.js";
import { interpretar, type RespostaIA } from "./ia.js";
import { CATEGORIAS_GASTO, CATEGORIAS_RECEITA, emojiDa, normalizarCategoria } from "./categorias.js";
import { dataCurta, hoje, interpretarPeriodo, reais } from "./formato.js";
import { gerarPlanilha, textoExtrato, textoResumo } from "./relatorios.js";

export type Entrada =
  | { usuario: string; tipo: "texto"; texto: string }
  | { usuario: string; tipo: "imagem" | "audio"; dados: Buffer; mime: string; legenda?: string };

export interface Resposta {
  texto: string;
  arquivo?: { nome: string; dados: Buffer };
  /** IDs recém-criados, para a plataforma mostrar um botão "Desfazer" se quiser. */
  criados?: number[];
}

export const AJUDA = `🐷 *Oi! Eu sou o Meu Porquinho.* Anoto seus gastos como se fosse uma planilha.

*Fale comigo do jeito que quiser:*
• "gastei 30 reais em entretenimento"
• "almoço 25,90 e uber 14"
• "recebi 3000 de salário"
• 🎤 mande um *áudio* falando o gasto
• 📸 mande a *foto ou PDF de um comprovante*

*Comandos:*
/resumo — resumo do mês (ou /resumo novembro, /resumo 11/2026, /resumo tudo)
/extrato — últimos lançamentos
/desfazer — apaga o último lançamento
/apagar 12 — apaga o lançamento #12
/planilha — baixa a planilha Excel do mês (ou /planilha tudo)
/categorias — lista as categorias
/backup — manda uma cópia do banco (só o dono)`;

export async function processar(e: Entrada): Promise<Resposta> {
  // 1) Comandos com barra são resolvidos na hora, sem gastar IA.
  if (e.tipo === "texto" && e.texto.trim().startsWith("/")) {
    return comando(e.usuario, e.texto.trim());
  }

  // 2) Todo o resto passa pela IA.
  const origem: Origem = e.tipo === "texto" ? "texto" : e.tipo;
  const ia =
    e.tipo === "texto"
      ? await interpretar(e.texto)
      : await interpretar(e.legenda ?? "", { dados: e.dados, mime: e.mime });

  const resposta = await executar(e.usuario, ia, origem);
  if (ia.transcricao) {
    resposta.texto = `🎤 _"${ia.transcricao}"_\n\n${resposta.texto}`;
  }
  return resposta;
}

async function executar(usuario: string, ia: RespostaIA, origem: Origem): Promise<Resposta> {
  switch (ia.intencao) {
    case "registrar":
      return registrar(usuario, ia, origem);
    case "resumo":
      return resumo(usuario, ia.periodo);
    case "extrato":
      return { texto: textoExtrato(db.ultimos(usuario, 15)) };
    case "desfazer":
      return desfazer(usuario);
    case "planilha":
      return planilha(usuario, ia.periodo);
    case "ajuda":
      return { texto: AJUDA };
    default:
      return { texto: ia.mensagem || "🐷 Não entendi. Tenta algo como: \"gastei 30 no cinema\". Ou mande /ajuda." };
  }
}

function registrar(usuario: string, ia: RespostaIA, origem: Origem): Resposta {
  const validas = ia.transacoes.filter((t) => Number.isFinite(t.valor) && t.valor > 0);
  if (validas.length === 0) {
    return { texto: ia.mensagem || "🐷 Não achei nenhum valor. Quanto foi?" };
  }

  const criados: Lancamento[] = validas.map((t) =>
    db.inserir({
      usuario,
      tipo: t.tipo === "receita" ? "receita" : "gasto",
      valor_centavos: Math.round(t.valor * 100),
      categoria: normalizarCategoria(t.categoria),
      descricao: (t.descricao ?? "").trim().slice(0, 120),
      data: /^\d{4}-\d{2}-\d{2}$/.test(t.data) ? t.data : hoje(),
      origem,
    }),
  );

  const linhas = criados.map((l) => {
    const verbo = l.tipo === "receita" ? "Receita" : "Gasto";
    const quando = l.data === hoje() ? "" : ` em ${dataCurta(l.data)}`;
    const desc = descricaoUtil(l) ? ` (${l.descricao})` : "";
    return `${emojiDa(l.categoria)} ${verbo} de *${reais(l.valor_centavos)}* em *${l.categoria}*${desc}${quando}`;
  });

  // Totalzinho do mês para dar contexto
  const periodo = interpretarPeriodo("")!;
  const doMes = db.listarPeriodo(usuario, periodo.inicio, periodo.fim);
  const gastoMes = doMes.filter((l) => l.tipo === "gasto").reduce((s, l) => s + l.valor_centavos, 0);

  return {
    texto: `✅ Anotado!\n${linhas.join("\n")}\n\n📊 Gastos em ${periodo.rotulo}: ${reais(gastoMes)}`,
    criados: criados.map((l) => l.id),
  };
}

/** Não repete a descrição quando ela é igual à categoria. */
function descricaoUtil(l: Lancamento): boolean {
  return !!l.descricao && l.descricao.toLowerCase() !== l.categoria.toLowerCase();
}

function resumo(usuario: string, arg: string): Resposta {
  const periodo = interpretarPeriodo(arg ?? "");
  if (!periodo) return { texto: "🐷 Não entendi o período. Ex: /resumo, /resumo novembro, /resumo 11/2026, /resumo tudo" };
  return { texto: textoResumo(db.listarPeriodo(usuario, periodo.inicio, periodo.fim), periodo) };
}

async function planilha(usuario: string, arg: string): Promise<Resposta> {
  const periodo = interpretarPeriodo(arg ?? "");
  if (!periodo) return { texto: "🐷 Não entendi o período. Ex: /planilha, /planilha outubro, /planilha tudo" };
  const lancamentos = db.listarPeriodo(usuario, periodo.inicio, periodo.fim);
  if (lancamentos.length === 0) return { texto: `🐷 Nenhum lançamento em ${periodo.rotulo}.` };
  const nome = `porquinho-${periodo.rotulo.replace(/\s+/g, "-").normalize("NFD").replace(/[̀-ͯ]/g, "")}.xlsx`;
  return {
    texto: `📎 Planilha de ${periodo.rotulo} (${lancamentos.length} lançamentos)`,
    arquivo: { nome, dados: await gerarPlanilha(lancamentos, periodo) },
  };
}

function desfazer(usuario: string): Resposta {
  const [ultimo] = db.ultimos(usuario, 1);
  if (!ultimo) return { texto: "🐷 Não tem nada para desfazer." };
  return apagar(usuario, ultimo.id);
}

export function apagar(usuario: string, id: number): Resposta {
  const l = db.apagar(usuario, id);
  if (!l) return { texto: `🐷 Não achei o lançamento #${id}.` };
  return { texto: `🗑️ Apaguei: ${reais(l.valor_centavos)} em ${l.categoria}${descricaoUtil(l) ? ` (${l.descricao})` : ""}` };
}

async function comando(usuario: string, texto: string): Promise<Resposta> {
  // "/resumo@MeuBot novembro" -> nome "resumo", arg "novembro"
  const [bruto = "", ...resto] = texto.slice(1).split(/\s+/);
  const nome = bruto.split("@")[0]!.toLowerCase();
  const arg = resto.join(" ");

  switch (nome) {
    case "start":
    case "ajuda":
    case "help":
      return { texto: AJUDA };
    case "resumo":
      return resumo(usuario, arg);
    case "extrato":
      return { texto: textoExtrato(db.ultimos(usuario, 15)) };
    case "desfazer":
      return desfazer(usuario);
    case "apagar": {
      const id = Number(arg.replace("#", ""));
      return Number.isInteger(id) && id > 0 ? apagar(usuario, id) : { texto: "🐷 Use assim: /apagar 12" };
    }
    case "planilha":
      return planilha(usuario, arg);
    case "categorias": {
      return {
        texto:
          `*Gastos:*\n${CATEGORIAS_GASTO.map((c) => `${emojiDa(c)} ${c}`).join("\n")}\n\n` +
          `*Receitas:*\n${CATEGORIAS_RECEITA.map((c) => `${emojiDa(c)} ${c}`).join("\n")}`,
      };
    }
    default:
      return { texto: "🐷 Não conheço esse comando. Mande /ajuda." };
  }
}
