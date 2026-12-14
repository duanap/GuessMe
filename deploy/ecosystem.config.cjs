const path = require('node:path')
module.exports = {
  apps: [
    {
      name: 'guessme',
      cwd: path.resolve(__dirname, '..'),
      script: 'dist/server/src/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      kill_timeout: 6000,
      restart_delay: 1500,
      time: true,
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '3100',
        ALLOWED_ORIGIN: 'https://guessme.example.com',
        TRUST_PROXY: '1',
      },
    },
  ],
}
