import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { config } from "../config.js";

export type TipoLancamento = "gasto" | "receita";
export type Origem = "texto" | "audio" | "imagem";

export interface Lancamento {
  id: number;
  usuario: string;
  tipo: TipoLancamento;
  valor_centavos: number;
  categoria: string;
  descricao: string;
  data: string; // AAAA-MM-DD
  origem: Origem;
  criado_em: string;
}

export type NovoLancamento = Omit<Lancamento, "id" | "criado_em">;

mkdirSync(dirname(config.caminhoBanco), { recursive: true });
const db = new DatabaseSync(config.caminhoBanco);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS lancamentos (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario        TEXT    NOT NULL,
    tipo           TEXT    NOT NULL CHECK (tipo IN ('gasto', 'receita')),
    valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
    categoria      TEXT    NOT NULL,
    descricao      TEXT    NOT NULL DEFAULT '',
    data           TEXT    NOT NULL,
    origem         TEXT    NOT NULL DEFAULT 'texto',
    criado_em      TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_lanc_usuario_data ON lancamentos (usuario, data);
`);

const stInserir = db.prepare(`
  INSERT INTO lancamentos (usuario, tipo, valor_centavos, categoria, descricao, data, origem)
  VALUES (:usuario, :tipo, :valor_centavos, :categoria, :descricao, :data, :origem)
`);
const stPorPeriodo = db.prepare(`
  SELECT * FROM lancamentos
  WHERE usuario = :usuario AND data BETWEEN :inicio AND :fim
  ORDER BY data, id
`);
const stUltimos = db.prepare(`
  SELECT * FROM lancamentos WHERE usuario = :usuario ORDER BY id DESC LIMIT :limite
`);
const stApagar = db.prepare(`DELETE FROM lancamentos WHERE id = :id AND usuario = :usuario`);
const stBuscar = db.prepare(`SELECT * FROM lancamentos WHERE id = :id AND usuario = :usuario`);

export function inserir(l: NovoLancamento): Lancamento {
  const r = stInserir.run({ ...l });
  return buscar(l.usuario, Number(r.lastInsertRowid))!;
}

export function buscar(usuario: string, id: number): Lancamento | undefined {
  return stBuscar.get({ id, usuario }) as Lancamento | undefined;
}

export function listarPeriodo(usuario: string, inicio: string, fim: string): Lancamento[] {
  return stPorPeriodo.all({ usuario, inicio, fim }) as unknown as Lancamento[];
}

export function ultimos(usuario: string, limite = 10): Lancamento[] {
  return stUltimos.all({ usuario, limite }) as unknown as Lancamento[];
}

/** Apaga um lançamento do próprio usuário. Devolve o que foi apagado (ou undefined). */
export function apagar(usuario: string, id: number): Lancamento | undefined {
  const l = buscar(usuario, id);
  if (l) stApagar.run({ id, usuario });
  return l;
}

/** Cópia consistente do banco (funciona mesmo com o bot rodando e o WAL aberto). */
export function copiaDoBanco(): Buffer {
  const destino = join(tmpdir(), `porquinho-backup-${Date.now()}.db`);
  try {
    db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
    return readFileSync(destino);
  } finally {
    rmSync(destino, { force: true });
  }
}
