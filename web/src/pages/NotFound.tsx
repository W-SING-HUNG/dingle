import { Link } from '../lib/router';
import { useDocTitle } from '../lib/hooks';
import { Icon } from '../ui/Icon';
import './notfound.css';

export default function NotFound() {
  useDocTitle('页面不存在');
  return (
    <div className="nf-wrap page">
      <div className="nf-grid">
        <div className="nf-main">
          <div className="nf-code num" aria-hidden="true" />
          <h1 className="nf-title">页面不存在</h1>
          <p className="nf-desc">链接无效、对应决策已被删除，或地址路径有误。请核对链接，或返回首页。</p>
          <div className="row row-2 wrap" style={{ marginTop: 28 }}>
            <Link href="/" className="dg-btn dg-btn--primary">
              <Icon name="home" size={16} />
              返回首页
            </Link>
            <Link href="/app" className="dg-btn dg-btn--secondary">
              <Icon name="grid" size={16} />
              进入工作台
            </Link>
            <Link href="/new" className="dg-btn dg-btn--ghost">
              发起决策
              <Icon name="arrow-right" size={16} />
            </Link>
          </div>
        </div>

        <div className="nf-art" aria-hidden="true">
          <svg viewBox="0 0 240 240" width="100%" height="100%" role="presentation">
            <g fill="none" stroke="var(--line-strong)" strokeWidth="1.4">
              <circle cx="120" cy="120" r="96" strokeDasharray="3 7" />
              <circle cx="120" cy="120" r="64" />
              <circle cx="120" cy="120" r="32" />
            </g>
            <g fill="var(--brand)">
              <circle cx="120" cy="56" r="5" />
              <circle cx="176" cy="120" r="3.4" opacity="0.55" />
              <circle cx="152" cy="168" r="3.4" opacity="0.35" />
              <circle cx="88" cy="152" r="3.4" opacity="0.35" />
              <circle cx="64" cy="96" r="3.4" opacity="0.55" />
            </g>
            <path d="M120 120 L120 56" stroke="var(--brand)" strokeWidth="1.4" strokeDasharray="2 6" />
            <circle cx="120" cy="120" r="6" fill="var(--ink)" />
          </svg>
        </div>
      </div>
    </div>
  );
}
