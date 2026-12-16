/**
 * /join/:code 加入空间
 * 已登录：自动 POST /api/spaces/join { code }，成功后短暂停留再跳空间页；
 * 未登录：引导登录/注册，带回跳地址。
 */
import { useEffect, useState } from 'react';
import { api, errorText } from '../lib/api';
import { Link, navigate } from '../lib/router';
import { useSession } from '../lib/session';
import { toast } from '../lib/toast';
import { useDocTitle } from '../lib/hooks';
import { Button, EmptyState, Icon } from '../ui';
import './workspace.css';

type JoinResponse = { space: { id: string; name: string }; joined: boolean };

export default function Join({ code }: { code?: string }) {
  const { user, loading: sessionLoading, refresh } = useSession();
  const [phase, setPhase] = useState<'joining' | 'done' | 'error'>('joining');
  const [message, setMessage] = useState('');
  const [alreadyMember, setAlreadyMember] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  useDocTitle('加入空间');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let timer: number | null = null;

    (async () => {
      try {
        const res = await api.post<JoinResponse>('/api/spaces/join', { code: code ?? '' });
        if (cancelled) return;
        setPhase('done');
        setAlreadyMember(!res.joined);
        toast.success(res.joined ? `已加入 ${res.space.name}` : `你已是 ${res.space.name} 的成员`);
        await refresh();
        timer = window.setTimeout(() => {
          if (!cancelled) navigate(`/space/${res.space.id}`, { replace: true });
        }, 1200);
      } catch (err) {
        if (cancelled) return;
        setPhase('error');
        setMessage(errorText(err));
      }
    })();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [user, code, refresh, retryTick]);

  const retry = () => {
    setMessage('');
    setPhase('joining');
    setRetryTick((t) => t + 1);
  };

  /* 会话读取中：保持 loading，不闪白 */
  if (sessionLoading) {
    return (
      <div className="page ws-join">
        <div className="dg-spinner" aria-label="正在加载" />
      </div>
    );
  }

  /* 未登录：引导登录后加入 */
  if (!user) {
    return (
      <div className="page ws-join">
        <div className="ws-join__art">
          <Icon name="users" size={28} />
        </div>
        <h1 className="ws-join__title">加入空间邀请</h1>
        <p className="ws-join__desc">登录或注册后，凭邀请码加入空间，参与投票、分账与排班。</p>
        <div className="ws-link-box" style={{ marginTop: 20, maxWidth: 320, marginInline: 'auto' }}>
          <Icon name="key" size={14} className="muted" />
          <span className="ws-link-box__url">{code}</span>
        </div>
        <div className="ws-join__actions">
          <Button
            variant="primary"
            icon="login"
            onClick={() => navigate(`/login?next=${encodeURIComponent(`/join/${code}`)}`)}
          >
            登录 / 注册后加入
          </Button>
          <Link href="/">
            <Button variant="ghost">返回首页</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (phase === 'joining') {
    return (
      <div className="page ws-join">
        <div className="dg-spinner" aria-label="正在加入" />
        <p className="ws-join__desc">正在加入空间…</p>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="page ws-join">
        <div className="ws-join__art" style={{ background: 'var(--jade-50)', color: 'var(--jade)' }}>
          <Icon name="check-circle" size={28} />
        </div>
        <h1 className="ws-join__title">{alreadyMember ? '你已是该空间成员' : '加入成功'}</h1>
        <p className="ws-join__desc">{alreadyMember ? '无需重复加入，即将进入空间。' : '即将进入空间。'}</p>
      </div>
    );
  }

  return (
    <div className="page ws-join">
      <EmptyState
        icon="x-circle"
        title="加入空间失败"
        desc={message || '邀请码已过期或已被使用。请向发起人重新索取邀请码。'}
        action={
          <div className="row row-2">
            <Button variant="secondary" icon="refresh" onClick={retry}>
              重试
            </Button>
            <Link href="/app">
              <Button variant="ghost" icon="home">
                返回工作台
              </Button>
            </Link>
          </div>
        }
      />
    </div>
  );
}
