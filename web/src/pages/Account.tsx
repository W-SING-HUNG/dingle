/**
 * /me 我的：资料、我的决策 / 分配 / 排班、设置。
 */
import { useRef, useState } from 'react';
import { useAction, useAsync, useDocTitle } from '../lib/hooks';
import { api, errorText } from '../lib/api';
import { downloadJson } from '../lib/download';
import { Link, navigate } from '../lib/router';
import { useSession, type User } from '../lib/session';
import { AVATAR_COLORS, fmtDateTime, fmtRelative } from '../lib/format';
import { toast } from '../lib/toast';
import { useTheme, THEME_LABEL, type ThemeMode } from '../lib/theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorPanel,
  Icon,
  IconButton,
  Input,
  Modal,
  Panel,
  Segmented,
  Skeleton,
  Tabs
} from '../ui';
import type { ReactNode } from 'react';
import { METHOD_META } from './decision/meta';
import type { Method } from './decision/types';
import './workspace.css';

const AVATAR_IDS = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'];

type DecisionItem = {
  id: string;
  title: string;
  method: string;
  status: 'open' | 'closed' | 'canceled';
  createdAt: string;
};
type SplitItem = {
  id: string;
  kind: string;
  kindLabel: string;
  title: string;
  createdAt: string;
  payload: { members?: { id: string; name: string }[] };
  result: { transfers?: unknown[]; transferCount?: number } | null;
};
type ScheduleItem = {
  id: string;
  title: string;
  createdAt: string;
  payload: { slots?: unknown[]; members?: unknown[] };
  result: { fairness?: { score?: number; verdict?: string }; feasible?: boolean } | null;
};

type TabKey = 'decisions' | 'splits' | 'schedules';

/** 决策状态徽章：进行中 / 已取消 / 已结束 */
function statusBadge(status: DecisionItem['status']) {
  if (status === 'open') return <Badge tone="brand">进行中</Badge>;
  if (status === 'canceled') return <Badge>已取消</Badge>;
  return <Badge tone="jade">已结束</Badge>;
}

export default function Account() {
  useDocTitle('我的');
  const { user, loading: sessionLoading, refresh, logout } = useSession();
  const [tab, setTab] = useState<TabKey>('decisions');
  const { mode, setMode } = useTheme();

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  const decisions = useAsync<{ items: DecisionItem[] }>(() => api.get('/api/me/decisions'), [], {
    enabled: tab === 'decisions'
  });
  const splits = useAsync<{ items: SplitItem[] }>(() => api.get('/api/splits'), [], {
    enabled: tab === 'splits'
  });
  const schedules = useAsync<{ items: ScheduleItem[] }>(() => api.get('/api/schedules'), [], {
    enabled: tab === 'schedules'
  });

  const nameAction = useAction(async () => {
    const name = draftName.trim();
    if (!name) {
      toast.error('昵称不能为空');
      return;
    }
    if (name.length > 24) {
      toast.error('昵称最多 24 个字');
      return;
    }
    await api.patch<{ user: User }>('/api/me', { name });
    await refresh();
    toast.success('昵称已保存');
    setEditingName(false);
  });

  const avatarAction = useAction(async (avatar: string) => {
    await api.patch('/api/me', { avatar });
    await refresh();
  });

  function pickAvatar(avatar: string) {
    if (avatar === user?.avatar || avatarAction.pending) return;
    void avatarAction.run(avatar);
  }

  const swatchRefs = useRef<Array<HTMLButtonElement | null>>([]);

  /** 配色单选组键盘导航：方向键循环切换并移动焦点，Home / End 跳转首尾 */
  function onSwatchKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = AVATAR_IDS.length - 1;
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next < 0) return;
    e.preventDefault();
    swatchRefs.current[next]?.focus();
    pickAvatar(AVATAR_IDS[next]);
  }

  function startEditName() {
    setDraftName(user?.name || '');
    setEditingName(true);
  }

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  const exportAction = useAction(async () => {
    const res = await api.post<Record<string, unknown>>('/api/me/export');
    const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    downloadJson(res, `dingle-我的数据-${stamp}.json`);
    toast.success('已导出我的数据');
  });

  const confirmValue = confirmText.trim();
  const confirmAllowed = user != null && (confirmValue === user.email || confirmValue === '注销');

  const deleteAction = useAction(async () => {
    await api.del('/api/me');
    await logout();
    toast.success('账号已注销');
    navigate('/');
  });

  if (sessionLoading) {
    return (
      <div className="page ws-page">
        <div className="stack-4">
          <Skeleton lines={2} />
          <Skeleton lines={3} />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="page ws-page">
        <Panel>
          <EmptyState
            icon="user"
            title="登录后查看决策、分配与排班记录"
            desc="个人记录保存在账号下，可在其他设备继续使用。"
            action={
              <Button
                variant="primary"
                icon="login"
                onClick={() => navigate(`/login?next=${encodeURIComponent('/me')}`)}
              >
                前往登录
              </Button>
            }
          />
        </Panel>
      </div>
    );
  }

  const decisionItems = decisions.data?.items || [];
  const splitItems = splits.data?.items || [];
  const scheduleItems = schedules.data?.items || [];

  return (
    <div className="page ws-page">
      <h1 className="sr-only">我的账号</h1>
      {/* 资料卡 */}
      <Card>
        <div className="ws-profile">
          <div className="stack-3" style={{ alignItems: 'center' }}>
            <Avatar name={user.name} avatar={user.avatar} size="xl" />
            <div className="ws-swatches" role="radiogroup" aria-label="选择头像配色">
              {AVATAR_IDS.map((id, i) => (
                <button
                  key={id}
                  ref={(el) => {
                    swatchRefs.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={user.avatar === id}
                  aria-label={`头像配色 ${i + 1}`}
                  tabIndex={user.avatar === id ? 0 : -1}
                  className="ws-swatch"
                  data-active={user.avatar === id ? 'true' : 'false'}
                  style={{ background: AVATAR_COLORS[i] }}
                  onClick={() => pickAvatar(id)}
                  onKeyDown={(e) => onSwatchKeyDown(e, i)}
                />
              ))}
            </div>
          </div>

          <div className="ws-profile__main">
            <div className="row-between wrap">
              <div className="stack-1">
                {editingName ? (
                  <div className="row row-2">
                    <Input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      maxLength={24}
                      aria-label="昵称"
                      style={{ maxWidth: 220 }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void nameAction.run();
                        if (e.key === 'Escape') setEditingName(false);
                      }}
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      icon="check"
                      loading={nameAction.pending}
                      disabled={nameAction.pending}
                      onClick={() => void nameAction.run()}
                    >
                      保存
                    </Button>
                    <Button size="sm" variant="ghost" icon="x" onClick={() => setEditingName(false)}>
                      取消
                    </Button>
                  </div>
                ) : (
                  <div className="row row-2">
                    <h2 className="ws-space-name" style={{ fontSize: 'var(--t-xl)' }}>
                      {user.name}
                    </h2>
                    <IconButton name="edit" label="编辑昵称" onClick={startEditName} />
                  </div>
                )}
                <div className="row row-2 wrap">
                  <span className="t-xs muted row row-2">
                    <Icon name="mail" size={13} />
                    {user.email || '未绑定邮箱'}
                  </span>
                </div>
              </div>
            </div>
            <div className="t-xs muted">注册于 {fmtDateTime(user.createdAt)}</div>
          </div>
        </div>
      </Card>

      {/* 三个 Tab */}
      <section className="ws-section">
        <Card padSm>
          <Tabs<TabKey>
            value={tab}
            onChange={setTab}
            ariaLabel="我的内容"
            items={[
              { value: 'decisions', label: '我的决策', count: decisionItems.length },
              { value: 'splits', label: '我的分配', count: splitItems.length },
              { value: 'schedules', label: '我的排班', count: scheduleItems.length }
            ]}
            panels={{
              decisions: (
                <div className="ws-tabs-panel">
                  <ListBody
                    state={decisions}
                    empty={{
                      icon: 'list' as const,
                      title: '暂无参与过的决策',
                      desc: '可发起决策，或通过他人分享的链接参与投票。',
                      href: '/new',
                      action: '发起决策'
                    }}
                    renderItem={(d) => (
                      <Link key={d.id} href={`/d/${d.id}`} className="ws-row">
                        <div className="ws-row__body">
                          <div className="ws-row__title truncate">{d.title}</div>
                          <div className="ws-row__sub">
                            <Badge tone="outline">{METHOD_META[d.method as Method]?.label || '决策'}</Badge>
                            <span style={{ marginLeft: 8 }}>{fmtRelative(d.createdAt)}</span>
                          </div>
                        </div>
                        {statusBadge(d.status)}
                      </Link>
                    )}
                  />
                </div>
              ),
              splits: (
                <div className="ws-tabs-panel">
                  <ListBody
                    state={splits}
                    empty={{
                      icon: 'scale' as const,
                      title: '暂无分配方案',
                      desc: 'AA、房租与物品分配在此计算。',
                      href: '/split',
                      action: '进入分配'
                    }}
                    renderItem={(s) => {
                      const transferCount = s.result?.transfers?.length ?? s.result?.transferCount ?? 0;
                      const memberCount = s.payload?.members?.length ?? 0;
                      return (
                        <Link key={s.id} href={`/split/${s.id}`} className="ws-row">
                          <div className="ws-row__body">
                            <div className="ws-row__title truncate">{s.title}</div>
                            <div className="ws-row__sub">
                              <Badge tone="outline">{s.kindLabel || s.kind}</Badge>
                              <span style={{ marginLeft: 8 }}>
                                <span className="num">{memberCount}</span> 人 ·{' '}
                                <span className="num">{transferCount}</span> 笔转账
                              </span>
                            </div>
                          </div>
                          <span className="t-xs muted nowrap">{fmtRelative(s.createdAt)}</span>
                        </Link>
                      );
                    }}
                  />
                </div>
              ),
              schedules: (
                <div className="ws-tabs-panel">
                  <ListBody
                    state={schedules}
                    empty={{
                      icon: 'calendar' as const,
                      title: '暂无排班表',
                      desc: '值日、值班与轮班在此安排。',
                      href: '/schedule',
                      action: '进入排班'
                    }}
                    renderItem={(s) => {
                      const slotCount = s.payload?.slots?.length ?? 0;
                      const score = s.result?.fairness?.score;
                      const verdict = s.result?.fairness?.verdict;
                      return (
                        <Link key={s.id} href={`/schedule/${s.id}`} className="ws-row">
                          <div className="ws-row__body">
                            <div className="ws-row__title truncate">{s.title}</div>
                            <div className="ws-row__sub">
                              <span className="num">{slotCount}</span> 个时段
                              {typeof score === 'number' ? ` · 公平度 ${score} 分` : ''}
                              {verdict ? ` · ${verdict}` : ''}
                            </div>
                          </div>
                          <span className="t-xs muted nowrap">{fmtRelative(s.createdAt)}</span>
                        </Link>
                      );
                    }}
                  />
                </div>
              )
            }}
          />
        </Card>
      </section>

      {/* 设置区 */}
      <section className="ws-section">
        <Card padSm>
          <div className="ws-setting">
            <div className="stack-1">
              <div className="ws-row__title">主题</div>
              <div className="t-xs muted">浅色、深色，或跟随系统外观</div>
            </div>
            <Segmented<ThemeMode>
              value={mode}
              onChange={setMode}
              ariaLabel="主题外观"
              options={[
                { value: 'light', label: THEME_LABEL.light },
                { value: 'dark', label: THEME_LABEL.dark },
                { value: 'auto', label: THEME_LABEL.auto }
              ]}
            />
          </div>
          <div className="hairline" />
          <div className="ws-setting">
            <div className="stack-1">
              <div className="ws-row__title">退出登录</div>
              <div className="t-xs muted">退出后需要重新登录才能查看个人记录</div>
            </div>
            <Button variant="danger" icon="logout" onClick={() => void handleLogout()}>
              退出登录
            </Button>
          </div>
        </Card>
      </section>

      {/* 隐私与数据 */}
      <section className="ws-section">
        <Card padSm>
          <div className="ws-setting">
            <div className="stack-1">
              <div className="ws-row__title">隐私与数据</div>
              <div className="t-xs muted">导出全部个人记录，或永久注销账号</div>
            </div>
          </div>
          <div className="hairline" />
          <div className="ws-setting">
            <div className="stack-1">
              <div className="ws-row__title">导出我的数据</div>
              <div className="t-xs muted">将本人发起的决策、投票、分配与排班记录导出为 JSON 文件。</div>
            </div>
            <Button
              variant="secondary"
              icon="download"
              loading={exportAction.pending}
              disabled={exportAction.pending}
              onClick={() => void exportAction.run()}
            >
              导出 JSON
            </Button>
          </div>
          <div className="hairline" />
          <div className="ws-setting">
            <div className="stack-1">
              <div className="ws-row__title">注销账号</div>
              <div className="t-xs muted">永久删除账号及关联记录，删除后不可恢复。</div>
            </div>
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                setConfirmText('');
                setDeleteOpen(true);
              }}
            >
              注销账号
            </Button>
          </div>
        </Card>
      </section>

      <Modal
        open={deleteOpen}
        onClose={() => !deleteAction.pending && setDeleteOpen(false)}
        title="注销账号"
        desc="将永久删除账号、本人发起的决策与投票记录，删除后不可恢复。"
        footer={
          <>
            <Button variant="ghost" disabled={deleteAction.pending} onClick={() => setDeleteOpen(false)}>
              取消
            </Button>
            <Button
              variant="danger"
              loading={deleteAction.pending}
              disabled={!confirmAllowed || deleteAction.pending}
              onClick={() => void deleteAction.run()}
            >
              确认注销
            </Button>
          </>
        }
      >
        <div className="stack-2">
          <label className="ws-label" htmlFor="delete-confirm">
            输入邮箱{user?.email ? ` ${user.email}` : ''}或「注销」以确认
          </label>
          <Input
            id="delete-confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={user?.email || '注销'}
            aria-label="注销确认"
            autoComplete="off"
          />
        </div>
      </Modal>
    </div>
  );
}

/** 列表三态封装：loading / error / empty / items 渲染 */
function ListBody<T>({
  state,
  empty,
  renderItem
}: {
  state: { loading: boolean; error: Error | null; data: { items: T[] } | null; reload: () => void };
  empty: { icon: 'list' | 'scale' | 'calendar'; title: string; desc: string; href: string; action: string };
  renderItem: (item: T) => ReactNode;
}) {
  if (state.loading) return <Skeleton lines={4} />;
  if (state.error) {
    return <ErrorPanel desc={errorText(state.error)} onRetry={() => state.reload()} />;
  }
  const items = state.data?.items || [];
  if (items.length === 0) {
    return (
      <EmptyState
        icon={empty.icon}
        title={empty.title}
        desc={empty.desc}
        action={
          <Link href={empty.href}>
            <Button size="sm" variant="primary" icon="plus">
              {empty.action}
            </Button>
          </Link>
        }
      />
    );
  }
  return <div className="ws-list">{items.map(renderItem)}</div>;
}
