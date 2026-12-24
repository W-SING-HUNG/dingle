/**
 * 结束决策确认弹窗：失败时保持弹窗打开，可再次确认。
 */
import { Button, Modal } from '../../ui';

export function CloseModal({
  open,
  pending,
  onCancel,
  onConfirm
}: {
  open: boolean;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={pending ? () => {} : onCancel}
      title="结束并公布结果？"
      desc="结束后投票通道关闭，当前选票计入最终结果。"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            取消
          </Button>
          <Button variant="primary" loading={pending} onClick={onConfirm}>
            确认结束
          </Button>
        </>
      }
    />
  );
}
