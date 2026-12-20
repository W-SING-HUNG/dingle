import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * 前端测试运行器配置：jsdom 环境，仅收集 web/src 下的 *.test.ts(x)。
 * 测试文件不被生产入口引用，Vite 构建不会把它们打进 dist。
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./web/src/test/setup.ts'],
    include: ['web/src/**/*.test.{ts,tsx}'],
    globals: false,
    css: false,
    restoreMocks: true,
    reporters: ['default']
  }
});
