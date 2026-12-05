import { Bot, InlineKeyboard, InputFile, type Context } from "grammy";
import { config } from "../config.js";
import { copiaDoBanco } from "../core/db.js";
import { hoje } from "../core/formato.js";
import { apagar, processar, type Entrada, type Resposta } from "../core/porquinho.js";

const LIMITE_ARQUIVO = 20 * 1024 * 1024; // a API de bots do Telegram só baixa até 20 MB

export function criarBotTelegram(): Bot {
  const bot = new Bot(config.telegramToken);

  // 🔒 Só quem está na lista pode usar (são seus dados financeiros!)
  bot.use(async (ctx, next) => {
    const id = ctx.from?.id;
    if (!id) return;
    if (config.telegramPermitidos.length === 0) {
      await ctx.reply(
        `🔒 O bot ainda não tem dono.\nSeu ID do Telegram é: ${id}\n\n` +
          `Coloque no .env:\nTELEGRAM_USUARIOS_PERMITIDOS=${id}\n\ne reinicie o bot.`,
      );
      return;
    }
    if (!config.telegramPermitidos.includes(String(id))) {
      console.log(`[telegram] acesso negado para ${id} (@${ctx.from?.username ?? "?"})`);
      return;
    }
    await next();
  });

  const usuarioDe = (ctx: Context) => `tg:${ctx.from!.id}`;

  // Backup do banco: só o dono (primeiro ID da lista) pode pedir
  bot.command("backup", async (ctx) => {
    if (String(ctx.from!.id) !== config.telegramPermitidos[0]) {
      await ctx.reply("🔒 Só o dono do bot pode pedir o backup.");
      return;
    }
    await ctx.replyWithChatAction("upload_document").catch(() => {});
    await enviarBackup(bot, ctx.chat.id);
  });

  bot.on("message:text", (ctx) =>
    responder(ctx, { usuario: usuarioDe(ctx), tipo: "texto", texto: ctx.message.text }),
  );

  bot.on("message:photo", async (ctx) => {
    const dados = await baixar(ctx);
    await responder(ctx, {
      usuario: usuarioDe(ctx), tipo: "imagem", dados, mime: "image/jpeg", legenda: ctx.message.caption,
    });
  });

  bot.on(["message:voice", "message:audio"], async (ctx) => {
    const midia = ctx.message.voice ?? ctx.message.audio;
    const dados = await baixar(ctx);
    await responder(ctx, {
      usuario: usuarioDe(ctx), tipo: "audio", dados, mime: midia?.mime_type ?? "audio/ogg",
    });
  });

  // Comprovante mandado como arquivo (PDF ou imagem sem compressão)
  bot.on("message:document", async (ctx) => {
    const mime = ctx.message.document.mime_type ?? "";
    if (!(mime.startsWith("image/") || mime === "application/pdf")) {
      await ctx.reply("🐷 Só consigo ler comprovantes em imagem ou PDF.");
      return;
    }
    const dados = await baixar(ctx);
    await responder(ctx, {
      usuario: usuarioDe(ctx), tipo: "imagem", dados, mime, legenda: ctx.message.caption,
    });
  });

  // Botão "Desfazer" que aparece embaixo de cada lançamento
  bot.callbackQuery(/^desfazer:([\d,]+)$/, async (ctx) => {
    const ids = ctx.match[1]!.split(",").map(Number);
    const textos = ids.map((id) => apagar(usuarioDe(ctx), id).texto);
    await ctx.answerCallbackQuery({ text: "Desfeito!" });
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
    await ctx.reply(textos.join("\n"));
  });

  bot.catch(async (err) => {
    console.error("[telegram] erro:", err.error);
    await err.ctx.reply("😵 Deu um erro aqui do meu lado. Tenta de novo daqui a pouco?").catch(() => {});
  });

  return bot;
}

async function baixar(ctx: Context): Promise<Buffer> {
  const arquivo = await ctx.getFile();
  if ((arquivo.file_size ?? 0) > LIMITE_ARQUIVO) throw new Error("Arquivo maior que 20 MB");
  const url = `https://api.telegram.org/file/bot${config.telegramToken}/${arquivo.file_path}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao baixar arquivo do Telegram: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function responder(ctx: Context, entrada: Entrada) {
  await ctx.replyWithChatAction(entrada.tipo === "texto" ? "typing" : "upload_document").catch(() => {});
  const r: Resposta = await processar(entrada);

  const teclado = r.criados?.length
    ? new InlineKeyboard().text("↩️ Desfazer", `desfazer:${r.criados.join(",")}`)
    : undefined;

  if (r.arquivo) {
    await ctx.replyWithDocument(new InputFile(r.arquivo.dados, r.arquivo.nome), { caption: r.texto });
    return;
  }
  try {
    await ctx.reply(r.texto, { parse_mode: "Markdown", reply_markup: teclado });
  } catch {
    // Se alguma descrição tiver * ou _ soltos, o Markdown quebra: manda sem formatação
    await ctx.reply(r.texto.replace(/[*_`]/g, ""), { reply_markup: teclado });
  }
}

async function enviarBackup(bot: Bot, chatId: number | string) {
  await bot.api.sendDocument(chatId, new InputFile(copiaDoBanco(), `porquinho-backup-${hoje()}.db`), {
    caption: "💾 Backup do porquinho. Guarde este arquivo: para restaurar, é só colocá-lo em dados/porquinho.db.",
  });
}

/** Todo dia, na hora BACKUP_DIARIO_HORA (no fuso configurado), manda o banco para o dono. */
function agendarBackupDiario(bot: Bot) {
  const dono = config.telegramPermitidos[0];
  if (config.backupHora === null || !dono) return;

  const horaAgora = new Intl.DateTimeFormat("en-US", { timeZone: config.fuso, hour: "numeric", hourCycle: "h23" });
  let ultimoEnvio = "";

  setInterval(async () => {
    const dia = hoje();
    if (Number(horaAgora.format(new Date())) !== config.backupHora || ultimoEnvio === dia) return;
    try {
      await enviarBackup(bot, dono);
      ultimoEnvio = dia;
      console.log(`[telegram] backup diário enviado (${dia})`);
    } catch (e) {
      console.error("[telegram] falha no backup diário:", e);
    }
  }, 10 * 60 * 1000).unref(); // unref: não segura o processo aberto quando o bot para
}

export async function iniciarTelegram() {
  const bot = criarBotTelegram();
  await bot.api.setMyCommands([
    { command: "resumo", description: "Resumo do mês (ex: /resumo novembro)" },
    { command: "extrato", description: "Últimos lançamentos" },
    { command: "desfazer", description: "Apaga o último lançamento" },
    { command: "apagar", description: "Apaga um lançamento pelo número (ex: /apagar 12)" },
    { command: "planilha", description: "Baixa a planilha Excel (ex: /planilha tudo)" },
    { command: "categorias", description: "Lista as categorias" },
    { command: "backup", description: "Manda uma cópia do banco de dados" },
    { command: "ajuda", description: "O que eu sei fazer" },
  ]);
  agendarBackupDiario(bot);
  process.once("SIGINT", () => bot.stop());
  process.once("SIGTERM", () => bot.stop());
  console.log("🐷 Porquinho no ar pelo Telegram!");
  await bot.start({ drop_pending_updates: true });
}
