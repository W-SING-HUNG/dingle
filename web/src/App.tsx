import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { Link, matchPath, navigate, useLocation } from './lib/router';
import { SessionProvider, useSession } from './lib/session';
import { ToastHost } from './lib/toast';
import { useTheme, THEME_LABEL } from './lib/theme';
import { Icon } from './ui/Icon';
import { BrandMark } from './ui/BrandMark';
import { Avatar, Skeleton } from './ui/layout';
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const items = () => Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      const list = items();
      if (list.length === 0) return;
      const idx = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === 'Tab') {
        setOpen(false);
        return;
      }
      let next = -1;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = idx < 0 ? 0 : (idx + 1) % list.length;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft')
        next = idx < 0 ? list.length - 1 : (idx - 1 + list.length) % list.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = list.length - 1;
      if (next < 0) return;
      e.preventDefault();
      list[next]?.focus();
    };
    menu?.addEventListener('keydown', onKey);
    return () => menu?.removeEventListener('keydown', onKey);
  }, [open]);

  if (loading) return <span className="usermenu__skeleton" />;

  if (!user) {
    return (
      <div className="usermenu__auth nav-desktop">
        <Link href="/login" className="dg-btn dg-btn--secondary dg-btn--sm nowrap">
          登录
        </Link>
        <Link href="/register" className="dg-btn dg-btn--primary dg-btn--sm nowrap">
          免费开始
        </Link>
      </div>
    );
  }

  const items = [
    { label: '工作台', icon: 'home' as const, href: '/app' },
    { label: '我的空间与决策', icon: 'grid' as const, href: '/me' },
    { label: '结果复核', icon: 'shield' as const, href: '/verify' }
  ];

  return (
    <div ref={ref} className="usermenu">
      <button
        ref={triggerRef}
        className="usermenu__trigger"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="账号菜单"
      >
        <Avatar name={user.name} avatar={user.avatar} size="sm" />
        <span className="usermenu__name">{user.name}</span>
        <Icon name="chevron-down" size={14} className="muted" />
      </button>
      {open ? (
        <div ref={menuRef} role="menu" className="usermenu__panel dg-card dg-card--pad-sm">
          <div className="usermenu__email">{user.email || '已登录'}</div>
          {items.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              role="menuitem"
              className="usermenu__item"
              onClick={() => setOpen(false)}
            >
              <Icon name={it.icon} size={16} />
              {it.label}
            </Link>
          ))}
          <div className="usermenu__divider hairline" />
          <button
            role="menuitem"
            className="usermenu__item usermenu__item--danger"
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
  const { user, loading } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const main = document.getElementById('main');
    const prevInert = main?.getAttribute('inert');
    main?.setAttribute('inert', '');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    const first = panelRef.current?.querySelector<HTMLElement>('a, button');
    first?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      if (main) {
        if (prevInert == null) main.removeAttribute('inert');
        else main.setAttribute('inert', prevInert);
      }
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  return (
    <header className="dg-topbar">
      <div className="dg-topbar__inner">
        <Link href="/" className="dg-brandmark" aria-label="定了 Dingle 首页">
          <BrandMark size={28} />
          <span className="dg-brandmark__name">定了</span>
          <span className="dg-brandmark__sub">DINGLE</span>
        </Link>

        <nav className="dg-topbar__nav nav-desktop" aria-label="主导航">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="dg-navlink"
              aria-current={pathname === n.href ? 'page' : undefined}
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="dg-topbar__actions">
          <Link href="/new" className="dg-btn dg-btn--primary dg-btn--sm nav-desktop">
            <Icon name="plus" size={15} />
            发起决策
          </Link>
          <a
            href="https://github.com/W-SING-HUNG/dingle"
            target="_blank"
            rel="noreferrer"
            className="dg-iconbtn nav-github"
            aria-label="GitHub 仓库"
            title="GitHub 仓库"
          >
            <Icon name="github" size={17} />
          </a>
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
        <div id="mobile-nav" ref={panelRef} className="mobile-nav nav-mobile">
          <div className="stack-1">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="dg-navlink"
                aria-current={pathname === n.href ? 'page' : undefined}
              >
                {n.label}
              </Link>
            ))}
            <Link href="/new" className="dg-btn dg-btn--primary mobile-nav__cta">
              <Icon name="plus" size={15} />
              发起决策
            </Link>
            {!loading && !user ? (
              <div className="mobile-nav__auth">
                <Link href="/login" className="dg-btn dg-btn--secondary">
                  登录
                </Link>
                <Link href="/register" className="dg-btn dg-btn--primary">
                  免费开始
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </header>
  );
}

function Footer() {
  const columns: { title: string; links: [string, string][] }[] = [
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
        ['定价', '/pricing'],
        ['GitHub 开源', 'https://github.com/W-SING-HUNG/dingle']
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
  ];
  return (
    <footer className="dg-footer">
      <div className="page">
        <div className="dg-footer__grid">
          <div className="dg-footer__brand">
            <div className="dg-footer__brandmark">
              <BrandMark size={26} />
              <span>定了 Dingle</span>
            </div>
            <p className="dg-footer__desc">
              群体决策与公平分配引擎：收敛群体偏好，形成可复核的决策结论、分摊方案与排班表。
            </p>
          </div>
          {columns.map((col) => (
            <div key={col.title} className="dg-footer__col">
              <div className="dg-footer__col-title">{col.title}</div>
              <ul className="dg-footer__list">
                {col.links.map(([label, href]) => (
                  <li key={href}>
                    {href.startsWith('http') ? (
                      <a href={href} target="_blank" rel="noreferrer" className="dg-footer__link">
                        {label}
                      </a>
                    ) : (
                      <Link href={href} className="dg-footer__link">
                        {label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="hairline dg-footer__divider" />
        <div className="dg-footer__bottom">
          <div className="dg-footer__meta">
            <span>© {new Date().getFullYear()} 定了 Dingle</span>
            <span>MIT License</span>
          </div>
          <div className="dg-footer__meta">
            <span>决策算法：Schulze / Copeland / 最大余数法 / 约束求解</span>
            <a href="https://github.com/W-SING-HUNG/dingle" target="_blank" rel="noreferrer">
              GitHub 仓库
            </a>
          </div>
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
    <Suspense
      fallback={
        <div className="page route-fallback">
          <Skeleton lines={8} />
        </div>
      }
    >
      <main id="main" ref={mainRef} tabIndex={-1}>
        <Comp {...(matched?.params || {})} />
      </main>
      {isFooter ? <Footer /> : null}
    </Suspense>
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
