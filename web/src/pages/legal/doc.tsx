/**
 * 合规条款页共享布局：标题、生效日期元信息、引言、章节锚点目录与正文容器。
 * 正文为纯静态内容，不引入 markdown 依赖。
 */
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { useDocTitle } from '../../lib/hooks';
import './legal.css';

const EFFECTIVE_DATE = '2026-12-20';
const VERSION = 'v1.3.0';

function sectionId(title: string) {
  return `sec-${encodeURIComponent(title)}`;
}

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
  const toc = Children.toArray(children)
    .filter((c): c is ReactElement<{ title: string }> => isValidElement(c) && c.type === Section)
    .map((c) => c.props.title);

  return (
    <div className="page legal-page">
      <div className="legal-layout">
        <aside className="legal-toc" aria-label="本页目录">
          <div className="legal-toc__label">本页目录</div>
          <ul>
            {toc.map((t) => (
              <li key={t}>
                <a href={`#${sectionId(t)}`}>{t}</a>
              </li>
            ))}
          </ul>
        </aside>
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
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="legal-section">
      <h2 id={sectionId(title)}>{title}</h2>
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
