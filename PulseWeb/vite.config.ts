import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  // 1. Приоритет переменной из .env.local (VITE_API_TARGET)
  // 2. В режиме production -> серверный IP
  // 3. В режиме development -> локальный IP разработчика
  const TARGET =
    env.VITE_API_TARGET ||
    (mode === 'production' ? 'http://192.168.0.4:5050' : 'https://192.168.0.12:7211')

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      proxy: {
        '/Chats': { target: TARGET, secure: false, changeOrigin: true },
        '/Experiences': { target: TARGET, secure: false, changeOrigin: true },
        '/Workers': { target: TARGET, secure: false, changeOrigin: true },
        '/Clients': { target: TARGET, secure: false, changeOrigin: true },
        '/Requests': { target: TARGET, secure: false, changeOrigin: true },
        '/Reports': { target: TARGET, secure: false, changeOrigin: true },
        '/CheckListTemplates': { target: TARGET, secure: false, changeOrigin: true },
        '/Managers': { target: TARGET, secure: false, changeOrigin: true },
        '/Accounts': { target: TARGET, secure: false, changeOrigin: true },
        '/DeveloperTickets': { target: TARGET, secure: false, changeOrigin: true },
        '/ManagerTasks': { target: TARGET, secure: false, changeOrigin: true },
        '/managertasks': { target: TARGET, secure: false, changeOrigin: true },
        '/PlannedMaintenance': { target: TARGET, secure: false, changeOrigin: true },
        '/plannedmaintenance': { target: TARGET, secure: false, changeOrigin: true },
        '/WorkersSkip': { target: TARGET, secure: false, changeOrigin: true },
        '/workersskip': { target: TARGET, secure: false, changeOrigin: true },
        '/Stats': { target: TARGET, secure: false, changeOrigin: true },
        '/Notification': { target: TARGET, secure: false, changeOrigin: true },
        '/notifications': { target: TARGET, secure: false, changeOrigin: true },
        '/ClientMessage': { target: TARGET, secure: false, changeOrigin: true },
        '/documents': { target: TARGET, secure: false, changeOrigin: true },
        '/auth': { target: TARGET, secure: false, changeOrigin: true },
        '/hubs': { target: TARGET, secure: false, changeOrigin: true, ws: true },
      },
    },
  }
})
