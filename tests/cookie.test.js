/**
 * Cookie Secure 判定：纯函数级单测，不启服务。
 * 关心的三件事：
 *  1) 显式开关优先（1 强制开，0 强制关）；
 *  2) 没有显式开关时，只有信任代理（DINGLE_TRUST_PROXY=1）才采信 X-Forwarded-Proto；
 *  3) 不信任代理时，任何伪造的 https 头都不生效。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestIsSecure } from '../server/auth.js';

function ctxWith(proto) {
  return { req: { headers: proto == null ? {} : { 'x-forwarded-proto': proto } } };
}

function withEnv(pairs, fn) {
  const saved = {};
  for (const key of Object.keys(pairs)) {
    saved[key] = process.env[key];
    if (pairs[key] === undefined) delete process.env[key];
    else process.env[key] = pairs[key];
  }
  try {
    return fn();
  } finally {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

test('默认（无环境变量、无代理）：不下发 Secure Cookie', () => {
  withEnv({ DINGLE_COOKIE_SECURE: undefined, DINGLE_TRUST_PROXY: undefined }, () => {
    assert.equal(requestIsSecure(ctxWith('https')), false, '不可信来源的 https 头不应生效');
    assert.equal(requestIsSecure(null), false, '没有上下文时按非安全处理');
  });
});

test('DINGLE_COOKIE_SECURE=1 强制开启，=0 强制关闭', () => {
  withEnv({ DINGLE_COOKIE_SECURE: '1', DINGLE_TRUST_PROXY: undefined }, () => {
    assert.equal(requestIsSecure(ctxWith(null)), true);
  });
  withEnv({ DINGLE_COOKIE_SECURE: '0', DINGLE_TRUST_PROXY: '1' }, () => {
    assert.equal(requestIsSecure(ctxWith('https')), false, '显式关闭优先于代理头');
  });
});

test('信任代理时按 X-Forwarded-Proto 判定，并支持逗号串与大小写', () => {
  withEnv({ DINGLE_COOKIE_SECURE: undefined, DINGLE_TRUST_PROXY: '1' }, () => {
    assert.equal(requestIsSecure(ctxWith('https')), true);
    assert.equal(requestIsSecure(ctxWith('HTTPS')), true);
    assert.equal(requestIsSecure(ctxWith('https, http')), true, '取第一段');
    assert.equal(requestIsSecure(ctxWith('http')), false);
    assert.equal(requestIsSecure(ctxWith(null)), false);
  });
});

test('数组形式的头也能处理', () => {
  withEnv({ DINGLE_COOKIE_SECURE: undefined, DINGLE_TRUST_PROXY: '1' }, () => {
    const ctx = { req: { headers: { 'x-forwarded-proto': ['https'] } } };
    assert.equal(requestIsSecure(ctx), true);
  });
});
