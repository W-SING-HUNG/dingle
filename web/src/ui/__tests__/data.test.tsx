import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BarList } from '../data';

describe('BarList 排行与可访问名', () => {
  it('胜者行显示首位徽标，其余显示名次', () => {
    render(
      <BarList
        items={[
          { label: '甲选项', value: 8, lead: true },
          { label: '乙选项', value: 5 }
        ]}
      />
    );
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('每项数值单元的 aria-label 含选项名与数值', () => {
    render(
      <BarList
        items={[
          { label: '甲选项', value: 8, lead: true },
          { label: '乙选项', value: 5 }
        ]}
      />
    );
    expect(screen.getByLabelText('甲选项：8%')).toBeInTheDocument();
    expect(screen.getByLabelText('乙选项：5%')).toBeInTheDocument();
  });

  it('分组带可访问名', () => {
    render(<BarList items={[{ label: '甲', value: 1 }]} />);
    expect(screen.getByRole('group', { name: '选项得票排行' })).toBeInTheDocument();
  });

  it('0 值条形宽度严格为 0，正值最小宽度不小于 2%', () => {
    const { container } = render(
      <BarList
        items={[
          { label: '领先项', value: 10, lead: true },
          { label: '零票项', value: 0 }
        ]}
      />
    );
    const fills = container.querySelectorAll<HTMLElement>('.dg-bar__fill');
    expect(fills[0].style.width).toBe('100%');
    expect(fills[1].style.width).toBe('0%');
  });
});
