import { useEffect, useMemo, useRef, useState } from 'react';
import { api, errorText } from '../lib/api';
import { useSession, type User } from '../lib/session';
import { Link, navigate, useLocation } from '../lib/router';
import { useAction, useDocTitle } from '../lib/hooks';
import { toast } from '../lib/toast';
import { Button, Field, Input } from '../ui/core';
import { Icon } from '../ui/Icon';
import { AvatarGroup, BrandMark, Card } from '../ui';
import './auth.css';

/** next 只允许站内相对路径：必须以 / 开头，且不是 // 或 /\ 开头 */
function safeNext(raw?: string | null) {
  if (!raw) return null;
  const v = raw.trim();
  if (!v.startsWith('/')) return null;
  if (v.startsWith('//') || v.startsWith('/\\')) return null;
  return v;
}

const ASIDE_POINTS = [
  {
    icon: 'users' as const,
    t: '空间与历史',
    d: '空间内的决策、分配与排班记录集中留存，无需翻查聊天记录'
  },
  { icon: 'eye' as const, t: '参与进度', d: '查看参与率与待投票成员' },
  { icon: 'shield' as const, t: '结果凭据', d: '导出带完整性哈希的 JSON 凭据，可独立重算复核' }
];

export default function Auth() {
  const { pathname, query } = useLocation();
  const { user, loading, setUser } = useSession();
  const mode: 'login' | 'register' = pathname.startsWith('/register') ? 'register' : 'login';
  useDocTitle(mode === 'login' ? '登录' : '注册');

  const next = useMemo(() => safeNext(query.next), [query.next]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);

  const submitAction = useAction(
    async () => {
      const body =
        mode === 'login'
          ? { email: email.trim(), password }
          : { email: email.trim(), password, name: name.trim() };
      const res = await api.post<{ user: User }>(
        mode === 'login' ? '/api/auth/login' : '/api/auth/register',
        body
      );
      setUser(res.user);
      toast.success(mode === 'login' ? '登录成功' : '账号创建成功');
      navigate(next || '/app', { replace: true });
    },
    {
      onError: (err) => setError(errorText(err))
    }
  );

  useEffect(() => {
    if (!loading && user) {
      navigate(next || '/app', { replace: true });
    }
  }, [loading, user, next]);

  const switchMode = (to: 'login' | 'register') => {
    const q = next ? `?next=${encodeURIComponent(next)}` : '';
    navigate(`/${to}${q}`, { replace: true });
    setError(null);
    setFieldErrors({});
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (mode === 'register' && name.trim().length < 1) errs.name = '请填写昵称';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) errs.email = '邮箱格式无效';
    if (password.length < 8) errs.password = '密码至少 8 位';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validate()) {
      // 待错误文案渲染后，把焦点移到第一个无效控件
      window.setTimeout(() => {
        const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.focus();
      }, 0);
      return;
    }
    void submitAction.run();
  };

  const title = mode === 'login' ? '登录' : '创建账号';
  const sub =
    mode === 'login'
      ? '登录后可创建决策、管理空间、导出结果凭据；仅参与投票无需注册。'
      : '注册无需邮箱验证，提交后直接进入工作台。';

  return (
    <div className="auth-wrap page">
      <div className="auth-grid">
        <div className="auth-main">
          <div className="auth-head">
            <span className="auth-brand">
              <BrandMark size={28} />
              <span className="auth-brand__name">定了 Dingle</span>
            </span>
            <h1 className="auth-title">{title}</h1>
            <p className="muted auth-sub">{sub}</p>
          </div>

          <Card className="auth-card">
            <form ref={formRef} onSubmit={submit} className="stack-4" noValidate>
              {error ? (
                <div className="auth-error" role="alert">
                  <Icon name="alert" size={15} />
                  <span>{error}</span>
                </div>
              ) : null}

              {mode === 'register' ? (
                <Field
                  label="昵称"
                  required
                  error={fieldErrors.name}
                  htmlFor="auth-name"
                  hint="参与者投票时看到的昵称，最多 24 个字"
                >
                  <Input
                    id="auth-name"
                    className="auth-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="比如：阿航"
                    autoComplete="nickname"
                    maxLength={24}
                    aria-invalid={Boolean(fieldErrors.name)}
                  />
                </Field>
              ) : null}

              <Field label="邮箱" required error={fieldErrors.email} htmlFor="auth-email">
                <Input
                  id="auth-email"
                  className="auth-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  inputMode="email"
                  aria-invalid={Boolean(fieldErrors.email)}
                />
              </Field>

              <Field
                label="密码"
                required
                error={fieldErrors.password}
                htmlFor="auth-password"
                hint={mode === 'register' ? '至少 8 位，可混合字母与数字' : undefined}
              >
                <div className="auth-pw">
                  <Input
                    id="auth-password"
                    className="auth-input"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? '设置一个密码' : '输入密码'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    aria-invalid={Boolean(fieldErrors.password)}
                  />
                  <button
                    type="button"
                    className="dg-iconbtn auth-eye"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    <Icon name={showPassword ? 'eye-off' : 'eye'} size={17} />
                  </button>
                </div>
              </Field>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                block
                loading={submitAction.pending}
                disabled={submitAction.pending}
              >
                {mode === 'login' ? '登录' : '创建账号'}
              </Button>

              <div className="auth-switch t-sm muted">
                {mode === 'login' ? (
                  <>
                    还没有账号？
                    <button type="button" onClick={() => switchMode('register')}>
                      注册账号
                    </button>
                  </>
                ) : (
                  <>
                    已经有账号了？
                    <button type="button" onClick={() => switchMode('login')}>
                      前往登录
                    </button>
                  </>
                )}
              </div>
            </form>
          </Card>

          <p className="t-xs muted auth-foot">
            继续即表示你已阅读并同意
            <Link href="/terms" className="auth-foot-link">
              《服务条款》
            </Link>
            与
            <Link href="/privacy" className="auth-foot-link">
              《隐私政策》
            </Link>
            ，并了解
            <Link href="/data-and-cookies" className="auth-foot-link">
              《数据处理与 Cookie 说明》
            </Link>
            。
          </p>
        </div>

        <aside className="auth-aside">
          <div className="stack-5">
            <div>
              <div className="eyebrow">注册后可用功能</div>
              <h2 className="auth-aside__title">发起决策并管理空间</h2>
            </div>
            <ul className="auth-bullets">
              {ASIDE_POINTS.map((it) => (
                <li key={it.t}>
                  <span className="auth-bullet-icon">
                    <Icon name={it.icon} size={17} />
                  </span>
                  <span>
                    <strong>{it.t}</strong>
                    <span className="t-sm muted auth-bullet-desc">{it.d}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="auth-cred">
              <div className="row row-2">
                <BrandMark size={22} />
                <strong>结果已生成 · 哈希可核对</strong>
              </div>
              <div className="t-xs muted auth-cred__mono">凭据可导出 · 选票与结果一致 · 6 人参与</div>
              <AvatarGroup
                people={[{ name: '小雅' }, { name: '阿航' }, { name: '小满' }, { name: '大文' }]}
                max={4}
              />
            </div>
            <div className="auth-note">
              <Icon name="info" size={15} />
              <span>
                仅参与投票<strong>无需注册</strong>：打开分享链接，填写昵称即可投票。
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
