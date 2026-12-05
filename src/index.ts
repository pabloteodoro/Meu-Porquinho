import { config } from "./config.js";
import { iniciarTelegram } from "./canais/telegram.js";

async function main() {
  const canais: Promise<void>[] = [];

  if (config.telegramToken) canais.push(iniciarTelegram());
  // Próxima etapa: if (config.whatsappAtivo) canais.push(iniciarWhatsApp());

  if (canais.length === 0) {
    console.error("Nenhum canal configurado. Preencha TELEGRAM_TOKEN no .env.");
    process.exit(1);
  }
  await Promise.all(canais);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
