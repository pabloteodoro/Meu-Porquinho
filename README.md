# 🐷 Meu Porquinho

Bot de finanças pessoais que funciona como uma planilha dentro do chat. Ele entende:

- **Texto:** "gastei 30 reais em entretenimento", "almoço 25,90 e uber 14"
- **Áudio:** "Olá meu porquinho, adicionar 30 reais gasto na categoria entretenimento"
- **Foto ou PDF de comprovante:** Pix, nota fiscal, cupom do cartão

Comandos: `/resumo`, `/extrato`, `/desfazer`, `/apagar 12`, `/planilha`, `/categorias`, `/ajuda`.

## Como funciona

```
Telegram ─┐                      ┌─ Gemini (lê texto, áudio e imagem → JSON)
          ├─► core/porquinho.ts ─┤
WhatsApp ─┘   (o "cérebro")      └─ SQLite (node:sqlite) → resumo / planilha .xlsx
 (etapa 2)
```

- `src/core/` é o cérebro e não sabe nada de Telegram nem de WhatsApp. Recebe uma `Entrada` e devolve uma `Resposta`.
- `src/canais/telegram.ts` só traduz mensagens do Telegram para o cérebro e de volta.
- O WhatsApp (Baileys) vai ser outro arquivo em `src/canais/`, reaproveitando tudo.
- Comandos com `/` não gastam IA. Só frases livres, áudios e imagens passam pelo Gemini.

## Passo a passo

### 1. Pré-requisitos

- **Node.js 22.13 ou mais novo** (recomendo o 24 LTS). Confira com `node -v`.
  O banco usa o SQLite que já vem dentro do Node, então não precisa instalar nada além disso.

### 2. Crie o bot no Telegram

1. No Telegram, abra o **@BotFather** e mande `/newbot`.
2. Escolha um nome (ex: "Meu Porquinho") e um usuário terminado em `bot` (ex: `pablo_porquinho_bot`).
3. Copie o **token** que ele te der.

### 3. Pegue a chave do Gemini

1. Acesse https://aistudio.google.com/apikey e clique em **Create API key**.
2. Copie a chave.

### 4. Configure e rode

```bash
npm install
cp .env.example .env        # no Windows (PowerShell): copy .env.example .env
```

Abra o `.env` e preencha `TELEGRAM_TOKEN` e `GEMINI_API_KEY`. Depois:

```bash
npm run dev
```

### 5. Trave o bot para só você usar

Mande qualquer mensagem para o seu bot. Ele vai responder com o seu **ID do Telegram**.
Coloque esse número em `TELEGRAM_USUARIOS_PERMITIDOS` no `.env` e reinicie (`Ctrl+C` e `npm run dev`).
Pronto, agora é só falar com o porquinho! 🐷

> Para mais de uma pessoa usar (ex: você e sua namorada, cada um com seus gastos), separe os IDs por vírgula.

## Personalizando

- **Categorias:** edite `src/core/categorias.ts`. A IA só usa as categorias dessa lista.
- **Jeito de interpretar:** as instruções da IA ficam na função `instrucoes()` em `src/core/ia.ts`.
- **Modelo:** troque `GEMINI_MODEL` no `.env`. Use um modelo "Flash", que é rápido e entende imagem e áudio.

## Produção (deixar ligado)

```bash
npm run build
npm start
```

Para rodar 24h, dá para usar o `pm2` no seu PC (`npm i -g pm2 && pm2 start dist/index.js --name porquinho`)
ou subir numa VPS barata. O banco fica em `dados/porquinho.db`: **faça backup desse arquivo**.

## Próximas etapas

- [ ] **WhatsApp com Baileys** (`src/canais/whatsapp.ts`) usando o mesmo cérebro
- [ ] Juntar o usuário do Telegram e do WhatsApp na mesma conta
- [ ] Orçamento por categoria com alerta ("você já gastou 80% de Alimentação")
- [ ] Gastos recorrentes (aluguel, assinaturas) lançados automaticamente
- [ ] Gráfico de pizza no `/resumo`
