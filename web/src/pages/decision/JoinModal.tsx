/**
 * 游客加入弹窗：填写昵称后加入决策。提交中禁用控件，失败时保留弹窗以便重试。
 */
import { Button, Field, Input, Modal } from '../../ui';

export function JoinModal({
  open,
  pending,
  name,
  onNameChange,
  onCancel,
  onConfirm
}: {
  open: boolean;
  pending: boolean;
  name: string;
  onNameChange: (v: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={pending ? () => {} : onCancel}
      title="填写昵称"
      desc="该称呼将显示在参与者名单中。"
    >
      <Field label="昵称" required>
        <Input
          aria-label="昵称"
          value={name}
          maxLength={16}
          placeholder="比如：阿航"
          onChange={(e) => onNameChange(e.target.value)}
        />
      </Field>
      <div className="row row-2" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
        <Button variant="ghost" onClick={onCancel} disabled={pending}>
          取消
        </Button>
        <Button variant="primary" loading={pending} onClick={onConfirm}>
          加入并参与投票
        </Button>
      </div>
    </Modal>
  );
}
