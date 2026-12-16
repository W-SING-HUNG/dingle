/**
 * 排班编辑工具栏：标题与填入示例。
 */
import { Button, Field, Input } from '../../ui';

interface ToolbarProps {
  title: string;
  onTitleChange: (v: string) => void;
  onFillSample: () => void;
}

export function EditorToolbar({ title, onTitleChange, onFillSample }: ToolbarProps) {
  return (
    <div className="tl-panel tl-toolbar">
      <div className="tl-row">
        <Field label="排班标题" className="grow">
          <Input
            aria-label="排班标题"
            placeholder="比如：12 月宿舍值日"
            value={title}
            maxLength={60}
            onChange={(e) => onTitleChange(e.target.value)}
          />
        </Field>
        <Button variant="quiet" size="sm" icon="sparkles" onClick={onFillSample}>
          填入示例
        </Button>
      </div>
    </div>
  );
}
