import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { federation } from '@module-federation/vite'

/**
 * Example App Page page bundle: a Module Federation remote at `dist/remoteEntry.js`.
 * `./page` resolves to `src/page.tsx`; the host `<AddonPageLoader>` mounts it at
 * `/addon/example-app-page`. The server bundle is built by `vite.config.ts`; this config
 * only appends the page, so `emptyOutDir` is false.
 *
 * The host provides react, the tRPC client and ui-library as shared singletons
 * (`import: false`): the remote never bundles them.
 */
export default defineConfig({
  plugins: [
    react(),
    federation({
      name: 'addon_example_app_page_page',
      filename: 'remoteEntry.js',
      dts: false,
      exposes: { './page': './src/page.tsx' },
      shared: {
        react: { singleton: true, requiredVersion: false, import: false },
        'react-dom': { singleton: true, requiredVersion: false, import: false },
        'react-dom/client': { singleton: true, requiredVersion: false, import: false },
        'react/jsx-runtime': { singleton: true, requiredVersion: false, import: false },
        '@tanstack/react-query': { singleton: true, requiredVersion: false, import: false },
        '@trpc/client': { singleton: true, requiredVersion: false, import: false },
        '@trpc/react-query': { singleton: true, requiredVersion: false, import: false },
        '@dominevo/ui-library': {
          singleton: true,
          requiredVersion: '>=0.1.14',
          import: false,
        },
        '@dominevo/sdk': { singleton: true, requiredVersion: false, import: false },
        '@dominevo/types': { singleton: true, requiredVersion: false, import: false },
        '@module-federation/runtime': { singleton: true, requiredVersion: false, import: false },
      },
    }),
  ],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  base: '/api/addon-pages/example-app-page/',
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: false,
    minify: true,
    lib: { entry: 'src/page.tsx', formats: ['es'], fileName: () => '_stub.js' },
  },
  server: {
    port: 3100,
    proxy: {
      '/trpc': { target: 'https://localhost:4443', ws: true, secure: false },
      '/api': { target: 'https://localhost:4443', secure: false },
    },
  },
})
