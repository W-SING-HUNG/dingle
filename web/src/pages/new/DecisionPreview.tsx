/**
 * 新建决策向导右侧「参与者视角实时预览」：按当前草稿渲染参与者看到的选票形态，
 * 下方附真实生效规则摘要。纯展示，装饰元素不进入 Tab 序列。
 */
import { Badge, Panel } from '../../ui';
import { METHOD_META, ANONYMITY_META } from '../decision/meta';
import type { Draft, EditorOption } from './draft';
import { deadlineISO } from './draft';
import { fmtDateTime } from '../../lib/format';

const METHOD_PREVIEW: Record<Draft['method'], 'single' | 'approval' | 'rank' | 'score' | 'budget' | 'yesno'> =
  {
    single_choice: 'single',
    approval: 'approval',
    ranking: 'rank',
    score: 'score',
    budget: 'budget',
    yes_no: 'yesno'
  };

function previewOptions(draft: Draft): EditorOption[] {
  if (draft.method === 'yes_no') {
    return [
      { id: 'yes', label: '赞成', note: '' },
      { id: 'no', label: '反对', note: '' },
      { id: 'abstain', label: '弃权', note: '' }
    ];
  }
  return draft.options.filter((o) => o.label.trim());
}

export function DecisionPreview({ draft }: { draft: Draft }) {
  const methodMeta = METHOD_META[draft.method];
  const preview = METHOD_PREVIEW[draft.method];
  const options = previewOptions(draft);
  const deadline = deadlineISO(draft.deadlineMode, draft.deadlineCustom);
  const anonymity = ANONYMITY_META[draft.anonymity];
  const quorum = draft.quorumPct > 0 ? `${draft.quorumPct}%` : '不设';

  const rules: Array<[string, string]> = [
    ['投票方式', methodMeta.label],
    ['名单可见', anonymity.label],
    ['允许改票', draft.allowChange ? '允许' : '不允许'],
    ['法定人数', quorum],
    ['截止时间', deadline ? fmtDateTime(deadline) : '不限时']
  ];

  return (
    <aside className="nv-preview">
      <div className="nv-preview__head">
        <span className="nv-preview__label">实时预览</span>
        <span className="nv-preview__hint">参与者看到的页面</span>
      </div>

      <div className="nv-preview__card">
        <div className="row-between wrap" style={{ gap: 8 }}>
          <Badge tone="outline">{methodMeta.label}</Badge>
          {deadline ? (
            <span className="t-xs muted">截止 {fmtDateTime(deadline)}</span>
          ) : (
            <span className="t-xs muted">不限时</span>
          )}
        </div>
        <h3 className="nv-preview__title">{draft.title.trim() || '未命名决策'}</h3>
        {draft.description.trim() && <p className="nv-preview__desc">{draft.description.trim()}</p>}

        <div className="nv-preview__options" aria-hidden="true">
          {options.length === 0 && <span className="t-xs muted">填写选项后在此预览选票</span>}
          {options.map((opt, i) => (
            <div key={opt.id} className="nv-preview__opt">
              {preview === 'single' && <span className="nv-preview__dot" />}
              {preview === 'approval' && <span className="nv-preview__box" />}
              {preview === 'rank' && <span className="nv-preview__idx num">{i + 1}</span>}
              <span className="nv-preview__opt-name">{opt.label}</span>
              {preview === 'score' && <span className="nv-preview__opt-val num">未打分</span>}
              {preview === 'budget' && <span className="nv-preview__opt-val num">0 点</span>}
              {preview === 'yesno' && <span className="nv-preview__dot" />}
            </div>
          ))}
        </div>
      </div>

      <Panel className="nv-preview__rules" outline>
        <div className="eyebrow">规则摘要</div>
        <dl className="nv-kv">
          {rules.map(([k, v]) => (
            <div key={k} className="nv-kv__row">
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </aside>
  );
}
