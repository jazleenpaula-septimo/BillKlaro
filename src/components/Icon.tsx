import type { ReactNode } from 'react'

const P = (d: string) => <path d={d} />

const ICONS: Record<string, ReactNode> = {
  bolt: P('M13 2 4 14h7l-1 8 9-12h-7z'),
  home: P('M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'),
  bill: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  chart: P('M5 20v-6M11 20V9M17 20V4M3 21h18'),
  question: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.100.9-1.100 1.700M12 16.500h.01" /></>,
  book: P('M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z'),
  sliders: P('M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4'),
  right: P('m9 6 6 6-6 6'),
  left: P('m15 6-6 6 6 6'),
  down: P('m6 9 6 6 6-6'),
  up: P('m18 15-6-6-6 6'),
  bell: P('M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.300 21a1.900 1.900 0 0 0 3.400 0'),
  tower: P('M12 2v3M7 22 12 5l5 17M8.700 15h6.600M7.800 19h8.400'),
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></>,
  layers: P('m12 2 10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5'),
  percent: <><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.500" /><circle cx="17" cy="17" r="2.500" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></>,
  check: P('m5 12 5 5 9-10'),
  checkCircle: <><circle cx="12" cy="12" r="9" /><path d="m8 12.500 3 3 5-6" /></>,
  x: P('M6 6l12 12M18 6 6 18'),
  send: P('M22 2 11 13M22 2l-7 20-4-9-9-4z'),
  upload: P('M12 16V4M7 9l5-5 5 5M4 20h16'),
  menu: P('M4 6h16M4 12h16M4 18h16'),
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  logout: P('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9'),
  copy: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></>,
  bookmark: P('M6 3h12v18l-6-4-6 4z'),
  trash: P('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
  search: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.300-4.300" /></>,
  arrowUp: P('M12 19V5M5 12l7-7 7 7'),
  arrowDown: P('M12 5v14M5 12l7 7 7-7'),
  edit: P('M12 20h9M16.500 3.500a2.100 2.100 0 0 1 3 3L7 19l-4 1 1-4z'),
  sort: P('M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4'),
  refresh: P('M21 12a9 9 0 1 1-3-6.700M21 4v5h-5'),
  wifiOff: P('M1 1l22 22M16.700 11.100A11 11 0 0 1 21 13.600M5 12.900A11 11 0 0 1 10.700 10M8.500 16.400a6 6 0 0 1 5.200-.9M12 20h.01'),
  alert: P('M10.300 3.900 1.800 18a2 2 0 0 0 1.700 3h17a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0zM12 9v4M12 17h.01'),
  external: P('M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'),
  eye: <><path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3 3l18 18M10.600 6.100A9.800 9.800 0 0 1 12 5c6.500 0 10 7 10 7a17 17 0 0 1-3.200 4M6.600 6.600C3.700 8.500 2 12 2 12s3.500 7 10 7a9.700 9.700 0 0 0 4.400-1" /><path d="M9.900 9.900a3 3 0 0 0 4.200 4.200" /></>,
  sparkle: P('M12 3l1.900 5.100L19 10l-5.100 1.900L12 17l-1.900-5.100L5 10l5.100-1.900zM19 16l.8 2.200L22 19l-2.200.8L19 22l-.8-2.200L16 19l2.200-.8z'),
  shield: P('M12 3 4 6v6c0 5 3.400 8.300 8 9 4.600-.7 8-4 8-9V6z'),
  plus: P('M12 5v14M5 12h14'),
  list: P('M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'),
  swap: P('M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7'),
}

export type IconId = keyof typeof ICONS | string

export function Icon({ name, size = 24, className, label }: { name: IconId; size?: number; className?: string; label?: string }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className={className}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false"
    >
      {ICONS[name] ?? ICONS.info}
    </svg>
  )
}
