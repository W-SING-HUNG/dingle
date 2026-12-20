import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Tabs } from '../layout';

const items = [
  { value: 'a', label: '待办' },
  { value: 'b', label: '已完成' },
  { value: 'c', label: '已取消' }
];

function renderTabs(value: string, onChange = vi.fn()) {
  return render(
    <Tabs
      value={value}
      items={items}
      onChange={onChange}
      ariaLabel="决策分组"
      panels={{ a: '面板 A', b: '面板 B', c: '面板 C' }}
    />
  );
}

describe('Tabs 可访问关联', () => {
  it('渲染 tablist 与三个 tab，激活项 aria-selected 为 true', () => {
    renderTabs('a');
    const list = screen.getByRole('tablist');
    expect(list).toHaveAttribute('aria-label', '决策分组');
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false');
  });

  it('tab 的 aria-controls 指向对应 panel，panel 的 aria-labelledby 指回激活 tab', () => {
    renderTabs('a');
    const tabs = screen.getAllByRole('tab');
    const panel = screen.getByRole('tabpanel');
    expect(tabs[0].getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0].id);
    expect(panel).toHaveTextContent('面板 A');
  });

  it('点击非激活 tab 触发 onChange', () => {
    const onChange = vi.fn();
    renderTabs('a', onChange);
    fireEvent.click(screen.getByRole('tab', { name: '已完成' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('Tabs 键盘导航', () => {
  it('ArrowRight 循环到下一项并移动焦点，Home / End 跳首尾', () => {
    const onChange = vi.fn();
    renderTabs('a', onChange);
    const tabs = screen.getAllByRole('tab');
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('b');
    expect(document.activeElement).toBe(tabs[1]);

    fireEvent.keyDown(tabs[1], { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith('c');
    expect(document.activeElement).toBe(tabs[2]);

    fireEvent.keyDown(tabs[2], { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith('a');
    expect(document.activeElement).toBe(tabs[0]);
  });

  it('ArrowLeft 在首项回绕到末项', () => {
    const onChange = vi.fn();
    renderTabs('a', onChange);
    const tabs = screen.getAllByRole('tab');
    fireEvent.keyDown(tabs[0], { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('c');
    expect(document.activeElement).toBe(tabs[2]);
  });
});
