import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BudgetPanel, SingleChoicePanel, YesNoPanel } from '../vote-panels';
import type { DecisionOption } from '../types';

const options: DecisionOption[] = [
  { id: 'o1', label: '甲选项' },
  { id: 'o2', label: '乙选项' }
];

describe('SingleChoicePanel 单选组', () => {
  it('渲染 radiogroup 与 radio，未选中时首项进入 Tab 序列', () => {
    render(<SingleChoicePanel options={options} selected={null} onSelect={vi.fn()} />);
    expect(screen.getByRole('radiogroup', { name: '选择一个选项' })).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);
    expect(radios[0]).toHaveAttribute('tabindex', '0');
    expect(radios[1]).toHaveAttribute('tabindex', '-1');
    expect(radios[0]).toHaveAttribute('aria-checked', 'false');
  });

  it('点击选项触发 onSelect 并更新 aria-checked', () => {
    const onSelect = vi.fn();
    render(<SingleChoicePanel options={options} selected="o1" onSelect={onSelect} />);
    const radios = screen.getAllByRole('radio');
    expect(radios[0]).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(radios[1]);
    expect(onSelect).toHaveBeenCalledWith('o2');
  });

  it('方向键向下循环移动选中项并同步焦点', () => {
    const onSelect = vi.fn();
    render(<SingleChoicePanel options={options} selected="o1" onSelect={onSelect} />);
    const radios = screen.getAllByRole('radio');
    fireEvent.keyDown(radios[0], { key: 'ArrowDown' });
    expect(onSelect).toHaveBeenCalledWith('o2');
    expect(document.activeElement).toBe(radios[1]);
  });
});

describe('YesNoPanel 表决组', () => {
  it('渲染赞成 / 反对 / 弃权三个 radio', () => {
    render(<YesNoPanel value={null} onSelect={vi.fn()} />);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(screen.getByText('赞成')).toBeInTheDocument();
    expect(screen.getByText('反对')).toBeInTheDocument();
    expect(screen.getByText('弃权')).toBeInTheDocument();
  });

  it('点击赞成触发 onSelect("yes")', () => {
    const onSelect = vi.fn();
    render(<YesNoPanel value={null} onSelect={onSelect} />);
    fireEvent.click(screen.getByText('赞成'));
    expect(onSelect).toHaveBeenCalledWith('yes');
  });

  it('已选项 aria-checked 为 true', () => {
    render(<YesNoPanel value="no" onSelect={vi.fn()} />);
    const radios = screen.getAllByRole('radio');
    expect(radios[1]).toHaveAttribute('aria-checked', 'true');
  });
});

describe('BudgetPanel 预算分配', () => {
  it('展示剩余点数徽标', () => {
    render(<BudgetPanel options={options} allocations={{ o1: 10 }} maxPoints={100} onAlloc={vi.fn()} />);
    expect(
      screen.getByText((_, el) => el?.textContent?.replace(/\s+/g, ' ').trim() === '已分配 10 / 100 点')
    ).toBeInTheDocument();
    expect(screen.getByText(/剩余 90 点/)).toBeInTheDocument();
  });

  it('减 1 / 减 10 按钮带正确 aria-label 与 minus 图标', () => {
    render(<BudgetPanel options={options} allocations={{ o1: 10 }} maxPoints={100} onAlloc={vi.fn()} />);
    const minusOne = screen.getByLabelText('甲选项 减少 1 点');
    const minusTen = screen.getByLabelText('甲选项 减少 10 点');
    expect(minusOne.querySelector('svg')).not.toBeNull();
    expect(minusTen.querySelector('svg')).not.toBeNull();
    expect(screen.getByLabelText('甲选项 增加 1 点')).toBeInTheDocument();
    expect(screen.getByLabelText('甲选项 增加 10 点')).toBeInTheDocument();
  });

  it('减 1 点按当前值减到 9', () => {
    const onAlloc = vi.fn();
    render(<BudgetPanel options={options} allocations={{ o1: 10 }} maxPoints={100} onAlloc={onAlloc} />);
    fireEvent.click(screen.getByLabelText('甲选项 减少 1 点'));
    expect(onAlloc).toHaveBeenCalledWith('o1', 9);
  });

  it('未分配或不足 10 点时对应减少按钮禁用', () => {
    render(<BudgetPanel options={options} allocations={{ o1: 5 }} maxPoints={100} onAlloc={vi.fn()} />);
    expect(screen.getByLabelText('甲选项 减少 10 点')).toBeDisabled();
    expect(screen.getByLabelText('甲选项 减少 1 点')).toBeEnabled();
    expect(screen.getByLabelText('乙选项 减少 1 点')).toBeDisabled();
    expect(screen.getByLabelText('乙选项 减少 10 点')).toBeDisabled();
  });
});
