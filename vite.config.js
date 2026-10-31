import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: {
    port: 5173,
    host: true,
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'robots.txt'],
      manifest: {
        name: 'LanguageMaster - 戰術單字記憶系統',
        short_name: 'LanguageMaster',
        description: '高科技鋼彈機械風格的間隔重複單字記憶 Web App',
        theme_color: '#070c14',
        background_color: '#070c14',
        display: 'standalone',
        icons: [
          {
            src: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" fill="%2300f2ff"%3E%3Crect width="192" height="192" fill="%23070c14"/%3E%3Cpath d="M96 20L20 60l76 40 76-40-76-40zM20 132l76 40 76-40M20 96l76 40 76-40" stroke="%2300f2ff" stroke-width="8" fill="none"/%3E%3C/svg%3E',
            sizes: '192x192',
            type: 'image/svg+xml',
          },
        ],
      },
    }),
  ],
});
