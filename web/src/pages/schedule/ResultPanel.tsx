/**
 * 排班结果面板：忙态徽标、错误播报、骨架 / 结果 / 空态收口。
 */
import { EmptyState, Icon } from '../../ui';
import { ScheduleResultView } from './ScheduleResultView';
import type { SchedDraft, SchedResult } from './types';

interface ResultPanelProps {
  previewing: boolean;
  err: string | null;
  result: SchedResult | null;
  draft: SchedDraft;
  showExportHint: boolean;
  title?: string;
}

export function ResultPanel({ previewing, err, result, draft, showExportHint, title }: ResultPanelProps) {
  const chip = previewing
    ? { text: '正在求解…', busy: true }
    : err
      ? { text: '求解失败', busy: false }
      : result
        ? { text: '实时', busy: false }
        : { text: '等待输入', busy: false };

  return (
    <div className="tl-panel tl-result">
      <div className="tl-panel__head">
        <span className="tl-panel__title">求解结果</span>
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
      <div className="tl-result-body">
        {previewing ? (
          <div className="stack-3" aria-busy="true">
            <div className="dg-skel dg-skel--title" />
            <div className="dg-skel dg-skel--line" />
            <div className="dg-skel dg-skel--line" />
          </div>
        ) : result ? (
          <ScheduleResultView draft={draft} result={result} title={title} />
        ) : (
          <EmptyState
            icon="calendar"
            title="暂无排班"
            desc={
              err
                ? '上次结果已失效，请调整左侧内容后重新求解。'
                : '调整成员、时间段与可用性后，系统自动求解。'
            }
          />
        )}
      </div>
      {showExportHint && (
        <>
          <div className="tl-divider" />
          <p className="tl-panel__hint">保存排班后可下载 .ics 日历文件。</p>
        </>
      )}
    </div>
  );
}
