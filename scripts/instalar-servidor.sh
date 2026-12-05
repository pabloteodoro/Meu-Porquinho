#!/usr/bin/env bash
# Prepara uma VM Ubuntu nova e deixa o porquinho rodando 24h com o pm2.
# Rode de dentro da pasta do projeto:  bash scripts/instalar-servidor.sh
set -euo pipefail

passo() { echo; echo "🐷 $*"; }

passo "Atualizando o sistema e instalando curl, unzip e git..."
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y curl unzip git

if [ -z "$(swapon --show --noheadings)" ]; then
  passo "Criando 2 GB de swap em /swapfile (memória extra para VMs pequenas)..."
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
else
  passo "Já existe swap, pulando."
fi

versao_node=0
if command -v node >/dev/null 2>&1; then
  versao_node="$(node -p 'process.versions.node.split(".")[0]')"
fi
if [ "$versao_node" -lt 24 ]; then
  passo "Instalando o Node.js 24 (NodeSource)..."
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y nodejs
else
  passo "Node.js $(node -v) já instalado, pulando."
fi

passo "Instalando o pm2..."
sudo npm i -g pm2

passo "Ajustando o fuso horário para America/Sao_Paulo..."
sudo timedatectl set-timezone America/Sao_Paulo

if [ ! -f .env ]; then
  echo
  echo "❌ Não achei o arquivo .env nesta pasta ($(pwd))."
  echo "   Crie ele assim e preencha os valores:"
  echo
  echo "     cp .env.example .env && nano .env"
  echo
  echo "   Depois rode este script de novo."
  exit 1
fi

passo "Instalando as dependências e compilando..."
npm install
npm run build

passo "Subindo o porquinho no pm2..."
pm2 delete porquinho >/dev/null 2>&1 || true
pm2 start ecosystem.config.cjs
pm2 save
sudo env PATH="$PATH:/usr/bin" "$(command -v pm2)" startup systemd -u "$USER" --hp "$HOME"
pm2 install pm2-logrotate

echo
echo "✅ Pronto! O porquinho está no ar e volta sozinho se a VM reiniciar."
echo
echo "Comandos úteis:"
echo "  pm2 logs porquinho      # ver o que o bot está fazendo (Ctrl+C para sair)"
echo "  pm2 status              # ver se está rodando"
echo "  pm2 restart porquinho   # reiniciar (ex: depois de mudar o .env)"
