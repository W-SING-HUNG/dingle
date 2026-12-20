import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { VerifyResultCard, type VerifyResult } from '../VerifyResultCard';

const validResult: VerifyResult = {
  valid: true,
  recomputedHash: 'abcdef1234567890123456',
  expectedHash: 'abcdef1234567890123456',
  recomputedWinner: 'o1',
  originalWinner: 'o1',
  winnerMatches: true
};

describe('VerifyResultCard 播报属性', () => {
  it('role=status 且 aria-live=polite、aria-atomic=true', () => {
    render(<VerifyResultCard result={validResult} />);
    const card = screen.getByRole('status');
    expect(card).toHaveAttribute('aria-live', 'polite');
    expect(card).toHaveAttribute('aria-atomic', 'true');
  });

  it('哈希一致时展示一致徽标', () => {
    render(<VerifyResultCard result={validResult} />);
    expect(screen.getByText('哈希一致')).toBeInTheDocument();
  });

  it('哈希不一致时展示不一致徽标与说明', () => {
    render(
      <VerifyResultCard
        result={{
          ...validResult,
          valid: false,
          winnerMatches: false,
          originalWinner: 'o1',
          recomputedWinner: 'o2'
        }}
      />
    );
    expect(screen.getByText('哈希不一致')).toBeInTheDocument();
    expect(screen.getByText('不一致')).toBeInTheDocument();
  });
});
