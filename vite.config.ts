import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5173,
    watch: { usePolling: true, interval: 500 },
  },
  build: {
    target: "es2022",
    outDir: "dist",
    assetsDir: "assets",
    // Windows 回收站不可用时 vite 的 safe-delete 会整包构建失败；改为不清理、只覆盖写入。
    emptyOutDir: false,
    // 字体子集化后，主包仍是最大的 JS 块；给提示阈值留余量并拆出稳定的 three 厂商块。
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three"],
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
