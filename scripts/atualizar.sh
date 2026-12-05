#!/usr/bin/env bash
# Atualiza o porquinho no servidor: baixa o código novo, compila e reinicia.
# Rode de dentro da pasta do projeto:  bash scripts/atualizar.sh
set -euo pipefail

if [ -d .git ]; then
  echo "🐷 Baixando a versão nova (git pull)..."
  git pull
fi

echo "🐷 Instalando as dependências e compilando..."
npm install
npm run build

echo "🐷 Reiniciando..."
pm2 restart porquinho

echo "✅ Atualizado!"
