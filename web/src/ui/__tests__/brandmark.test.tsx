import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrandLogo, BrandMark } from '../BrandMark';

describe('BrandMark 几何品牌标识', () => {
  it('默认装饰性隐藏且不包含文字元素', () => {
    const { container } = render(<BrandMark size={28} />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg?.querySelector('text')).toBeNull();
  });

  it('传入 title 时暴露可访问名，mono 使用负形镂空路径', () => {
    const { container } = render(<BrandMark variant="mono" title="定了标识" size="1em" />);
    expect(screen.getByRole('img', { name: '定了标识' })).toBeInTheDocument();
    expect(container.querySelector('path')?.getAttribute('fill')).toBe('currentColor');
    expect(container.querySelector('path')?.getAttribute('fill-rule')).toBe('evenodd');
  });

  it('BrandLogo 渲染品牌字标且图标不重复命名', () => {
    const { container } = render(<BrandLogo />);
    expect(screen.getByText('定了')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
