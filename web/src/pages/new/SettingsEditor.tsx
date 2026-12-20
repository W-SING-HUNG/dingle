/**
 * 设置编辑区（向导第 2 步）：标题、说明、可见性、截止时间、参与规则与归属空间。
 */
import { Field, Input, Select, Switch, Chip, Textarea } from '../../ui';
import { ANONYMITY_META, THRESHOLD_META } from '../decision/meta';
import type { Anonymity, Threshold } from '../decision/types';
import type { Draft } from './draft';
import type { DraftErrors } from './validation';

type Props = {
  draft: Draft;
  errors: DraftErrors;
  spaces: { id: string; name: string }[];
  spacesLoading: boolean;
  patch: (p: Partial<Draft>) => void;
};

const DEADLINE_OPTIONS: Array<{ mode: Draft['deadlineMode']; label: string }> = [
  { mode: 'none', label: '不设' },
  { mode: '1h', label: '1 小时' },
  { mode: '3h', label: '3 小时' },
  { mode: '24h', label: '24 小时' },
  { mode: '72h', label: '72 小时' },
  { mode: 'custom', label: '自定义' }
];

export function SettingsEditor({ draft, errors, spaces, spacesLoading, patch }: Props) {
  const isYesNo = draft.method === 'yes_no';
  const isBudget = draft.method === 'budget';

  return (
    <>
      <section className="stack-4">
        <Field label="标题" required error={errors.title} hint="2–80 字，一句话说明决策事项">
          <Input
            aria-label="决策标题"
            value={draft.title}
            maxLength={80}
            placeholder="比如：周五晚上吃什么"
            onChange={(e) => patch({ title: e.target.value })}
          />
        </Field>
        <Field label="补充说明" hint="可选，最多 400 字">
          <Textarea
            aria-label="补充说明"
            rows={3}
            value={draft.description}
            maxLength={400}
            placeholder="背景、约束、截止后怎么执行（可选）"
            onChange={(e) => patch({ description: e.target.value })}
          />
        </Field>
      </section>

      <section className="stack-4">
        <Field label="谁能看到名单">
          <div className="row wrap" style={{ gap: 8 }}>
            {(Object.keys(ANONYMITY_META) as Anonymity[]).map((k) => (
              <Chip key={k} active={draft.anonymity === k} onClick={() => patch({ anonymity: k })}>
                {ANONYMITY_META[k].label}
              </Chip>
            ))}
          </div>
          <span className="dg-hint">{ANONYMITY_META[draft.anonymity].hint}</span>
        </Field>

        <Field label="截止时间" error={errors.deadline}>
          <div className="row wrap" style={{ gap: 8 }}>
            {DEADLINE_OPTIONS.map((o) => (
              <Chip
                key={o.mode}
                active={draft.deadlineMode === o.mode}
                onClick={() => patch({ deadlineMode: o.mode })}
              >
                {o.label}
              </Chip>
            ))}
          </div>
          {draft.deadlineMode === 'custom' && (
            <Input
              type="datetime-local"
              aria-label="自定义截止时间"
              value={draft.deadlineCustom}
              onChange={(e) => patch({ deadlineCustom: e.target.value })}
            />
          )}
        </Field>

        <div className="dg-setting-grid">
          <div className="dg-setting-row">
            <div>
              <strong>允许改票</strong>
              <span className="dg-hint">提交后仍可修改本人选票</span>
            </div>
            <Switch
              checked={draft.allowChange}
              onChange={(v) => patch({ allowChange: v })}
              label="允许改票"
            />
          </div>
          <div className="dg-setting-row">
            <div>
              <strong>实时公开结果</strong>
              <span className="dg-hint">结束前展示当前票数；关闭后仅在结束时公布结果</span>
            </div>
            <Switch
              checked={draft.liveResult}
              onChange={(v) => patch({ liveResult: v })}
              label="实时公开结果"
            />
          </div>
          <div className="dg-setting-row">
            <div>
              <strong>游客可参与</strong>
              <span className="dg-hint">无需注册，填写昵称即可投票</span>
            </div>
            <Switch
              checked={draft.guestAllowed}
              onChange={(v) => patch({ guestAllowed: v })}
              label="游客可参与"
            />
          </div>
        </div>

        {isYesNo && (
          <div className="dg-setting-grid">
            <Field
              label="法定人数（参与率门槛）"
              error={errors.quorum}
              hint="参与率达到该百分比，结果才有效；0 表示不设"
            >
              <Input
                type="number"
                min={0}
                max={100}
                aria-label="法定人数百分比"
                value={draft.quorumPct}
                onChange={(e) => patch({ quorumPct: Number(e.target.value) })}
              />
            </Field>
            <Field label="通过门槛">
              <Select
                aria-label="通过门槛"
                value={draft.threshold}
                onChange={(e) => patch({ threshold: e.target.value as Threshold })}
              >
                {Object.entries(THRESHOLD_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}

        {isBudget && (
          <Field
            label="预算点数"
            error={errors.maxPoints}
            hint="每位参与者把可分配点数（1–10000）自由分给各选项，按获得点数累加排序。"
          >
            <Input
              type="number"
              min={1}
              max={10000}
              aria-label="预算点数"
              value={draft.maxPoints}
              onChange={(e) => patch({ maxPoints: Number(e.target.value) })}
            />
          </Field>
        )}

        {spaces.length > 0 && (
          <Field
            label="归属空间（可选）"
            hint="选择空间后，仅空间成员可通过链接查看并参与；不选空间时，持链接者可参与。"
          >
            <Select
              aria-label="归属空间"
              value={draft.spaceId}
              onChange={(e) => patch({ spaceId: e.target.value })}
            >
              <option value="">不归属空间</option>
              {spaces.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {spacesLoading && <span className="t-xs muted">正在读取空间…</span>}
      </section>
    </>
  );
}
