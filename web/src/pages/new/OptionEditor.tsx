/**
 * 选项编辑区（向导第 1 步）：选项名称 / 备注，增删选项。
 */
import { Button, Field, IconButton, Input } from '../../ui';
import type { Draft, EditorOption } from './draft';
import { MAX_OPTIONS, MIN_OPTIONS } from './draft';
import type { DraftErrors } from './validation';

type Props = {
  draft: Draft;
  errors: DraftErrors;
  onUpdateOption: (id: string, patch: Partial<EditorOption>) => void;
  onAddOption: () => void;
  onRemoveOption: (id: string) => void;
};

export function OptionEditor({ draft, errors, onUpdateOption, onAddOption, onRemoveOption }: Props) {
  const isYesNo = draft.method === 'yes_no';
  const min = MIN_OPTIONS(draft.method);

  return (
    <Field
      label="选项"
      required
      error={errors.options}
      hint={isYesNo ? '表决的三个选项由系统固定' : `${min}–${MAX_OPTIONS} 个选项；排序投票至少 3 个`}
    >
      <div className="stack-2">
        {draft.options.map((opt, i) => (
          <div key={opt.id} className="dg-opt-row">
            <span className="dg-opt-row__idx num">{i + 1}</span>
            <div className="grow stack-1">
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
                value={opt.note}
                disabled={isYesNo}
                maxLength={120}
                placeholder="备注，比如人均价格、位置（可选）"
                onChange={(e) => onUpdateOption(opt.id, { note: e.target.value })}
              />
            </div>
            {!isYesNo && draft.options.length > min && (
              <IconButton name="trash" label="删除选项" onClick={() => onRemoveOption(opt.id)} />
            )}
          </div>
        ))}
      </div>
      {!isYesNo && (
        <div className="row row-2 wrap">
          <Button
            variant="secondary"
            size="sm"
            icon="plus"
            onClick={onAddOption}
            disabled={draft.options.length >= MAX_OPTIONS}
          >
            添加选项
          </Button>
        </div>
      )}
    </Field>
  );
}
