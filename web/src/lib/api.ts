/**
 * API 客户端：统一错误、统一 JSON、同源 Cookie、统一超时与取消语义。
 */

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type Options = {
  signal?: AbortSignal;
  timeout?: number;
};

/** 请求默认超时（毫秒）；超时后中止 fetch 并以 TIMEOUT 错误抛出 */
const DEFAULT_TIMEOUT_MS = 20000;

/** 归属为调用方主动取消：页面据此静默丢弃，不当成错误提示 */
export function isAbortError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError');
}

function parseError(status: number, text: string): ApiError {
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  const err = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
  return new ApiError(status, err?.code || 'ERROR', err?.message || `请求失败（${status}）`, err?.details);
}

/**
 * 带超时与取消联动的 fetch 封装。
 * 调用方 signal 取消时保留原生 AbortError；超时或非主动取消按网络/超时错误归类。
 */
async function baseFetch(
  method: string,
  path: string,
  body: unknown,
  opts: Options,
  accept: string
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeout ?? DEFAULT_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    return await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: accept,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal
    });
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    if (timedOut) throw new ApiError(0, 'TIMEOUT', '请求超时，请检查网络后重试。');
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(0, 'TIMEOUT', '请求超时，请检查网络后重试。');
    }
    throw new ApiError(0, 'NETWORK', '网络连接异常，请检查网络后重试。');
  } finally {
    window.clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onExternalAbort);
  }
}

async function request<T>(method: string, path: string, body?: unknown, opts: Options = {}): Promise<T> {
  const res = await baseFetch(method, path, body, opts, 'application/json');
  const text = await res.text();
  if (!res.ok) throw parseError(res.status, text);
  if (!text.trim()) throw new ApiError(res.status, 'BAD_RESPONSE', '服务返回的数据格式异常，请稍后重试。');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(res.status, 'BAD_RESPONSE', '服务返回的数据格式异常，请稍后重试。');
  }
}

/** 下载二进制/文本附件（如 .ics）：与 JSON 请求共用超时与取消语义，错误按 JSON 错误体解析 */
export async function fetchBlob(
  path: string,
  opts: Options = {}
): Promise<{ blob: Blob; filename: string | null }> {
  const res = await baseFetch('GET', path, undefined, opts, '*/*');
  const disposition = res.headers.get('content-disposition') || '';
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  let filename: string | null = null;
  if (star) {
    try {
      filename = decodeURIComponent(star[1]);
    } catch {
      filename = star[1];
    }
  } else if (plain) {
    filename = plain[1];
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw parseError(res.status, text);
  }
  return { blob: await res.blob(), filename };
}

export const api = {
  get: <T = unknown>(path: string, opts?: Options) => request<T>('GET', path, undefined, opts),
  post: <T = unknown>(path: string, body?: unknown, opts?: Options) =>
    request<T>('POST', path, body ?? {}, opts),
  put: <T = unknown>(path: string, body?: unknown, opts?: Options) =>
    request<T>('PUT', path, body ?? {}, opts),
  patch: <T = unknown>(path: string, body?: unknown, opts?: Options) =>
    request<T>('PATCH', path, body ?? {}, opts),
  del: <T = unknown>(path: string, opts?: Options) => request<T>('DELETE', path, undefined, opts)
};

/** 把异常归一化为可读文案：ApiError 沿用其消息，Error 沿用 message，其余按兜底文案 */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return '请求处理失败，请稍后重试。';
}
