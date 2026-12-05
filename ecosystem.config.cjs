// Configuração do pm2: mantém o porquinho ligado 24h e religa sozinho se cair.
module.exports = {
  apps: [
    {
      name: "porquinho",
      script: "dist/index.js",
      cwd: __dirname,
      max_memory_restart: "400M",
      restart_delay: 5000,
      env: {
        NODE_ENV: "production",
        NODE_NO_WARNINGS: "1",
      },
    },
  ],
};
