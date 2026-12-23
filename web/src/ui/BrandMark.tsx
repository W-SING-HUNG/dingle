/**
 * 品牌标识：定了 Dingle —— 群体偏好从三个方向收敛为一道确定结论的几何符号。
 * 纯几何、无文字。
 * - color：朱红方章底座 + 米白收敛轨道实心填充；
 * - mono：currentColor 单路径 fillRule="evenodd"，外章为实色、内部符号为负形镂空，
 *   在透明底 / 深色底 / 浅色底上都能干净显示。
 */
import type { CSSProperties } from 'react';

/** 32×32 方章外轮廓：rect x=1 y=1 width=30 height=30 rx=7 */
const BASE_D = 'M8 1 H24 A7 7 0 0 1 31 8 V24 A7 7 0 0 1 24 31 H8 A7 7 0 0 1 1 24 V8 A7 7 0 0 1 8 1 Z';

/** 内部收敛符号：三道偏好轨道（左上 / 左中 / 左下）并集汇入一道水平结果线；单一实心轮廓，接缝零缺口 */
const SYMBOL_D =
  'M6.71 7.59 L5.09 10.81 L11.83 14.20 L5.90 14.20 L5.90 17.80 L11.83 17.80 L5.09 21.19 L6.71 24.41 L19.83 17.80 L26.90 17.80 L26.90 14.20 L19.83 14.20 L6.71 7.59 Z';

export type BrandVariant = 'color' | 'mono';

export interface BrandMarkProps {
  size?: number | string;
  className?: string;
  variant?: BrandVariant;
  title?: string;
}

/** 独立几何标识。默认装饰性 aria-hidden；传入 title 时变为可访问图形（role=img + <title>）。 */
export function BrandMark({ size = 32, className, variant = 'color', title }: BrandMarkProps) {
  const labelled = typeof title === 'string' && title.length > 0;
  const style: CSSProperties = { display: 'inline-flex' };

  if (variant === 'color') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        style={style}
        role={labelled ? 'img' : undefined}
        aria-label={labelled ? title : undefined}
        aria-hidden={labelled ? undefined : true}
        focusable="false"
      >
        {labelled ? <title>{title}</title> : null}
        <path d={BASE_D} fill="#C2321E" />
        <path d={SYMBOL_D} fill="#FAF7F2" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? title : undefined}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      {labelled ? <title>{title}</title> : null}
      <path fill="currentColor" fillRule="evenodd" d={`${BASE_D} ${SYMBOL_D}`} />
    </svg>
  );
}

export interface BrandLogoProps {
  size?: number | string;
  className?: string;
  variant?: BrandVariant;
  title?: string;
}

/** 组合标识：几何标识 + 「定了」字标。标识内部保持装饰性，避免可访问名重复。 */
export function BrandLogo({ size = 28, className, variant = 'color', title }: BrandLogoProps) {
  const labelled = typeof title === 'string' && title.length > 0;
  return (
    <span
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? title : undefined}
    >
      <BrandMark size={size} variant={variant} />
      <span style={{ fontWeight: 700, fontSize: 17, lineHeight: 1, color: 'var(--ink, #191614)' }}>定了</span>
    </span>
  );
}

export default BrandMark;
