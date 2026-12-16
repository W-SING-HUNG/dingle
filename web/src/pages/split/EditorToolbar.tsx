/**
 * 分账编辑工具栏：方案标题、填入示例、分配方式切换。
 */
import { Button, Field, Input, Segmented } from '../../ui';
import type { Kind } from './types';

interface ToolbarProps {
  title: string;
  onTitleChange: (v: string) => void;
  kind: Kind;
  onKindChange: (v: Kind) => void;
  onFillSample: () => void;
}

export function EditorToolbar({ title, onTitleChange, kind, onKindChange, onFillSample }: ToolbarProps) {
  return (
    <div className="tl-panel tl-toolbar">
      <div className="tl-row">
        <Field label="方案标题" className="grow">
          <Input
            aria-label="方案标题"
            placeholder="比如：三亚 4 人 AA"
            value={title}
            maxLength={60}
            onChange={(e) => onTitleChange(e.target.value)}
          />
        </Field>
        <Button variant="quiet" size="sm" icon="sparkles" onClick={onFillSample}>
          填入示例
        </Button>
      </div>
      <div className="tl-divider" />
      <Segmented
        value={kind}
        onChange={onKindChange}
        ariaLabel="分配方式"
        options={[
          { value: 'bill', label: 'AA 分账' },
          { value: 'share', label: '权重分摊' },
          { value: 'assign', label: '物品分配' },
          { value: 'rent', label: '房租分摊' }
        ]}
      />
    </div>
  );
}
