import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
const target = 'http://127.0.0.1:' + (process.env.PORT || '3100')
export default defineConfig({
  plugins: [vue()],
  server: { proxy: { '/socket.io': { target, ws: true }, '/healthz': target } },
})
