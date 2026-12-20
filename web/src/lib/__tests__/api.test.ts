import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, errorText, isAbortError } from '../api';

describe('isAbortError', () => {
  it('识别原生 AbortError', () => {
    expect(isAbortError(new DOMException('aborted', 'AbortError'))).toBe(true);
  });

  it('普通 Error / null / 非对象不算取消', () => {
    expect(isAbortError(new Error('boom'))).toBe(false);
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError('AbortError')).toBe(false);
    expect(isAbortError({ name: 'AbortError' })).toBe(true);
  });
});

describe('errorText', () => {
  it('ApiError 沿用其消息', () => {
    expect(errorText(new ApiError(401, 'BAD_CREDENTIALS', '密码不正确'))).toBe('密码不正确');
  });

  it('普通 Error 沿用 message', () => {
    expect(errorText(new Error('网络断开'))).toBe('网络断开');
  });

  it('其余类型走兜底文案', () => {
    expect(errorText('oops')).toBe('请求处理失败，请稍后重试。');
    expect(errorText(undefined)).toBe('请求处理失败，请稍后重试。');
  });
});

describe('request 错误解析', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('非 2xx 且带 JSON 错误体时解析 code 与 message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: '操作过于频繁' } }), {
            status: 429
          })
      )
    );
    await expect(api.get('/api/x')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
      message: '操作过于频繁'
    });
  });

  it('错误体非 JSON 时回落到状态码文案', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('boom', { status: 500, statusText: 'boom' }))
    );
    await expect(api.get('/api/x')).rejects.toMatchObject({ code: 'ERROR', status: 500 });
  });

  it('fetch 抛错归为 NETWORK', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')))
    );
    await expect(api.get('/api/x')).rejects.toMatchObject({ code: 'NETWORK' });
  });

  it('空响应体判为 BAD_RESPONSE', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 200 }))
    );
    await expect(api.get('/api/x')).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  });
});
