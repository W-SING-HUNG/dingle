/**
 * 图标集：全部内联 SVG，24 视口，stroke 线稿。禁止用 emoji 当图标。
 */
import type { CSSProperties, ReactElement } from 'react';

export type IconName =
  | 'check'
  | 'check-circle'
  | 'x'
  | 'x-circle'
  | 'plus'
  | 'minus'
  | 'arrow-right'
  | 'arrow-left'
  | 'arrow-up-right'
  | 'chevron-down'
  | 'chevron-up'
  | 'chevron-right'
  | 'copy'
  | 'share'
  | 'download'
  | 'upload'
  | 'link'
  | 'users'
  | 'user'
  | 'calendar'
  | 'clock'
  | 'list'
  | 'bar-chart'
  | 'shield'
  | 'sparkles'
  | 'settings'
  | 'logout'
  | 'login'
  | 'trash'
  | 'edit'
  | 'lock'
  | 'eye'
  | 'eye-off'
  | 'alert'
  | 'info'
  | 'refresh'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'home'
  | 'grid'
  | 'menu'
  | 'external'
  | 'mail'
  | 'key'
  | 'trophy'
  | 'flag'
  | 'star'
  | 'wallet'
  | 'scale'
  | 'swap'
  | 'target'
  | 'inbox'
  | 'github'
  | 'filter'
  | 'grip';

const P: Record<IconName, ReactElement> = {
  check: <path d="M20 6 9 17l-5-5" />,
  'check-circle': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.4 12.4 2.6 2.6 4.6-5" />
    </>
  ),
  x: <path d="M18 6 6 18M6 6l12 12" />,
  'x-circle': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15 9-6 6M9 9l6 6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  'arrow-right': <path d="M4 12h15m-6-6 6 6-6 6" />,
  'arrow-left': <path d="M20 12H5m6 6-6-6 6-6" />,
  'arrow-up-right': <path d="M7 17 17 7M8 7h9v9" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  'chevron-up': <path d="m18 15-6-6-6 6" />,
  'chevron-right': <path d="m9 6 6 6-6 6" />,
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2.2" />
      <path d="M15.5 6.5V5.2A2.2 2.2 0 0 0 13.3 3H5.2A2.2 2.2 0 0 0 3 5.2v8.1a2.2 2.2 0 0 0 2.2 2.2h1.3" />
    </>
  ),
  share: (
    <>
      <path d="M12 15.5V4m0 0L8.5 7.5M12 4l3.5 3.5" />
      <path d="M4.5 14.5v3.3A2.2 2.2 0 0 0 6.7 20h10.6a2.2 2.2 0 0 0 2.2-2.2v-3.3" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11m0 0 4-4m-4 4-4-4" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  upload: (
    <>
      <path d="M12 20V9m0 0 4 4m-4-4-4 4" />
      <path d="M4.5 4.5h15" />
    </>
  ),
  link: (
    <>
      <path d="M10.2 13.4a4.4 4.4 0 0 0 6.2 0l2.4-2.4a4.4 4.4 0 0 0-6.2-6.2l-1.2 1.2" />
      <path d="M13.8 10.6a4.4 4.4 0 0 0-6.2 0l-2.4 2.4a4.4 4.4 0 0 0 6.2 6.2l1.2-1.2" />
    </>
  ),
  users: (
    <>
      <path d="M15.5 20v-1.4A4.1 4.1 0 0 0 11.4 14.5H6.6A4.1 4.1 0 0 0 2.5 18.6V20" />
      <circle cx="9" cy="7.6" r="3.4" />
      <path d="M21.5 20v-1.4a4.1 4.1 0 0 0-3.1-3.97M17 4.3a3.6 3.6 0 0 1 0 6.9" />
    </>
  ),
  user: (
    <>
      <path d="M19.5 20v-1.6A5.4 5.4 0 0 0 14.1 13H9.9A5.4 5.4 0 0 0 4.5 18.4V20" />
      <circle cx="12" cy="7.6" r="3.6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.2" y="5" width="17.6" height="16" rx="2.4" />
      <path d="M8 3v4M16 3v4M3.2 10.6h17.6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.2v5l3.4 1.9" />
    </>
  ),
  list: (
    <>
      <path d="M8.5 6.5H21M8.5 12H21M8.5 17.5H21" />
      <path d="M3.6 6.5h.01M3.6 12h.01M3.6 17.5h.01" strokeWidth="2.4" />
    </>
  ),
  'bar-chart': <path d="M3.5 20.5h17M6.5 20V11m5 9V4.5m5 15.5v-6.5" />,
  shield: <path d="M12 3.2 5 6.2v5.9c0 4.5 3 7.6 7 8.9 4-1.3 7-4.4 7-8.9V6.2l-7-3Z" />,
  sparkles: (
    <>
      <path d="M11.5 3.5 13 8l4.5 1.5L13 11l-1.5 4.5L10 11 5.5 9.5 10 8l1.5-4.5Z" />
      <path d="M18 15.2l.85 2 2 .85-2 .85-.85 2-.85-2-2-.85 2-.85.85-2Z" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.1 14.6a1.6 1.6 0 0 0 .32 1.77l.06.06a1.94 1.94 0 1 1-2.74 2.74l-.06-.06a1.6 1.6 0 0 0-1.77-.32 1.6 1.6 0 0 0-.97 1.47v.17a1.94 1.94 0 1 1-3.88 0v-.09a1.6 1.6 0 0 0-1.05-1.47 1.6 1.6 0 0 0-1.77.32l-.06.06a1.94 1.94 0 1 1-2.74-2.74l.06-.06a1.6 1.6 0 0 0 .32-1.77 1.6 1.6 0 0 0-1.47-.97h-.17a1.94 1.94 0 1 1 0-3.88h.09a1.6 1.6 0 0 0 1.47-1.05 1.6 1.6 0 0 0-.32-1.77l-.06-.06a1.94 1.94 0 1 1 2.74-2.74l.06.06a1.6 1.6 0 0 0 1.77.32h.08A1.6 1.6 0 0 0 10 3.1V3a1.94 1.94 0 1 1 3.88 0v.09a1.6 1.6 0 0 0 .97 1.47 1.6 1.6 0 0 0 1.77-.32l.06-.06a1.94 1.94 0 1 1 2.74 2.74l-.06.06a1.6 1.6 0 0 0-.32 1.77v.08a1.6 1.6 0 0 0 1.47.97h.17a1.94 1.94 0 1 1 0 3.88h-.09a1.6 1.6 0 0 0-1.48.92Z" />
    </>
  ),
  logout: (
    <>
      <path d="M14.5 3.5h3.2A2.3 2.3 0 0 1 20 5.8v12.4a2.3 2.3 0 0 1-2.3 2.3h-3.2" />
      <path d="M9.5 16.5 14 12l-4.5-4.5M14 12H3.5" />
    </>
  ),
  login: (
    <>
      <path d="M9.5 3.5H6.3A2.3 2.3 0 0 0 4 5.8v12.4a2.3 2.3 0 0 0 2.3 2.3h3.2" />
      <path d="M15.5 16.5 20 12l-4.5-4.5M20 12H9.5" />
    </>
  ),
  trash: (
    <>
      <path d="M3.8 6.6h16.4M9 6.6V4.2h6v2.4" />
      <path d="M6.2 6.6 7.3 20a1.4 1.4 0 0 0 1.4 1.3h6.6a1.4 1.4 0 0 0 1.4-1.3l1.1-13.4" />
    </>
  ),
  edit: (
    <>
      <path d="M12.5 20.5H21" />
      <path d="M16.3 3.6a2.2 2.2 0 0 1 3.1 3.1L7.2 18.8l-4.2 1.1 1.1-4.2L16.3 3.6Z" />
    </>
  ),
  lock: (
    <>
      <rect x="4.2" y="10" width="15.6" height="11" rx="2.3" />
      <path d="M8 10V7.2a4 4 0 0 1 8 0V10" />
    </>
  ),
  eye: (
    <>
      <path d="M2.2 12S5.8 5.4 12 5.4 21.8 12 21.8 12 18.2 18.6 12 18.6 2.2 12 2.2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  'eye-off': (
    <>
      <path d="M3 3l18 18" />
      <path d="M10.6 6.3A9.5 9.5 0 0 1 12 6.2c6.2 0 9.8 5.8 9.8 5.8a17.4 17.4 0 0 1-3.2 3.9" />
      <path d="M6.2 7.6A17 17 0 0 0 2.2 12s3.6 5.8 9.8 5.8a9.7 9.7 0 0 0 4-0.85" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  alert: (
    <>
      <path d="M10.3 4 2.6 17.6A2 2 0 0 0 4.3 20.6h15.4a2 2 0 0 0 1.7-3L13.7 4a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9.4v4M12 16.6h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.4M12 7.8h.01" />
    </>
  ),
  refresh: (
    <>
      <path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1" />
      <path d="M20.5 4.2v5h-5" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.6v2.2M12 19.2v2.2M4.4 4.4l1.6 1.6M18 18l1.6 1.6M2.6 12h2.2M19.2 12h2.2M4.4 19.6 6 18M18 6l1.6-1.6" />
    </>
  ),
  moon: <path d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6a8.6 8.6 0 1 0 11 11Z" />,
  monitor: (
    <>
      <rect x="2.6" y="4" width="18.8" height="13" rx="2.2" />
      <path d="M8.5 21h7M12 17v4" />
    </>
  ),
  home: (
    <>
      <path d="M3.2 10.6 12 3.2l8.8 7.4" />
      <path d="M5.6 9.4V20.4h12.8V9.4" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  external: (
    <>
      <path d="M14 4h6v6M20 4l-9 9" />
      <path d="M10 5.5H6.4A2.4 2.4 0 0 0 4 7.9v9.7A2.4 2.4 0 0 0 6.4 20h9.7a2.4 2.4 0 0 0 2.4-2.4V14" />
    </>
  ),
  mail: (
    <>
      <rect x="2.6" y="5.2" width="18.8" height="13.6" rx="2.4" />
      <path d="m3.4 7.4 8.6 5.6 8.6-5.6" />
    </>
  ),
  key: (
    <>
      <circle cx="7.4" cy="16.6" r="3.9" />
      <path d="m10.3 13.8 9.4-9.4M17 4.4l2.6 2.6M14.4 7l2.6 2.6" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 21h8M12 17.2V21" />
      <path d="M7 3.6h10v5.2a5 5 0 0 1-10 0V3.6Z" />
      <path d="M7 5.6H3.8v1.2A3.4 3.4 0 0 0 7.2 10.2M17 5.6h3.2v1.2a3.4 3.4 0 0 1-3.4 3.4" />
    </>
  ),
  flag: <path d="M5.4 21V3.2M5.4 4.2h9.2l-1.4 3.4 1.4 3.4H5.4" />,
  star: <path d="m12 3.2 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3.2Z" />,
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="13.4" rx="2.6" />
      <path d="M3 10.4h18" />
      <path d="M17.2 14.6h.01" strokeWidth="2.4" />
    </>
  ),
  scale: (
    <>
      <path d="M12 3v18M7.6 21h8.8M6 6.6 3 12.6h6L6 6.6ZM18 6.6l-3 6h6l-3-6Z" />
      <path d="M6 6.6 12 5l6 1.6" />
    </>
  ),
  swap: (
    <>
      <path d="M7 4.4v14.2m0 0-3-3m3 3 3-3" />
      <path d="M17 19.6V5.4m0 0-3 3m3-3 3 3" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.8" />
      <circle cx="12" cy="12" r="4.8" />
      <circle cx="12" cy="12" r="1.2" />
    </>
  ),
  inbox: (
    <>
      <path d="M3.6 13.4h4l1.4 2.8h6l1.4-2.8h4" />
      <path d="M3.6 13.4 6.4 4.2h11.2l2.8 9.2v5.2a2.2 2.2 0 0 1-2.2 2.2H5.8a2.2 2.2 0 0 1-2.2-2.2v-5.2Z" />
    </>
  ),
  github: (
    <path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.7 2.3 5.6 2.6 5.6 2.6a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4.2 9c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" />
  ),
  filter: <path d="M4 5.5h16l-6.5 7.6v4.4l-3 1.5v-5.9L4 5.5Z" />,
  grip: (
    <>
      <circle cx="9" cy="7" r="1.1" strokeWidth="2.4" />
      <circle cx="15" cy="7" r="1.1" strokeWidth="2.4" />
      <circle cx="9" cy="12" r="1.1" strokeWidth="2.4" />
      <circle cx="15" cy="12" r="1.1" strokeWidth="2.4" />
      <circle cx="9" cy="17" r="1.1" strokeWidth="2.4" />
      <circle cx="15" cy="17" r="1.1" strokeWidth="2.4" />
    </>
  )
};

export function Icon({
  name,
  size = 20,
  strokeWidth = 1.75,
  className,
  style,
  filled = false,
  'aria-hidden': ariaHidden = true
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: CSSProperties;
  filled?: boolean;
  'aria-hidden'?: boolean;
}) {
  const node = P[name];
  if (!node) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden={ariaHidden}
      focusable="false"
    >
      {node}
    </svg>
  );
}

export default Icon;
