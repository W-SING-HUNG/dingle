/**
 * 前端测试公共 setup：注册 jest-dom 断言匹配器，每个用例后卸载 RTL 渲染树。
 */
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});
