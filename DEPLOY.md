# 🚀 Colocando o porquinho no ar no Google Cloud (grátis)

Usamos a **VM e2-micro do Free Tier do Google**, que é grátis sem prazo para acabar, dentro dos limites abaixo.
O bot usa *polling* (ele busca as mensagens no Telegram), então **não precisa abrir porta nem ter domínio**.

## ✅ O que é grátis (e o que NÃO pode mudar)

| Item | Tem que ser exatamente | Se errar |
|---|---|---|
| Tipo de máquina | **e2-micro** | outras máquinas são cobradas |
| Região | **us-central1**, **us-east1** ou **us-west1** | São Paulo e outras regiões são cobradas |
| Disco | **Disco permanente padrão (Standard)**, até **30 GB** | disco "Equilibrado"/SSD é cobrado |
| IP externo | **Efêmero** (o padrão) | IP fixo (estático) é cobrado |
| Backups/snapshots | **Sem backups** | snapshots acima do limite são cobrados |

Só **uma** e2-micro é grátis por conta. Não crie uma segunda.

## 1. Conta e proteção contra cobrança

1. Crie um **cartão virtual com limite baixo** no app do seu banco (ex: R$ 20). Se algo der errado, a cobrança não passa.
2. Acesse **console.cloud.google.com**, entre com sua conta Google e ative o teste gratuito (tipo de conta **Individual**).
3. **Crie o alerta de orçamento:** menu ☰ → **Faturamento** → **Orçamentos e alertas** → **Criar orçamento**
   → valor **R$ 5** → alertas em 50%, 90% e 100%. ⚠️ O alerta só avisa por e-mail, não desliga nada sozinho.

## 2. Criar a VM

Menu ☰ → **Compute Engine** → **Instâncias de VM** (se pedir, clique em **Ativar** a API e espere) → **Criar instância**.

| Campo | O que escolher |
|---|---|
| Nome | `porquinho` |
| Região / Zona | **us-central1 (Iowa)** / qualquer zona |
| Configuração da máquina | série **E2** → tipo **e2-micro** |
| SO e armazenamento → Alterar | **Ubuntu** → **Ubuntu 24.04 LTS (x86/64)** → tipo **Disco permanente padrão** → **30 GB** |
| Proteção de dados | **Sem backups** |
| Rede | **não** marque HTTP/HTTPS; IP externo **efêmero** |
| Observabilidade | deixe o Ops Agent **desmarcado** |

> 💡 A estimativa de preço que aparece na lateral pode mostrar alguns dólares por mês. Ela não desconta o Free Tier.
> O que vale é o relatório de faturamento (passo 6).

Clique em **Criar** e espere ficar com o ✅ verde.

## 3. Entrar na VM

Na lista de instâncias, clique no botão **SSH** da linha do `porquinho`. Abre um terminal no navegador, sem precisar
configurar chave nenhuma. 🎉

## 4. Baixar o projeto do GitHub

O repositório é privado, então a VM precisa de um **token só de leitura**:

1. No GitHub: **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. *Repository access*: **Only select repositories** → `Meu-Porquinho`.
3. *Permissions → Repository permissions → Contents*: **Read-only**. Gere e copie o token.

No terminal SSH da VM:

```bash
git config --global credential.helper store   # lembra o token para os próximos "git pull"
git clone https://github.com/pabloteodoro/Meu-Porquinho.git porquinho
# Username: pabloteodoro
# Password: cole o TOKEN (não a sua senha do GitHub). Ele não aparece enquanto você cola, é normal.
cd porquinho
```

## 5. Configurar e ligar

```bash
cp .env.example .env
nano .env          # preencha TELEGRAM_TOKEN, GEMINI_API_KEY e TELEGRAM_USUARIOS_PERMITIDOS
                   # para salvar no nano: Ctrl+O, Enter, Ctrl+X
bash scripts/instalar-servidor.sh
```

O script instala o Node 24 e o pm2, cria 2 GB de swap (a e2-micro tem só 1 GB de RAM), compila o projeto e deixa
o bot configurado para **voltar sozinho** se cair ou se a VM reiniciar.

⚠️ **Desligue o bot no seu PC** (Ctrl+C no `npm run dev`). Com o mesmo token rodando em dois lugares, o Telegram dá erro.

Mande uma mensagem para o bot. Se ele responder, acabou! 🐷

## 6. Conferir que está tudo R$ 0,00

Depois de 2 ou 3 dias: menu ☰ → **Faturamento** → **Relatórios**. O custo líquido tem que ser **R$ 0,00**
(o desconto do Free Tier aparece como crédito). Se aparecer qualquer valor, veja o **SKU** no relatório.
Ele mostra qual item está cobrando, e geralmente é o disco ou a região escolhidos errado.

## Atualizar o bot depois

No seu PC: `git push`. Na VM (botão SSH):

```bash
cd porquinho && bash scripts/atualizar.sh
```

## Comandos do dia a dia (na VM)

| Para... | Comando |
|---|---|
| ver o que o bot está fazendo | `pm2 logs porquinho` (Ctrl+C para sair) |
| ver se está rodando | `pm2 status` |
| reiniciar | `pm2 restart porquinho` |
| mudar o `.env` | `nano .env` e depois `pm2 restart porquinho` |

## ⚠️ Quando o teste gratuito acabar (90 dias)

O Google vai pedir para **ativar a conta completa**. Ative: a e2-micro continua grátis dentro do Free Tier,
e o cartão virtual e o alerta de orçamento continuam te protegendo. Se você não ativar, a VM é parada.
Mesmo assim, o bot te manda **todo dia às 3h um backup do banco** pelo Telegram (ou na hora com `/backup`).
