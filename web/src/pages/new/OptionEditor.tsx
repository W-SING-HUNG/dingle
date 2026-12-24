/**
 * 选项编辑区（向导第 2 步）：选项名称 / 备注，增删与排序。
 */
import { Badge, Field, IconButton, Input } from '../../ui';
import type { Draft, EditorOption } from './draft';
import { MAX_OPTIONS, MIN_OPTIONS } from './draft';
import type { DraftErrors } from './validation';

type Props = {
  draft: Draft;
  errors: DraftErrors;
  onUpdateOption: (id: string, patch: Partial<EditorOption>) => void;
  onMoveOption: (id: string, dir: -1 | 1) => void;
  onAddOption: () => void;
  onRemoveOption: (id: string) => void;
};

export function OptionEditor({
  draft,
  errors,
  onUpdateOption,
  onMoveOption,
  onAddOption,
  onRemoveOption
}: Props) {
  const isYesNo = draft.method === 'yes_no';
  const min = MIN_OPTIONS(draft.method);
  const count = draft.options.filter((o) => o.label.trim()).length;

  return (
    <section className="stack-3">
      <div className="nv-section-head">
        <div>
          <h2 className="t-lg">候选选项</h2>
          <p className="t-sm muted">
            {isYesNo ? '表决的三个选项由系统固定。' : `${min}–${MAX_OPTIONS} 个选项；排序投票至少 3 个。`}
          </p>
        </div>
        {!isYesNo && <Badge tone="outline">已添加 {count} 项</Badge>}
      </div>

      <Field label="选项" required error={errors.options}>
        <div className="stack-2">
          {draft.options.map((opt, i) => (
            <div key={opt.id} className="nv-opt-row">
              <span className="nv-opt-idx num">{String(i + 1).padStart(2, '0')}</span>
              <div className="nv-opt-fields">
                <Input
                  aria-label="选项名称"
                  value={opt.label}
                  disabled={isYesNo}
                  maxLength={60}
                  placeholder={`选项 ${i + 1}`}
                  onChange={(e) => onUpdateOption(opt.id, { label: e.target.value })}
                />
                <Input
                  aria-label="选项备注（可选）"
                  className="nv-opt-note"
                  value={opt.note}
                  disabled={isYesNo}
                  maxLength={120}
                  placeholder="备注，比如人均价格、位置（可选）"
                  onChange={(e) => onUpdateOption(opt.id, { note: e.target.value })}
                />
              </div>
              {!isYesNo && (
                <span className="nv-opt-actions">
                  <IconButton
                    name="chevron-up"
                    label={`上移第 ${i + 1} 个选项`}
                    disabled={i === 0}
                    onClick={() => onMoveOption(opt.id, -1)}
                  />
                  <IconButton
                    name="chevron-down"
                    label={`下移第 ${i + 1} 个选项`}
                    disabled={i === draft.options.length - 1}
                    onClick={() => onMoveOption(opt.id, 1)}
                  />
                  {draft.options.length > min && (
                    <IconButton
                      name="trash"
                      label={`删除第 ${i + 1} 个选项`}
                      onClick={() => onRemoveOption(opt.id)}
                    />
                  )}
                </span>
              )}
            </div>
          ))}
        </div>
      </Field>

      {!isYesNo && (
        <button
          type="button"
          className="nv-add-opt"
          onClick={onAddOption}
          disabled={draft.options.length >= MAX_OPTIONS}
        >
          <span className="nv-add-opt__icon">＋</span>
          添加选项
        </button>
      )}
    </section>
  );
}
