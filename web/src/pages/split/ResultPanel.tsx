/**
 * 分账结果面板：忙态徽标、错误播报、骨架 / 结果 / 空态收口。
 */
import { EmptyState, Icon } from '../../ui';
import { SplitResultView } from './results';
import type { Kind, SplitResult } from './types';

interface ResultPanelProps {
  previewing: boolean;
  err: string | null;
  result: SplitResult | null;
  kind: Kind;
}

export function ResultPanel({ previewing, err, result, kind }: ResultPanelProps) {
  const chip = previewing
    ? { text: '正在计算…', busy: true }
    : err
      ? { text: '计算失败', busy: false }
      : result
        ? { text: '实时', busy: false }
        : { text: '等待输入', busy: false };

  return (
    <div className="tl-panel tl-result">
      <div className="tl-panel__head">
        <span className="tl-panel__title">计算结果</span>
        <span className={`tl-result__state ${chip.busy ? 'is-busy' : ''}`} aria-busy={chip.busy || undefined}>
          {chip.text}
        </span>
      </div>
      {err && (
        <div className="tl-err" role="alert">
          <Icon name="alert" size={13} />
          {err}
        </div>
      )}
      <div style={{ marginTop: 'var(--s-4)' }}>
        {previewing ? (
          <div className="stack-3" aria-busy="true">
            <div className="dg-skel dg-skel--title" />
            <div className="dg-skel dg-skel--line" />
            <div className="dg-skel dg-skel--line" />
          </div>
        ) : result ? (
          <SplitResultView kind={kind} result={result} />
        ) : (
          <EmptyState
            icon="scale"
            title="暂无分配结果"
            desc={err ? '上次结果已失效，请调整左侧内容后重新计算。' : '调整左侧内容后，分配方案实时计算。'}
          />
        )}
      </div>
    </div>
  );
}
