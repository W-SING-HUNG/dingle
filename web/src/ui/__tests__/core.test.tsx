import { useState, useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field, Input, Modal } from '../core';

describe('Field 可访问属性', () => {
  it('label 的 htmlFor 关联到输入框 id', () => {
    render(
      <Field label="昵称">
        <Input id="nickname" />
      </Field>
    );
    const label = screen.getByText('昵称');
    const input = screen.getByLabelText('昵称');
    expect(label.tagName).toBe('LABEL');
    expect(label.getAttribute('for')).toBe(input.id);
  });

  it('required 时输入框带 aria-required 与 required 属性，标签显示星号', () => {
    render(
      <Field label="邮箱" required>
        <Input id="email" />
      </Field>
    );
    const input = screen.getByLabelText(/邮箱/);
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(input).toHaveAttribute('required');
    expect(screen.getByText('*')).toBeInTheDocument();
  });

  it('hint 文案渲染并进入 aria-describedby', () => {
    render(
      <Field label="昵称" hint="2–20 个字">
        <Input id="nick" />
      </Field>
    );
    const input = screen.getByLabelText('昵称');
    const hint = screen.getByText('2–20 个字');
    expect(input.getAttribute('aria-describedby')).toContain(hint.id);
  });

  it('error 以 role=alert 展示，输入框 aria-invalid 且错误进入 aria-describedby', () => {
    render(
      <Field label="邮箱" error="邮箱格式不正确">
        <Input id="mail" />
      </Field>
    );
    const input = screen.getByLabelText('邮箱');
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('邮箱格式不正确');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toContain(alert.id);
  });
});

function ModalHarness() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <div data-testid="outside">背景内容</div>
      <button ref={triggerRef} onClick={() => setOpen(true)}>
        打开弹窗
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="空间资料" desc="填写名称与用途">
        <button type="button">内按钮一</button>
        <button type="button">内按钮二</button>
      </Modal>
    </>
  );
}

describe('Modal 门户与隔离', () => {
  it('关闭时不渲染弹层', () => {
    render(<Modal open={false} onClose={() => {}} title="x" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('打开后门户到 body，具备 dialog 角色、aria-modal 与标题关联', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole('button', { name: '打开弹窗' }));
    const dialog = await screen.findByRole('dialog');
    expect(document.body.contains(dialog)).toBe(true);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const title = screen.getByText('空间资料');
    expect(dialog.getAttribute('aria-labelledby')).toBe(title.id);
  });

  it('背景节点被 inert / aria-hidden 隔离，body 锁定滚动', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole('button', { name: '打开弹窗' }));
    await screen.findByRole('dialog');
    const outside = screen.getByTestId('outside');
    expect(outside.closest('[inert]')).not.toBeNull();
    expect(outside.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('Esc 关闭弹窗并把焦点归还触发按钮', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    const trigger = screen.getByRole('button', { name: '打开弹窗' });
    await user.click(trigger);
    await screen.findByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape', bubbles: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');
  });

  it('Tab 在首尾焦点项之间循环，不跳出弹层', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole('button', { name: '打开弹窗' }));
    const dialog = await screen.findByRole('dialog');
    const close = screen.getByRole('button', { name: '关闭' });
    const last = screen.getByRole('button', { name: '内按钮二' });
    last.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', bubbles: true });
    expect(document.activeElement).toBe(close);
    close.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true, bubbles: true });
    expect(document.activeElement).toBe(last);
  });
});
