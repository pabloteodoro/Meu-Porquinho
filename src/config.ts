import { existsSync } from "node:fs";

// Node 22+ lê o .env sozinho, sem precisar do pacote dotenv
if (existsSync(".env")) process.loadEnvFile(".env");

function obrigatoria(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) {
    throw new Error(`Faltou a variável ${nome} no arquivo .env (veja o .env.example).`);
  }
  return valor;
}

function lista(nome: string): string[] {
  return (process.env[nome] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Hora do backup diário (0 a 23), ou null se estiver desligado. */
function horaDoBackup(): number | null {
  const valor = (process.env.BACKUP_DIARIO_HORA ?? "3").trim().toLowerCase();
  if (valor === "" || valor === "off") return null;
  const hora = Number(valor);
  return Number.isInteger(hora) && hora >= 0 && hora <= 23 ? hora : null;
}

export const config = {
  telegramToken: process.env.TELEGRAM_TOKEN?.trim() ?? "",
  geminiApiKey: obrigatoria("GEMINI_API_KEY"),
  geminiModelo: process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash",
  telegramPermitidos: lista("TELEGRAM_USUARIOS_PERMITIDOS"),
  caminhoBanco: process.env.CAMINHO_BANCO?.trim() || "./dados/porquinho.db",
  fuso: process.env.FUSO_HORARIO?.trim() || "America/Sao_Paulo",
  backupHora: horaDoBackup(),
};
