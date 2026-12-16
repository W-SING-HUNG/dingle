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

async function rawFetch(
  method: string,
  path: string,
  body: unknown,
  opts: Options,
  accept: string
): Promise<{ res: Response; text: string }> {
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
    const res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: accept,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal
    });
    return { res, text: await res.text() };
  } catch (err) {
    if (opts.signal?.aborted) throw err; // 调用方主动取消：保留原生 AbortError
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
  const { res, text } = await rawFetch(method, path, body, opts, 'application/json');
  if (!res.ok) throw parseError(res.status, text);
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(res.status, 'BAD_RESPONSE', '服务返回的数据格式异常，请稍后重试。');
  }
}

/** 下载二进制/文本附件（如 .ics）：错误仍按 JSON 错误体解析 */
export async function fetchBlob(
  path: string,
  opts: Options = {}
): Promise<{ blob: Blob; filename: string | null }> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { Accept: '*/*' },
    signal: opts.signal
  });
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

/** 统一把异常转成一句人话 */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return '请求处理失败，请稍后重试。';
}
