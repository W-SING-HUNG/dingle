/**
 * SSE 推送：按决策 id 维护订阅者集合。零依赖。
 */
import { HttpError } from './http.js';

const channels = new Map(); // decisionId -> Set<res>
const MAX_SUBSCRIBERS_PER_CHANNEL = 100;
let heartbeat = null;

function ensureHeartbeat() {
  if (heartbeat) return;
  heartbeat = setInterval(() => {
    for (const [, set] of channels) {
      for (const res of set) {
        try {
          res.write(': ping\n\n');
        } catch {
          /* 忽略断开的连接 */
        }
      }
    }
  }, 25_000);
  heartbeat.unref?.();
}

export function subscribe(
  ctx,
  decisionId,
  initialEvent,
  { maxSubscribers = MAX_SUBSCRIBERS_PER_CHANNEL } = {}
) {
  const { req, res } = ctx;
  let set = channels.get(decisionId);
  if (!set) {
    set = new Set();
    channels.set(decisionId, set);
  }
  // 上限判断必须在写响应头 / 首帧之前：超限走统一错误出口返回 JSON 429，
  // 不能先 writeHead(200) 再抛错（此时状态码已定，429 到不了客户端）。
  if (set.size >= maxSubscribers) {
    throw new HttpError(429, 'RATE_LIMITED', '当前实时订阅人数已达上限，请稍后再试');
  }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('retry: 3000\n\n');
  if (initialEvent) writeEvent(res, initialEvent.event, initialEvent.data);

  set.add(res);
  ensureHeartbeat();

  const cleanup = () => {
    const s = channels.get(decisionId);
    if (s) {
      s.delete(res);
      if (s.size === 0) channels.delete(decisionId);
    }
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
  res.on('error', cleanup);
  res.on('close', cleanup);
  ctx.sent = true;
}

function writeEvent(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    /* 忽略 */
  }
}

export function emit(decisionId, event, data) {
  const set = channels.get(decisionId);
  if (!set || set.size === 0) return 0;
  for (const res of set) writeEvent(res, event, data);
  return set.size;
}

export function subscriberCount(decisionId) {
  return channels.get(decisionId)?.size || 0;
}
