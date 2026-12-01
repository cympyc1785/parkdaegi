import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { apiOptionsFromEnv, createApi } from './server/app';

// npm run dev / npm run preview 에서도 Backend API(/api/*)를 같은 포트로 제공 → 별도 서버 실행 불필요.
// 데이터는 SQLite server-data/parkdaegi.db (환경 변수 DB_FILE 로 변경 가능). 다른 환경 변수는 server/index.ts 와 동일
function parkdaegiApi(): Plugin {
  let api: ReturnType<typeof createApi> | undefined;
  const get = () => (api ??= createApi(apiOptionsFromEnv(process.env, resolve(process.env.DB_FILE ?? 'server-data/parkdaegi.db'))));
  return {
    name: 'parkdaegi-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void get().handle(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void get().handle(req, res, next));
    },
  };
}

// base './' → 빌드 결과(dist)를 어느 경로에 올려도 동작 (GitHub Pages 등)
export default defineConfig(({ isSsrBuild }) => ({
  base: './',
  plugins: isSsrBuild ? [] : [react(), parkdaegiApi()],
  server: { port: 5173, open: false, watch: { ignored: ['**/server-data/**'] } },
  // 서버 빌드: node:sqlite 등 Node 내장 모듈은 번들에 넣지 않음
  build: isSsrBuild ? { outDir: 'dist-server', emptyOutDir: true, target: 'node22', rollupOptions: { external: [/^node:/] } } : undefined,
}));
