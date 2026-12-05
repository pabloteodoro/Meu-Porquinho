# 🚀 Deixando o porquinho ligado 24h na Oracle Cloud (grátis)

A Oracle Cloud tem um plano **Always Free** com máquinas virtuais (VMs) que não expiram.
Este guia sobe o porquinho numa delas, passo a passo.

> **Não precisa abrir nenhuma porta.** O bot usa *polling*: é ele que vai até o Telegram buscar
> as mensagens, então ninguém de fora precisa conseguir acessar a VM (só você, pelo SSH).

---

## 1. Crie a conta na Oracle Cloud

1. Acesse https://signup.cloud.oracle.com e preencha o cadastro.
2. Ele pede um **cartão de crédito**. É só para verificação: o plano Always Free não cobra nada.
   (Pode aparecer uma cobrança pequena que é estornada logo depois.)
3. Na hora de escolher a **Home Region**, escolha **Brazil East (São Paulo)**.

> ⚠️ **A Home Region é PERMANENTE**, não dá para trocar depois. E as VMs grátis só podem ser
> criadas nela. Escolha São Paulo para ficar perto de você.

A conta pode levar alguns minutos (às vezes algumas horas) para ficar pronta. Você recebe um e-mail.

## 2. Crie a VM

No painel da Oracle, abra o menu ☰ → **Compute** → **Instances** → **Create instance**.

1. **Name:** `porquinho` (ou o que quiser).
2. **Image and shape** → clique em **Edit**:
   - **Image:** clique em *Change image* → **Ubuntu** → **Canonical Ubuntu 24.04**.
   - **Shape:** clique em *Change shape* → **Ampere** → **VM.Standard.A1.Flex**.
     Coloque **1 OCPU** e **6 GB** de memória. (Precisa aparecer a etiqueta *Always Free-eligible*.)
3. **Networking:** deixe criar uma VCN nova, com **subnet pública**, e confirme que
   **Assign a public IPv4 address** está marcado.
4. **Add SSH keys:** escolha **Generate a key pair for me** e clique em
   **Save private key**. Guarde esse arquivo (`ssh-key-....key`) num lugar seguro:
   **sem ele você não entra na VM**, e a Oracle não guarda uma cópia.
5. Clique em **Create**. Em um ou dois minutos o estado muda para **Running**.
6. Na página da instância, copie o **Public IP address** (algo como `150.230.xx.xx`).

### Deu "Out of capacity"?

As máquinas Ampere grátis são disputadas e às vezes acabam em São Paulo. Você tem duas saídas:

- **Tentar de novo mais tarde** (de madrugada costuma funcionar), ou
- Usar o shape **VM.Standard.E2.1.Micro** (AMD, 1 GB de memória), que também é Always Free.
  É bem mais fraca, mas dá conta do porquinho, porque o script de instalação cria 2 GB de swap
  (memória extra no disco).

## 3. Entre na VM pelo SSH (PowerShell do Windows)

Abra o **PowerShell** na pasta onde você salvou a chave (ex: `Downloads`).

Primeiro, ajuste a permissão da chave. Sem isso o SSH reclama que ela está "aberta demais" e recusa:

```powershell
icacls .\ssh-key-2026-12-05.key /inheritance:r
icacls .\ssh-key-2026-12-05.key /grant:r "$($env:USERNAME):(R)"
```

(Troque `ssh-key-2026-12-05.key` pelo nome do seu arquivo.)

Agora conecte. O usuário das VMs Ubuntu da Oracle é sempre `ubuntu`:

```powershell
ssh -i .\ssh-key-2026-12-05.key ubuntu@SEU_IP
```

Na primeira vez ele pergunta se você confia na máquina: digite `yes` e Enter.
Se aparecer algo como `ubuntu@porquinho:~$`, você está dentro. Para sair, digite `exit`.

## 4. Envie o projeto para a VM

Escolha **um** dos dois jeitos.

### Jeito A: zip + scp (mais simples)

No PowerShell, **na pasta do projeto**, crie um zip sem a `node_modules`, a `dados` e o `.env`:

```powershell
Compress-Archive -Path src, scripts, package.json, package-lock.json, tsconfig.json, ecosystem.config.cjs, .env.example, README.md, DEPLOY.md -DestinationPath porquinho.zip -Force
scp -i C:\caminho\da\ssh-key-2026-12-05.key porquinho.zip ubuntu@SEU_IP:~
```

Depois, **dentro da VM**:

```bash
sudo apt-get update && sudo apt-get install -y unzip
unzip porquinho.zip -d porquinho
cd porquinho
```

(Se o `unzip` avisar que o arquivo "usa barras invertidas", pode ignorar: ele extrai certo.)

### Jeito B: git clone de um repositório privado no GitHub

Bom se você vai atualizar o bot com frequência. Crie um repositório **privado** no GitHub,
envie o projeto para ele e, **dentro da VM**:

```bash
git clone https://github.com/SEU_USUARIO/porquinho.git
cd porquinho
```

O GitHub vai pedir usuário e senha: na senha, use um **token de acesso**
(GitHub → Settings → Developer settings → Personal access tokens).

> 🔐 O `.env` **nunca** vai para o GitHub (ele está no `.gitignore`), porque tem o token do bot e a
> chave do Gemini. Você vai criar ele direto na VM, no próximo passo.

## 5. Configure e instale

Ainda **dentro da VM**, na pasta `porquinho`:

```bash
cp .env.example .env
nano .env
```

O `nano` é um editor de texto no terminal. Preencha `TELEGRAM_TOKEN`, `GEMINI_API_KEY` e
`TELEGRAM_USUARIOS_PERMITIDOS` (copie os valores do `.env` do seu PC). Para salvar e sair:

- **Ctrl+O** (salvar) → **Enter** (confirma o nome do arquivo) → **Ctrl+X** (sair).

Antes de ligar o bot na VM, **pare o `npm run dev` no seu PC** (Ctrl+C no terminal dele).
O Telegram só deixa um lugar por vez buscar as mensagens de um bot: com o mesmo token rodando
em dois lugares, os dois ficam dando erro de conflito (`409 Conflict`).

Agora rode o instalador:

```bash
bash scripts/instalar-servidor.sh
```

Ele atualiza o Ubuntu, cria o swap, instala o Node 24 e o pm2, ajusta o fuso para São Paulo,
compila o projeto e deixa o bot rodando, inclusive voltando sozinho se a VM reiniciar.
Leva alguns minutos. No fim aparece **✅ Pronto!**. Mande uma mensagem para o bot e veja se ele responde.

### Quer levar os lançamentos que já estão no seu PC?

Com o bot ainda rodando no PC, mande `/backup` para ele: chega um arquivo `.db`. Envie esse arquivo
para a VM com `scp` e, **dentro da VM**:

```bash
pm2 stop porquinho
mv ~/porquinho-backup-AAAA-MM-DD.db ~/porquinho/dados/porquinho.db
pm2 start porquinho
```

## 6. Comandos do dia a dia

Sempre **dentro da VM**:

| Para...                                  | Comando                        |
| ---------------------------------------- | ------------------------------ |
| Ver se o bot está rodando                | `pm2 status`                   |
| Ver o que o bot está fazendo (ao vivo)   | `pm2 logs porquinho` (Ctrl+C sai) |
| Reiniciar (ex: depois de mudar o `.env`) | `pm2 restart porquinho`        |
| Parar                                    | `pm2 stop porquinho`           |
| Ligar de novo                            | `pm2 start porquinho`          |
| Ver memória e CPU ao vivo                | `pm2 monit`                    |
| Atualizar para uma versão nova do código | `bash scripts/atualizar.sh`    |

O `scripts/atualizar.sh` faz `git pull` (se você usou o Jeito B), compila e reinicia.
Se você usou o Jeito A, envie e descompacte o zip novo por cima (`unzip -o`) antes de rodar.

## 💾 Backup

Todo dia, às 3h (horário de `BACKUP_DIARIO_HORA` no `.env`), o bot manda uma cópia do banco para
o **primeiro ID** de `TELEGRAM_USUARIOS_PERMITIDOS`. Você também pode pedir a qualquer hora com `/backup`.

Para restaurar, é só colocar o arquivo em `dados/porquinho.db` (com o bot parado) e ligar de novo.

## ⚠️ Atenção: a Oracle pode desligar VMs grátis paradas

A Oracle pode **PARAR** (não apagar) uma VM Always Free considerada ociosa: quando, durante
**7 dias**, o uso de **CPU, rede e memória** fica abaixo de **~20%**. O porquinho gasta muito pouco,
então isso pode acontecer com ele.

- A Oracle **avisa por e-mail** antes.
- Se acontecer, seus dados continuam lá: entre no painel → **Compute** → **Instances** → sua VM →
  **Start**. O pm2 liga o bot sozinho quando a VM sobe.

**Para evitar de vez:** converta a conta para **Pay As You Go** (menu ☰ → **Billing & Cost Management**
→ **Upgrade and Manage Payment**). Contas pagas não sofrem essa limpeza, e os recursos Always Free
**continuam grátis**. Para dormir tranquilo, crie um orçamento com alerta:
**Billing & Cost Management** → **Budgets** → **Create Budget**, valor **R$ 1**, com alerta por e-mail.
Se algum dia algo começar a cobrar, você fica sabendo na hora.

E se tudo der errado, o **backup diário pelo Telegram** é a sua rede de segurança: com o último
arquivo `.db` dá para subir o porquinho de novo em qualquer lugar.
