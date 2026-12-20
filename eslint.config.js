import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

/**
 * 定了 Dingle —— ESLint 扁平配置。
 * 前端（TS/TSX）走 typescript-eslint 推荐集 + react-hooks + jsx-a11y 规则；
 * 后端与脚本是纯 ESM JS，只校验 Node 环境的基础错误；
 * 最后一层关掉与 Prettier 冲突的格式类规则。
 */
export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'data/**', 'qa-reports/**', 'coverage/**']
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['web/src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } }
    },
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // react-hooks v7 的 recommended 里混入了 React Compiler 专用约束。
      // 本项目未接 React Compiler，「effect 内同步 setState」「渲染期派生状态」是
      // 服务端快照镜像的正常写法，关掉这两条以免用错误规则倒逼架构重写；
      // purity / immutability / rules-of-hooks / exhaustive-deps 仍然保留为错误。
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/set-state-in-render': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }]
    }
  },
  {
    files: ['server/**/*.js', 'scripts/**/*.{js,mjs}', 'tests/**/*.js', 'deploy/**/*.mjs'],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node }
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      // 纯 JS 文件不需要 TS 版规则，避免同一条问题被报两次
      '@typescript-eslint/no-unused-vars': 'off'
    }
  },
  prettier
);
