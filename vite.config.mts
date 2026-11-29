import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';

const EXPOSED_VITE_KEYS = [
  'VITE_FEDERATION_DEV_REDIRECT_URI',
  'VITE_FEDERATION_DEV_CODE_GOOGLE',
  'VITE_FEDERATION_DEV_CODE_MICROSOFT',
  'VITE_DEV_DEFAULT_ORIGIN',
] as const;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'VITE_');
  const apiTarget = env.VITE_API_URL || process.env.VITE_API_URL || 'http://localhost:4000';
  const proxyEntry = {
    target: apiTarget,
    changeOrigin: true,
  };
  const defineEnv = Object.fromEntries(
    EXPOSED_VITE_KEYS.map((key) => [`process.env.${key}`, JSON.stringify(env[key] ?? process.env[key] ?? '')])
  );

  return {
    root: path.resolve(import.meta.dirname, 'interfaces/web/client'),
    plugins: [react()],
    define: defineEnv,
    server: {
      port: 3000,
      host: '0.0.0.0',
      proxy: {
        '/api': proxyEntry,
        '/.well-known': proxyEntry,
        '/oauth2': proxyEntry,
        '/health': proxyEntry,
        '/metrics': proxyEntry,
      },
    },
    build: {
      outDir: path.resolve(import.meta.dirname, 'dist/web'),
      emptyOutDir: true,
    },
  };
});
