import type { CSSProperties } from 'react'

/* The BillKlaro logo comes from the approved reference in the Figma prototype (see public/logo*.png).
   Height is driven by CSS (--logo-h) so each layout can size it; width follows the image's aspect ratio. */
const h = (size: number) => ({ ['--logo-h' as string]: `${size}px` }) as CSSProperties

export function Mark({ size = 36 }: { size?: number }) {
  return <img src="/logo-mark.png" alt="" width="71" height="62" className="logo__mark" style={h(size)} decoding="async" />
}

export function Logo({ size = 34, withKlari = false }: { size?: number; withKlari?: boolean }) {
  return (
    <span className="logo">
      <img src="/logo.png" alt="BillKlaro" width="311" height="63" className="logo__img" style={h(size)} decoding="async" />
      {withKlari && <span className="logo__with">with Klari</span>}
    </span>
  )
}

/**
 * Klari's mark: a chat bubble in the same slanted, rounded form as the BillKlaro bolt, holding a hand-built K
 * (stem + two strokes). Flat colour only. `inverse` is the white-on-green variant for use on green buttons.
 * Source of truth for the standalone file: public/klari-logo.svg.
 */
export function KlariMark({ size = 40, tone = 'solid' }: { size?: number; tone?: 'solid' | 'inverse' }) {
  const body = tone === 'solid' ? '#15803d' : '#ffffff'
  const k = tone === 'solid' ? '#ffffff' : '#15803d'
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="kmark">
      <g transform="translate(3.4 0) skewX(-9)">
        <rect x="6" y="4" width="35" height="31" rx="10" fill={body} />
        <path d="M12.600 31.500c.4 4.400-.4 8.200-2.600 11.600 5.300-.9 10.600-4.400 14.200-9.600z" fill={body} />
        <g fill="none" stroke={k} strokeWidth="4.200" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.200 12.800v14" />
          <path d="M17.600 20.400 29.600 12.300" />
          <path d="M22.200 17.900 30 26.800" />
        </g>
      </g>
    </svg>
  )
}

export function KlariAvatar({ size = 40 }: { size?: number }) {
  return <KlariMark size={size} />
}
