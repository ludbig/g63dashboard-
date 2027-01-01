import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import legacy from "@vitejs/plugin-legacy";

// Identificador de build: queda embebido en el bundle (__BUILD__) y como <meta name="build">
// en index.html. El servidor lo lee de dist/index.html en /api/version y el frontal compara:
// si cambia, el marco digital se recarga solo (sin ADB) tras cada deploy.
const buildId = process.env.BUILD_ID ?? new Date().toISOString().replace(/[:.]/g, "-");

export default defineConfig({
  define: {
    __BUILD__: JSON.stringify(buildId),
  },
  plugins: [
    react(),
    legacy({
      targets: ["chrome >= 106"],
      modernPolyfills: true,
    }),
    {
      name: "home-build-meta",
      transformIndexHtml(html) {
        return html.replace("</head>", `<meta name="build" content="${buildId}" /></head>`);
      },
    },
  ],
  build: {
    target: "chrome106",
    cssTarget: "chrome106",
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
});
