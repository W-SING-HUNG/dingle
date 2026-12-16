import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { Link, matchPath, navigate, useLocation } from './lib/router';
import { SessionProvider, useSession } from './lib/session';
import { ToastHost } from './lib/toast';
import { useTheme, THEME_LABEL } from './lib/theme';
import { Icon } from './ui/Icon';
import { Avatar } from './ui/layout';
import { Skeleton } from './ui/layout';
import { useClickOutside, useOnline } from './lib/hooks';

const Landing = lazy(() => import('./pages/Landing'));
const Pricing = lazy(() => import('./pages/Pricing'));
const Insights = lazy(() => import('./pages/Insights'));
const Auth = lazy(() => import('./pages/Auth'));
const Home = lazy(() => import('./pages/Home'));
const Account = lazy(() => import('./pages/Account'));
const Space = lazy(() => import('./pages/Space'));
const NewDecision = lazy(() => import('./pages/NewDecision'));
const Decision = lazy(() => import('./pages/Decision'));
const DecisionResult = lazy(() => import('./pages/DecisionResult'));
const Verify = lazy(() => import('./pages/Verify'));
const Split = lazy(() => import('./pages/Split'));
const Schedule = lazy(() => import('./pages/Schedule'));
const Join = lazy(() => import('./pages/Join'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Privacy = lazy(() => import('./pages/legal/Privacy'));
const Terms = lazy(() => import('./pages/legal/Terms'));
const DataCookies = lazy(() => import('./pages/legal/DataCookies'));

type RouteProps = { id?: string; code?: string };

const ROUTES: {
  pattern: string;
  Comp: ComponentType<RouteProps>;
  marketing?: boolean;
  legal?: boolean;
}[] = [
  { pattern: '/', Comp: Landing, marketing: true },
  { pattern: '/pricing', Comp: Pricing, marketing: true },
  { pattern: '/insights', Comp: Insights, marketing: true },
  { pattern: '/privacy', Comp: Privacy, legal: true },
  { pattern: '/terms', Comp: Terms, legal: true },
  { pattern: '/data-and-cookies', Comp: DataCookies, legal: true },
  { pattern: '/login', Comp: Auth },
  { pattern: '/register', Comp: Auth },
  { pattern: '/app', Comp: Home },
  { pattern: '/me', Comp: Account },
  { pattern: '/space/:id', Comp: Space },
  { pattern: '/new', Comp: NewDecision },
  { pattern: '/d/:id', Comp: Decision },
  { pattern: '/d/:id/result', Comp: DecisionResult },
  { pattern: '/verify', Comp: Verify },
  { pattern: '/split', Comp: Split },
  { pattern: '/split/:id', Comp: Split },
  { pattern: '/schedule', Comp: Schedule },
  { pattern: '/schedule/:id', Comp: Schedule },
  { pattern: '/join/:code', Comp: Join }
];

const NAV = [
  { href: '/app', label: '工作台' },
  { href: '/insights', label: '数据洞察' },
  { href: '/pricing', label: '定价' }
];

function ThemeButton() {
  const { mode, toggle } = useTheme();
  const icon = mode === 'dark' ? 'moon' : mode === 'light' ? 'sun' : 'monitor';
  return (
    <button
      className="dg-iconbtn"
      onClick={toggle}
      aria-label={`主题：${THEME_LABEL[mode]}，点击切换`}
      title={`主题：${THEME_LABEL[mode]}`}
    >
      <Icon name={icon} size={17} />
    </button>
  );
}

function UserMenu() {
  const { user, loading, logout } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (loading) return <span className="dg-skel" style={{ width: 32, height: 32, borderRadius: '50%' }} />;

  if (!user) {
    return (
      <div className="row row-2">
        <Link href="/login" className="dg-navlink nowrap">
          登录
        </Link>
        <Link href="/register" className="dg-btn dg-btn--primary dg-btn--sm">
          免费开始
        </Link>
      </div>
    );
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        className="row row-2"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="账号菜单"
        style={{ padding: 2, borderRadius: 999 }}
      >
        <Avatar name={user.name} avatar={user.avatar} size="sm" />
        <span
          className="t-sm nowrap"
          style={{ fontWeight: 600, maxWidth: 88, overflow: 'hidden', textOverflow: 'ellipsis' }}
        >
          {user.name}
        </span>
        <Icon name="chevron-down" size={14} className="muted" />
      </button>
      {open ? (
        <div
          role="menu"
          className="dg-card dg-card--pad-sm"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: 200,
            padding: 8,
            boxShadow: 'var(--sh-3)',
            zIndex: 80
          }}
        >
          <div className="t-xs muted" style={{ padding: '6px 10px' }}>
            {user.email || '已登录'}
          </div>
          {[
            { label: '工作台', icon: 'home' as const, href: '/app' },
            { label: '我的空间与决定', icon: 'grid' as const, href: '/me' },
            { label: '结果复核', icon: 'shield' as const, href: '/verify' }
          ].map((it) => (
            <Link
              key={it.href}
              href={it.href}
              role="menuitem"
              className="row row-2"
              style={{ padding: '9px 10px', borderRadius: 8, fontSize: 'var(--t-sm)' }}
              onClick={() => setOpen(false)}
            >
              <Icon name={it.icon} size={16} />
              {it.label}
            </Link>
          ))}
          <div className="hairline" style={{ margin: '6px 0' }} />
          <button
            role="menuitem"
            className="row row-2"
            style={{
              padding: '9px 10px',
              borderRadius: 8,
              fontSize: 'var(--t-sm)',
              width: '100%',
              color: 'var(--muted)'
            }}
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate('/');
            }}
          >
            <Icon name="logout" size={16} />
            退出登录
          </button>
        </div>
      ) : null}
    </div>
  );
}

function TopBar() {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    const first = panelRef.current?.querySelector<HTMLElement>('a, button');
    first?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <header className="dg-topbar">
      <div className="dg-topbar__inner">
        <Link href="/" className="dg-brandmark" aria-label="定了 Dingle 首页">
          <span className="dg-brandmark__glyph">定</span>
          <span>定了</span>
        </Link>

        <nav className="row row-1 grow" style={{ marginLeft: 12, gap: 2 }} aria-label="主导航">
          <div className="row row-1" style={{ gap: 2 }}>
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="dg-navlink nav-desktop"
                aria-current={pathname === n.href ? 'page' : undefined}
              >
                {n.label}
              </Link>
            ))}
          </div>
        </nav>

        <div className="row row-2">
          <Link href="/new" className="dg-btn dg-btn--primary dg-btn--sm nav-desktop">
            <Icon name="plus" size={15} />
            发起决策
          </Link>
          <ThemeButton />
          <UserMenu />
          <button
            ref={toggleRef}
            className="dg-iconbtn nav-mobile"
            aria-label={mobileOpen ? '关闭菜单' : '打开菜单'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            onClick={() => setMobileOpen((v) => !v)}
          >
            <Icon name={mobileOpen ? 'x' : 'menu'} size={18} />
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div
          id="mobile-nav"
          ref={panelRef}
          className="nav-mobile"
          style={{
            position: 'absolute',
            top: 'var(--nav-h)',
            left: 0,
            right: 0,
            background: 'var(--surface)',
            borderBottom: '1px solid var(--line)',
            padding: '12px 16px 18px',
            boxShadow: 'var(--sh-2)',
            zIndex: 70
          }}
        >
          <div className="stack-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="dg-navlink">
                {n.label}
              </Link>
            ))}
            <Link
              href="/new"
              className="dg-btn dg-btn--primary dg-btn--sm"
              style={{ marginTop: 8, display: 'flex' }}
            >
              <Icon name="plus" size={15} />
              发起决策
            </Link>
          </div>
        </div>
      ) : null}

      <style>{`
        .nav-mobile { display: none; }
        @media (max-width: 760px) {
          .nav-desktop { display: none !important; }
          .nav-mobile { display: inline-flex; }
        }
      `}</style>
    </header>
  );
}

function Footer() {
  return (
    <footer style={{ borderTop: '1px solid var(--line)', marginTop: 80, padding: '40px 0 56px' }}>
      <div className="page">
        <div className="row-between wrap row-top" style={{ gap: 32 }}>
          <div className="stack-2" style={{ maxWidth: 320 }}>
            <div className="dg-brandmark" style={{ fontSize: 'var(--t-md)' }}>
              <span className="dg-brandmark__glyph" style={{ width: 26, height: 26, fontSize: 13 }}>
                定
              </span>
              定了 Dingle
            </div>
            <p className="t-sm muted" style={{ lineHeight: 1.7 }}>
              群体决策与公平分配引擎：收敛群体偏好，形成可复核的决策结论、分摊方案与排班表。
            </p>
          </div>
          <div className="row wrap" style={{ gap: 56, alignItems: 'flex-start' }}>
            {[
              {
                title: '产品',
                links: [
                  ['发起决策', '/new'],
                  ['公平分配', '/split'],
                  ['排班', '/schedule'],
                  ['数据洞察', '/insights']
                ]
              },
              {
                title: '可信',
                links: [
                  ['结果复核', '/verify'],
                  ['定价', '/pricing']
                ]
              },
              {
                title: '条款',
                links: [
                  ['服务条款', '/terms'],
                  ['隐私政策', '/privacy'],
                  ['数据处理与 Cookie 说明', '/data-and-cookies']
                ]
              },
              {
                title: '开始',
                links: [
                  ['注册', '/register'],
                  ['登录', '/login']
                ]
              }
            ].map((col) => (
              <div key={col.title} className="stack-2" style={{ minWidth: 96 }}>
                <div className="eyebrow">{col.title}</div>
                {col.links.map(([label, href]) => (
                  <Link key={href} href={href} className="t-sm muted">
                    {label}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="hairline" style={{ margin: '32px 0 16px' }} />
        <div className="row-between wrap t-xs muted">
          <span>© {new Date().getFullYear()} 定了 Dingle · 数据存储于本机 SQLite 实例</span>
          <span>决策算法：Schulze / Copeland / 最大余数法 / 约束求解</span>
        </div>
      </div>
    </footer>
  );
}

function Router() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  let matched: {
    Comp: ComponentType<RouteProps>;
    params: Record<string, string>;
    marketing?: boolean;
    legal?: boolean;
  } | null = null;

  for (const r of ROUTES) {
    const params = matchPath(r.pattern, pathname);
    if (params) {
      matched = { Comp: r.Comp, params, marketing: r.marketing, legal: r.legal };
      break;
    }
  }

  const Comp = matched?.Comp || NotFound;
  const isFooter = Boolean(matched?.marketing || matched?.legal);

  useEffect(() => {
    // 路由切换后把焦点落到主内容，配合跳转链接使用
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <>
      <main id="main" ref={mainRef} tabIndex={-1}>
        <Suspense
          fallback={
            <div className="page" style={{ paddingBlock: '40px' }}>
              <Skeleton lines={4} />
            </div>
          }
        >
          <Comp {...(matched?.params || {})} />
        </Suspense>
      </main>
      {isFooter ? <Footer /> : null}
    </>
  );
}

export default function App() {
  const online = useOnline();
  return (
    <SessionProvider>
      <a className="skip-link" href="#main">
        跳到主要内容
      </a>
      {!online ? (
        <div className="dg-offline" role="status">
          <Icon name="alert" size={14} />
          当前处于离线状态，网络恢复后可继续提交。
        </div>
      ) : null}
      <TopBar />
      <Router />
      <ToastHost />
    </SessionProvider>
  );
}
