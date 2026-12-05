import { GoogleGenAI, Type } from "@google/genai";
import { config } from "../config.js";
import { CATEGORIAS_GASTO, CATEGORIAS_RECEITA, TODAS_CATEGORIAS } from "./categorias.js";
import { diaDaSemanaHoje, hoje } from "./formato.js";

const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

export type Intencao =
  | "registrar"
  | "resumo"
  | "extrato"
  | "desfazer"
  | "planilha"
  | "ajuda"
  | "conversa";

export interface TransacaoIA {
  tipo: "gasto" | "receita";
  valor: number; // em reais, ex: 30.5
  categoria: string;
  descricao: string;
  data: string; // AAAA-MM-DD
}

export interface RespostaIA {
  intencao: Intencao;
  transacoes: TransacaoIA[];
  periodo: string; // ex: "" (mês atual), "novembro", "11/2026", "tudo"
  transcricao: string; // o que foi dito no áudio (vazio se não for áudio)
  mensagem: string; // resposta curta para "conversa" ou quando faltar informação
}

export type Midia = { dados: Buffer; mime: string };

const esquema = {
  type: Type.OBJECT,
  properties: {
    intencao: {
      type: Type.STRING,
      enum: ["registrar", "resumo", "extrato", "desfazer", "planilha", "ajuda", "conversa"],
    },
    transacoes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tipo: { type: Type.STRING, enum: ["gasto", "receita"] },
          valor: { type: Type.NUMBER },
          categoria: { type: Type.STRING, enum: TODAS_CATEGORIAS },
          descricao: { type: Type.STRING },
          data: { type: Type.STRING },
        },
        required: ["tipo", "valor", "categoria", "descricao", "data"],
        propertyOrdering: ["tipo", "valor", "categoria", "descricao", "data"],
      },
    },
    periodo: { type: Type.STRING },
    transcricao: { type: Type.STRING },
    mensagem: { type: Type.STRING },
  },
  required: ["intencao", "transacoes", "periodo", "transcricao", "mensagem"],
  propertyOrdering: ["transcricao", "intencao", "transacoes", "periodo", "mensagem"],
};

function instrucoes(): string {
  return `Você é o "Meu Porquinho", um bot de finanças pessoais brasileiro, simpático e direto.
Sua tarefa é interpretar a mensagem do usuário (texto, áudio ou foto/PDF de comprovante) e devolver JSON.

Hoje é ${diaDaSemanaHoje()}, ${hoje()}. Use isso para entender "hoje", "ontem", "sexta passada" etc.
Se a data não for dita, use a data de hoje. Para comprovantes, use a data impressa no comprovante.

Intenções:
- "registrar": o usuário quer anotar um ou mais gastos/receitas. Ex: "adicionar 30 reais em entretenimento",
  "gastei 12,50 no almoço e 8 no uber", "recebi 2000 de salário", ou a foto/PDF de um comprovante/nota fiscal.
- "resumo": quer saber quanto gastou/total/saldo/por categoria. Preencha "periodo" se citar um mês
  ("novembro", "11/2026") ou "tudo"; deixe vazio para o mês atual.
- "extrato": quer ver os últimos lançamentos.
- "desfazer": quer apagar/cancelar o último lançamento.
- "planilha": quer a planilha/Excel/exportar. "periodo" funciona igual ao resumo.
- "ajuda": pergunta o que o bot faz.
- "conversa": qualquer outra coisa, ou quando faltar o valor de um gasto. Escreva em "mensagem"
  uma resposta curta em português (ex: pedindo o valor que faltou).

Regras para transações:
- "valor" em reais, número positivo com ponto decimal (R$ 12,50 -> 12.5). Nunca invente valor.
- Categorias de gasto: ${CATEGORIAS_GASTO.join(", ")}.
- Categorias de receita: ${CATEGORIAS_RECEITA.join(", ")}.
- Se o usuário disser a categoria, respeite (ex: "lazer" -> Entretenimento). Senão, deduza pelo contexto
  (iFood -> Alimentação, Uber -> Transporte, Netflix -> Assinaturas, farmácia -> Saúde). Na dúvida, "Outros".
- "descricao": curta, 2 a 5 palavras, ex: "Almoço", "Uber para o trabalho", "Pix para Maria".
- Comprovante de Pix/transferência ENVIADO é gasto; RECEBIDO é receita. Em nota fiscal, use o valor TOTAL pago
  (não liste item por item). Se a imagem não for um comprovante nem tiver valor, use "conversa".
- Chamarem você de "porquinho", "meu porquinho", "olá" etc. é só saudação: ignore e foque no pedido.

Se a entrada for áudio, coloque em "transcricao" exatamente o que foi falado. Caso contrário, deixe vazio.
Para intenções diferentes de "registrar", "transacoes" deve ser uma lista vazia.`;
}

/** Manda texto e/ou mídia para o Gemini e recebe a interpretação estruturada. */
export async function interpretar(texto: string, midia?: Midia): Promise<RespostaIA> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (midia) {
    parts.push({ inlineData: { mimeType: midia.mime, data: midia.dados.toString("base64") } });
  }
  parts.push({ text: texto || (midia ? "(sem texto, interprete a mídia)" : "") });

  const resposta = await ai.models.generateContent({
    model: config.geminiModelo,
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction: instrucoes(),
      responseMimeType: "application/json",
      responseSchema: esquema,
      temperature: 0.1,
    },
  });

  const bruto = resposta.text ?? "";
  try {
    const r = JSON.parse(bruto) as RespostaIA;
    r.transacoes ??= [];
    return r;
  } catch {
    throw new Error(`A IA devolveu algo que não é JSON: ${bruto.slice(0, 200)}`);
  }
}
