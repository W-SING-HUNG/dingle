/**
 * 合规条款页共享布局：标题、生效日期元信息、引言与章节容器。
 * 正文为纯静态内容，不引入 markdown 依赖。
 */
import type { ReactNode } from 'react';
import { useDocTitle } from '../../lib/hooks';
import './legal.css';

const EFFECTIVE_DATE = '2026-12-17';
const VERSION = 'v1.2.0';

export function LegalDoc({
  title,
  intro,
  children
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  useDocTitle(title);
  return (
    <div className="page legal-page">
      <div className="legal-wrap">
        <header className="legal-head">
          <div className="eyebrow">条款</div>
          <h1>{title}</h1>
          <div className="legal-meta">
            <time dateTime={EFFECTIVE_DATE}>生效日期：{EFFECTIVE_DATE}</time>
            <span>版本 {VERSION}</span>
          </div>
        </header>
        {intro ? <div className="legal-intro">{intro}</div> : null}
        <div className="legal-body">{children}</div>
      </div>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="legal-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function SubSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
