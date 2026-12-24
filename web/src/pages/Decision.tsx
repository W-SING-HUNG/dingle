/**
 * /d/:id — 决策详情：投票 + 实时结果。
 * 页面壳只做编排：数据来自 useDecision，选票状态来自 useBallotController，
 * 动作来自 useDecisionActions，展示与弹窗分别落在 decision/ 下的模块。
 */
import { useState } from 'react';
import { ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { navigate, Link } from '../lib/router';
import { toast } from '../lib/toast';
import { useCountdown } from '../lib/hooks';
import { copyText } from '../lib/download';
import { fmtDateTime } from '../lib/format';
import { Button, CopyButton, EmptyState, Panel } from '../ui';
import { useDecision } from './decision/useDecision';
import { useBallotController } from './decision/useBallot';
import { useDecisionActions } from './decision/useDecisionActions';
import { DecisionHeader } from './decision/DecisionHeader';
import { VotePanelCard } from './decision/VotePanelCard';
import { ParticipationCard } from './decision/ParticipationCard';
import { ResultPreview } from './decision/ResultPreview';
import { JoinModal } from './decision/JoinModal';
import { CloseModal } from './decision/CloseModal';
import './decision.css';

type Props = { id?: string };

const GUEST_NAME_KEY = 'dingle:guest-name';

export default function Decision({ id }: Props) {
  const { user, guest } = useSession();
  const { decision, result, setDecision, setResult, loading, error, liveStatus, reconnect, reload } =
    useDecision(id);
  const ballot = useBallotController(decision);
  const [joinOpen, setJoinOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [closeOpen, setCloseOpen] = useState(false);
  const { join, submit, doClose, thresholdHint } = useDecisionActions(
    decision,
    setDecision,
    setResult,
    ballot,
    () => setCloseOpen(false)
  );

  const deadline = useCountdown(decision?.deadline || null);

  if (loading) {
    return (
      <div className="page" style={{ paddingBlock: '40px' }}>
        <div className="dg-skel" style={{ height: 320, borderRadius: 'var(--r-lg)' }} />
      </div>
    );
  }

  const loadError = error instanceof ApiError ? { status: error.status, message: error.message } : null;

  if (loadError || !decision) {
    if (loadError?.status === 404) {
      return (
        <div className="page" style={{ paddingBlock: '80px' }}>
          <EmptyState
            icon="inbox"
            title="决策不存在"
            desc="链接无效，或该决策已被删除。请核对链接，或返回首页。"
          />
        </div>
      );
    }
    if (loadError?.status === 403) {
      return (
        <div className="page" style={{ paddingBlock: '80px' }}>
          <EmptyState
            icon="lock"
            title="仅空间成员可见"
            desc="该决策仅对空间成员开放，需登录并加入对应空间。"
          />
        </div>
      );
    }
    return (
      <div className="page" style={{ paddingBlock: '80px' }}>
        <EmptyState
          icon="alert"
          title="加载失败"
          desc={loadError?.message || '网络连接异常，请检查网络后重试。'}
          action={
            <Button variant="secondary" onClick={reload}>
              重新加载
            </Button>
          }
        />
      </div>
    );
  }

  const settings = decision.settings;
  const isOpen = decision.status === 'open';
  const canVote = isOpen && !deadline.expired;
  const showLogin = !user && !settings.guestAllowed;
  const absUrl = `${window.location.origin}${decision.shareUrl}`;

  const openJoin = () => {
    if (!user && !settings.guestAllowed) {
      toast.error('该决策仅允许已登录用户参与');
      return;
    }
    if (!user) {
      setGuestName(localStorage.getItem(GUEST_NAME_KEY) || guest?.name || '');
      setJoinOpen(true);
    } else {
      join.run();
    }
  };

  const confirmJoin = () => {
    const name = guestName.trim().slice(0, 16);
    if (!name) {
      toast.error('请填写昵称后再参与');
      return;
    }
    localStorage.setItem(GUEST_NAME_KEY, name);
    join.run(name);
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: decision.title, url: absUrl });
        return;
      } catch {
        /* 用户取消分享，或降级到剪贴板 */
      }
    }
    const ok = await copyText(absUrl);
    if (ok) toast.success('链接已复制');
    else toast.error('复制链接失败，请手动复制浏览器地址');
  };

  const copyInvite = async () => {
    const lines = [`【投票】${decision.title.trim() || '未定标题'}`];
    if (decision.description.trim()) lines.push(decision.description.trim());
    lines.push(`截止时间：${decision.deadline ? fmtDateTime(decision.deadline) : '不限'}`);
    lines.push(`${settings.guestAllowed ? '点链接参与（无需注册）' : '登录后参与'}：${absUrl}`);
    const ok = await copyText(lines.join('\n'));
    if (ok) toast.success('邀请文案已复制，可直接粘贴到群聊');
    else toast.error('复制失败，请手动复制链接');
  };

  return (
    <div className="page" style={{ paddingBlock: '28px 80px' }}>
      <div className="dc-shell">
        <DecisionHeader decision={decision} liveStatus={liveStatus} onReconnect={reconnect} />

        {decision.status === 'canceled' && (
          <Panel outline>
            <strong>该决策已被取消。</strong>
            <span className="t-sm muted"> 结果不再公布。</span>
          </Panel>
        )}

        <div className="dc-detail-grid">
          <div className="stack-4 dc-main-col">
            <VotePanelCard
              decision={decision}
              ballot={{ draft: ballot.draft, editing: ballot.editing, voteError: ballot.voteError }}
              pending={{ submit: submit.pending, join: join.pending }}
              flags={{ canVote, showLogin }}
              actions={{
                onPatch: ballot.patch,
                onStartEditing: ballot.startEditing,
                onVote: () => submit.run(),
                onJoin: openJoin,
                onLogin: () => navigate(`/login?next=${encodeURIComponent(`/d/${id}`)}`)
              }}
              thresholdHint={thresholdHint}
            />
            <ParticipationCard decision={decision} />
          </div>
          <ResultPreview decision={decision} result={result} />
        </div>

        <div className="dc-action-bar">
          <div className="row row-2 wrap" style={{ gap: 10 }}>
            <CopyButton text={absUrl} label="复制链接" doneLabel="已复制" variant="quiet" />
            <Button variant="quiet" icon="mail" onClick={copyInvite}>
              复制邀请文案
            </Button>
            <Button variant="quiet" icon="share" onClick={share}>
              分享
            </Button>
          </div>
          <div className="row row-2 wrap" style={{ gap: 10 }}>
            {decision.canManage && isOpen && (
              <Button variant="secondary" icon="flag" onClick={() => setCloseOpen(true)}>
                结束并公布结果
              </Button>
            )}
            <Link href={`/d/${id}/result`}>
              <Button variant="secondary">查看完整结果</Button>
            </Link>
          </div>
        </div>
      </div>

      <JoinModal
        open={joinOpen}
        pending={join.pending}
        name={guestName}
        onNameChange={setGuestName}
        onCancel={() => setJoinOpen(false)}
        onConfirm={confirmJoin}
      />
      <CloseModal
        open={closeOpen}
        pending={doClose.pending}
        onCancel={() => setCloseOpen(false)}
        onConfirm={() => doClose.run()}
      />
    </div>
  );
}
