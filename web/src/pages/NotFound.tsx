import { Link } from '../lib/router';
import { useDocTitle } from '../lib/hooks';
import { Icon } from '../ui/Icon';
import './notfound.css';

export default function NotFound() {
  useDocTitle('页面不存在');
  return (
    <div className="nf-wrap page">
      <div className="nf-main">
        <div className="nf-code num" aria-hidden="true">
          404
        </div>
        <h1 className="nf-title">页面不存在</h1>
        <p className="nf-desc">链接无效、对应决策已被删除，或地址路径有误。请核对链接，或从下方入口继续。</p>
        <div className="row row-2 wrap nf-actions">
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
        <nav className="nf-links" aria-label="常用链接">
          <Link href="/pricing">查看定价</Link>
          <Link href="/insights">公开洞察</Link>
          <Link href="/login">登录</Link>
        </nav>
      </div>
    </div>
  );
}
