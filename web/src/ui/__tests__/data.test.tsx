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
});
