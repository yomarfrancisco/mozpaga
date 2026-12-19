'use client'

import { useState, useRef, useEffect, type CSSProperties } from 'react'
import Link from 'next/link'

const LILAC = '#AB9FF2'
const CHARCOAL = '#18181B'
const LILAC_BG = '#F4F2FB'
const LILAC_GRADIENT_START = '#D6D0FA'
const LILAC_GRADIENT_END = '#C6BEF6'
const MUTED = '#5E5E66'
const BORDER = '#E6E3F0'

const DeskLamp = ({ className }: { className?: string }) => (
  <svg
    className={className}
    width="40"
    height="40"
    viewBox="0 0 48 48"
    fill={LILAC}
    aria-hidden="true"
    style={{ overflow: 'visible', flex: 'none' }}
  >
    <rect x="21" y="25" width="6" height="13" />
    <rect x="12" y="36" width="24" height="6.5" rx="3.25" />
    <g transform="rotate(-12 24 27)">
      <g className="mk-tilt">
        <path d="M18.5 7H29.5Q32 7 32.9 9.4L38.6 23.2Q40 27 36 27H12Q8 27 9.4 23.2L15.1 9.4Q16 7 18.5 7Z" />
        <g className="mk-look">
          <ellipse className="mk-eye" cx="21.6" cy="18.5" rx="2.2" ry="2.9" fill="#FFFFFF" />
          <ellipse className="mk-eye" cx="29.2" cy="18.5" rx="2.2" ry="2.9" fill="#FFFFFF" />
        </g>
      </g>
    </g>
  </svg>
)

const PillButton = ({
  href,
  children,
  variant = 'light',
}: {
  href: string
  children: React.ReactNode
  variant?: 'light' | 'dark'
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      minHeight: 44,
      padding: '0 18px',
      borderRadius: 22,
      background: variant === 'dark' ? CHARCOAL : LILAC_BG,
      color: variant === 'dark' ? '#fff' : CHARCOAL,
      fontSize: 14,
      fontWeight: 600,
      textDecoration: 'none',
    }}
  >
    {children}
  </a>
)

const NavPill = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a
    href={href}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      minHeight: 44,
      padding: '0 18px',
      borderRadius: 22,
      background: LILAC_BG,
      color: CHARCOAL,
      fontSize: 14,
      fontWeight: 600,
      textDecoration: 'none',
    }}
  >
    {children}
  </a>
)

const StatCard = ({ label, value }: { label: string; value: string }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
    <span style={{ fontSize: 14, fontWeight: 500, opacity: 0.7 }}>{label}</span>
    <span style={{ fontSize: 29, fontWeight: 600, letterSpacing: '-0.8px' }}>{value}</span>
  </div>
)

const SectionNumber = ({ num, label }: { num: string; label: string }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <span
      style={{ fontSize: 'clamp(64px, 10vw, 80px)', fontWeight: 600, letterSpacing: '-2px', lineHeight: 1, color: '#5B4BC4' }}
    >
      {num}
    </span>
    <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{label}</span>
  </div>
)

const SidebarStat = ({ label, value }: { label: string; value: string }) => (
  <div
    style={{
      borderTop: `1px solid ${BORDER}`,
      paddingTop: 10,
      display: 'flex',
      flexDirection: 'column',
      gap: 3,
    }}
  >
    <span style={{ fontSize: 12, color: '#6E6E76' }}>{label}</span>
    <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: 0, lineHeight: 1.25 }}>{value}</span>
  </div>
)

const SidebarStatLarge = ({ label, value }: { label: string; value: string }) => (
  <div
    style={{
      borderTop: `1px solid ${BORDER}`,
      paddingTop: 10,
      display: 'flex',
      flexDirection: 'column',
      gap: 3,
    }}
  >
    <span style={{ fontSize: 12, color: '#6E6E76' }}>{label}</span>
    <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.5px', lineHeight: 1.25 }}>{value}</span>
  </div>
)

const NumberedPoint = ({ num, children }: { num: number; children: React.ReactNode }) => (
  <div style={{ display: 'flex', gap: 14, alignItems: 'baseline' }}>
    <span
      style={{
        width: 26,
        height: 26,
        borderRadius: '50%',
        background: CHARCOAL,
        color: '#fff',
        fontSize: 13,
        fontWeight: 600,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flex: 'none',
      }}
    >
      {num}
    </span>
    <span style={{ fontSize: 16, lineHeight: 1.55, textWrap: 'pretty' } as CSSProperties}>{children}</span>
  </div>
)

const ShortAnswerCard = ({
  href,
  title,
  description,
}: {
  href: string
  title: string
  description: React.ReactNode
}) => (
  <a
    href={href}
    style={{
      background: LILAC_BG,
      borderRadius: 24,
      padding: '18px 22px',
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      textDecoration: 'none',
      color: CHARCOAL,
    }}
  >
    <span style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.3, letterSpacing: '-0.3px' }}>{title}</span>
    <span style={{ fontSize: 15, lineHeight: 1.6, color: MUTED, textWrap: 'pretty' } as CSSProperties}>
      {description}
    </span>
  </a>
)

const HighlightBox = ({ children }: { children: React.ReactNode }) => (
  <div
    style={{
      background: `linear-gradient(160deg, ${LILAC_GRADIENT_START} 0%, ${LILAC_GRADIENT_END} 100%)`,
      boxShadow: '0 12px 26px rgba(91,75,196,.14), inset 0 1px 0 rgba(255,255,255,.5)',
      borderRadius: 24,
      padding: '16px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
    }}
  >
    {children}
  </div>
)

const ToolBox = ({ children }: { children: React.ReactNode }) => (
  <div
    style={{
      background: LILAC_BG,
      borderRadius: 28,
      padding: 'clamp(16px, 4vw, 24px)',
      display: 'flex',
      flexDirection: 'column',
      gap: 18,
    }}
  >
    {children}
  </div>
)

const ToolHeader = ({
  label,
  title,
  description,
}: {
  label: string
  title: string
  description?: string
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <span
      style={{
        fontSize: 13,
        fontWeight: 600,
        letterSpacing: '1.2px',
        textTransform: 'uppercase',
        color: '#5B4BC4',
      }}
    >
      {label}
    </span>
    <span style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.2px' }}>{title}</span>
    {description && <span style={{ fontSize: 13, color: MUTED }}>{description}</span>}
  </div>
)

const SliderControl = ({
  id,
  label,
  value,
  displayValue,
  min,
  max,
  step,
  onChange,
}: {
  id: string
  label: string
  value: number
  displayValue: string
  min: number
  max: number
  step: number
  onChange: (v: number) => void
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 14 }}>
      <label htmlFor={id} style={{ fontWeight: 500, color: MUTED }}>
        {label}
      </label>
      <span style={{ fontSize: 18, fontWeight: 600 }}>{displayValue}</span>
    </div>
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      style={{ width: '100%', height: 44, margin: 0, accentColor: '#5B4BC4' }}
    />
  </div>
)

const ToggleButton = ({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      minHeight: 44,
      padding: '0 18px',
      border: 0,
      borderRadius: 22,
      background: active ? CHARCOAL : '#fff',
      color: active ? '#fff' : CHARCOAL,
      font: 'inherit',
      fontSize: 14,
      fontWeight: 600,
      cursor: 'pointer',
    }}
  >
    {label}
  </button>
)

const ToggleButtonAlt = ({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      minHeight: 44,
      padding: '0 18px',
      border: 0,
      borderRadius: 22,
      background: active ? CHARCOAL : LILAC_BG,
      color: active ? '#fff' : CHARCOAL,
      font: 'inherit',
      fontSize: 14,
      fontWeight: 600,
      cursor: 'pointer',
      flex: '1 1 auto',
    }}
  >
    {label}
  </button>
)

const ResultCard = ({
  label,
  value,
  highlight = false,
}: {
  label: string
  value: string
  highlight?: boolean
}) => (
  <div
    style={{
      background: highlight
        ? `linear-gradient(160deg, ${LILAC_GRADIENT_START} 0%, ${LILAC_GRADIENT_END} 100%)`
        : '#fff',
      boxShadow: highlight ? '0 12px 26px rgba(91,75,196,.14), inset 0 1px 0 rgba(255,255,255,.5)' : 'none',
      borderRadius: 24,
      padding: '16px 18px',
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      minWidth: 0,
    }}
  >
    <span style={{ fontSize: 13, fontWeight: 500, opacity: 0.7 }}>{label}</span>
    <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.7px' }}>{value}</span>
  </div>
)

const InfoCard = ({ title, description }: { title: string; description: string }) => (
  <div
    style={{
      background: '#fff',
      borderRadius: 24,
      padding: '16px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
    }}
  >
    <span style={{ fontSize: 13, fontWeight: 500, color: MUTED }}>{title}</span>
    <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{description}</span>
  </div>
)

const InfoCardWithNote = ({
  label,
  title,
  note,
}: {
  label: string
  title: string
  note: string
}) => (
  <div
    style={{
      background: '#fff',
      borderRadius: 24,
      padding: '16px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
    }}
  >
    <span style={{ fontSize: 13, fontWeight: 500, color: MUTED }}>{label}</span>
    <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{title}</span>
    <span style={{ fontSize: 15, lineHeight: 1.55, color: MUTED }}>{note}</span>
  </div>
)

const Table = ({ children }: { children: React.ReactNode }) => (
  <div style={{ overflowX: 'auto' }}>
    <table className="o" style={{ width: '100%', minWidth: 326 }}>
      {children}
    </table>
  </div>
)

const tableStyles = `
.o { border-collapse: separate; border-spacing: 0; font-size: 14px; }
.o th, .o td { padding: 10px 0; border-bottom: 1px solid #E6E3F0; text-align: left; vertical-align: top; }
.o thead th { font-size: 12px; font-weight: 600; color: #5E5E66; border-bottom: 1.5px solid #18181B; }
.o tbody tr:last-child td, .o tbody tr:last-child th { border-bottom: 1.5px solid #18181B; }
.o tfoot td, .o tfoot th { border-bottom: 0; font-weight: 600; }
`

const lampStyles = `
.mk * { transform-box: fill-box; }
.mk-tilt { transform-origin: 50% 100%; animation: mk-tilt 3.2s cubic-bezier(.5,0,.3,1.4) infinite alternate; }
.mk-look { animation: mk-look 3.2s cubic-bezier(.5,0,.3,1.4) infinite alternate; }
.mk-eye { transform-origin: center; animation: mk-blink 4s ease-in-out infinite; }
@keyframes mk-tilt { 0%, 30% { transform: rotate(-8deg); } 70%, 100% { transform: rotate(8deg); } }
@keyframes mk-look { 0%, 30% { transform: translateX(-1.4px); } 70%, 100% { transform: translateX(1.4px); } }
@keyframes mk-blink { 0%, 44%, 50%, 56%, 62%, 100% { transform: scaleY(1); } 47%, 59% { transform: scaleY(.12); } }
@media (prefers-reduced-motion: reduce) { .mk-tilt, .mk-look, .mk-eye { animation: none; } }
`

const mapStyles = `
.map-m { display: none; }
@media (max-width: 720px) { .map-d { display: none; } .map-m { display: block; } }
`

const pageStyles = `
html { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
section { scroll-margin-top: 100px; }

/* Fixed header */
.yzi-fixed-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

/* Hero video responsive switching */
.yzi-hero-video-desktop { display: block; }
.yzi-hero-video-mobile { display: none; }
.yzi-hero-poster { display: none; }
@media (max-width: 720px) {
  .yzi-hero-video-desktop { display: none; }
  .yzi-hero-video-mobile { display: block; }
  .yzi-hero-poster { background-image: url(/assets/yzi-hero-mobile-poster.jpg) !important; }
}

/* Reduced motion: hide video, show poster */
@media (prefers-reduced-motion: reduce) {
  .yzi-hero-video-desktop,
  .yzi-hero-video-mobile { display: none !important; }
  .yzi-hero-poster { display: block !important; }
}
`

function formatUSD(v: number): string {
  const a = Math.abs(v)
  const sg = v < 0 ? '−' : ''
  if (a >= 1e6) return sg + 'US$' + parseFloat((a / 1e6).toFixed(3)) + 'm'
  if (a >= 1e3) return sg + 'US$' + parseFloat((a / 1e3).toFixed(1)) + 'k'
  return sg + 'US$' + Math.round(a)
}

function formatNum(v: number): string {
  return Math.round(v).toLocaleString('en-US')
}

function formatNeg(v: number): string {
  return v === 0 ? '—' : '(' + formatNum(v) + ')'
}

const CorridorMap = ({
  activeMarket,
  onSelectMarket,
}: {
  activeMarket: string
  onSelectMarket: (market: string) => void
}) => {
  const mapRef = useRef<HTMLDivElement>(null)
  const scrolledRef = useRef(false)

  useEffect(() => {
    if (mapRef.current && !scrolledRef.current) {
      scrolledRef.current = true
      mapRef.current.scrollLeft = Math.max(0, (666 - mapRef.current.clientWidth) * 0.8)
    }
  }, [])

  const dim = (k: string) => (activeMarket === k ? 1 : 0.25)

  return (
    <div
      ref={mapRef}
      style={{
        overflowX: 'auto',
        borderRadius: 20,
        background: '#1a1a2e',
      }}
    >
      <svg
        className="map-d"
        viewBox="0 0 666 400"
        style={{ display: 'block', width: 666, height: 400 }}
      >
        <rect fill="#1a1a2e" width="666" height="400" />
        <g transform="translate(50, 20)">
          <text x="0" y="30" fill="#fff" fontSize="20" fontWeight="600">
            Settlement corridors
          </text>
          <g transform="translate(0, 60)">
            <g opacity={dim('MZ')} style={{ cursor: 'pointer' }} onClick={() => onSelectMarket('MZ')}>
              <rect x="0" y="0" width="120" height="80" rx="12" fill={LILAC} />
              <text x="60" y="35" fill="#fff" fontSize="14" fontWeight="600" textAnchor="middle">
                Mozambique
              </text>
              <text x="60" y="55" fill="#fff" fontSize="11" opacity="0.8" textAnchor="middle">
                Live
              </text>
            </g>
            <g opacity={dim('MW')} style={{ cursor: 'pointer' }} onClick={() => onSelectMarket('MW')}>
              <rect x="140" y="0" width="120" height="80" rx="12" fill="#6B5B95" />
              <text x="200" y="35" fill="#fff" fontSize="14" fontWeight="600" textAnchor="middle">
                Malawi
              </text>
              <text x="200" y="55" fill="#fff" fontSize="11" opacity="0.8" textAnchor="middle">
                Pilot planned
              </text>
            </g>
            <g opacity={dim('ZW')} style={{ cursor: 'pointer' }} onClick={() => onSelectMarket('ZW')}>
              <rect x="280" y="0" width="120" height="80" rx="12" fill="#5D5D5D" />
              <text x="340" y="35" fill="#fff" fontSize="14" fontWeight="600" textAnchor="middle">
                Zimbabwe
              </text>
              <text x="340" y="55" fill="#fff" fontSize="11" opacity="0.8" textAnchor="middle">
                Candidate
              </text>
            </g>
            <g opacity={dim('AO')} style={{ cursor: 'pointer' }} onClick={() => onSelectMarket('AO')}>
              <rect x="420" y="0" width="120" height="80" rx="12" fill="#5D5D5D" />
              <text x="480" y="35" fill="#fff" fontSize="14" fontWeight="600" textAnchor="middle">
                Angola
              </text>
              <text x="480" y="55" fill="#fff" fontSize="11" opacity="0.8" textAnchor="middle">
                Candidate
              </text>
            </g>
          </g>
          <g transform="translate(0, 180)">
            <rect x="0" y="0" width="560" height="120" rx="16" fill="#2d2d44" />
            <text x="20" y="30" fill="#fff" fontSize="14" fontWeight="600">
              South Africa
            </text>
            <text x="20" y="50" fill="#fff" fontSize="12" opacity="0.7">
              Settlement destination
            </text>
            <line
              x1="60"
              y1="-40"
              x2="60"
              y2="0"
              stroke={LILAC}
              strokeWidth="2"
              strokeDasharray="4"
              opacity={dim('MZ')}
            />
            <line
              x1="200"
              y1="-40"
              x2="200"
              y2="0"
              stroke="#6B5B95"
              strokeWidth="2"
              strokeDasharray="4"
              opacity={dim('MW')}
            />
            <line
              x1="340"
              y1="-40"
              x2="340"
              y2="0"
              stroke="#5D5D5D"
              strokeWidth="2"
              strokeDasharray="4"
              opacity={dim('ZW')}
            />
            <line
              x1="480"
              y1="-40"
              x2="480"
              y2="0"
              stroke="#5D5D5D"
              strokeWidth="2"
              strokeDasharray="4"
              opacity={dim('AO')}
            />
          </g>
        </g>
      </svg>
      <svg
        className="map-m"
        viewBox="0 0 320 350"
        style={{ display: 'block', width: 320, height: 350 }}
      >
        <rect fill="#1a1a2e" width="320" height="350" />
        <g transform="translate(20, 20)">
          <text x="0" y="20" fill="#fff" fontSize="16" fontWeight="600">
            Settlement corridors
          </text>
          <g transform="translate(0, 40)">
            <g opacity={dim('MZ')} style={{ cursor: 'pointer' }} onClick={() => onSelectMarket('MZ')}>
              <rect x="0" y="0" width="135" height="50" rx="10" fill={LILAC} />
              <text x="68" y="30" fill="#fff" fontSize="12" fontWeight="600" textAnchor="middle">
                Mozambique · Live
              </text>
            </g>
            <g opacity={dim('MW')} style={{ cursor: 'pointer' }} onClick={() => onSelectMarket('MW')}>
              <rect x="145" y="0" width="135" height="50" rx="10" fill="#6B5B95" />
              <text x="212" y="30" fill="#fff" fontSize="12" fontWeight="600" textAnchor="middle">
                Malawi · Pilot
              </text>
            </g>
            <g opacity={dim('ZW')} style={{ cursor: 'pointer' }} onClick={() => onSelectMarket('ZW')}>
              <rect x="0" y="60" width="135" height="50" rx="10" fill="#5D5D5D" />
              <text x="68" y="90" fill="#fff" fontSize="12" fontWeight="600" textAnchor="middle">
                Zimbabwe
              </text>
            </g>
            <g opacity={dim('AO')} style={{ cursor: 'pointer' }} onClick={() => onSelectMarket('AO')}>
              <rect x="145" y="60" width="135" height="50" rx="10" fill="#5D5D5D" />
              <text x="212" y="90" fill="#fff" fontSize="12" fontWeight="600" textAnchor="middle">
                Angola
              </text>
            </g>
          </g>
          <g transform="translate(0, 180)">
            <rect x="0" y="0" width="280" height="80" rx="12" fill="#2d2d44" />
            <text x="140" y="35" fill="#fff" fontSize="14" fontWeight="600" textAnchor="middle">
              South Africa
            </text>
            <text x="140" y="55" fill="#fff" fontSize="11" opacity="0.7" textAnchor="middle">
              Settlement destination
            </text>
          </g>
        </g>
      </svg>
    </div>
  )
}

const marketInfo: Record<string, [string, string, string]> = {
  MZ: ['Mozambique', 'Live', 'Bank-approved commitment linked to customs'],
  MW: ['Malawi', 'Pilot planned', 'Bank-transfer checks announced at clearance'],
  ZW: ['Zimbabwe', 'Candidate', 'Payments abroad through Authorised Dealers'],
  AO: ['Angola', 'Candidate', 'Banks release customs documents after checks'],
}

const stageInfo: [string, string, string][] = [
  ['Before rate lock', 'The operator', 'It pre-funds in meticais.'],
  [
    'Mozambique leg, 6–9 hours',
    'The issuing bank',
    'It holds the exposure under its binding conversion commitment.',
  ],
  [
    'South African leg, 6–9 hours',
    'The settlement bank',
    'It completes delivery. USDC is deployed only against receiving-bank confirmation of completed conversion.',
  ],
]

export default function YziPage() {
  const [floatVal, setFloatVal] = useState(200)
  const [rotVal, setRotVal] = useState(50)
  const [propVal, setPropVal] = useState(80)
  const [feeVal, setFeeVal] = useState(3)
  const [opex, setOpex] = useState(120)
  const [bank, setBank] = useState(2)
  const [stage, setStage] = useState(0)
  const [market, setMarket] = useState('MZ')

  const volQ = floatVal * 1000 * rotVal
  const pv = propVal * 1000
  const ev = 100000 - pv
  const em = ev * 0.08
  const ep = em * 0.4
  const keep = 8000 - ep

  const be = bank + (opex * 1000) / 40e6 * 100
  const profit = (40e6 * (feeVal - bank)) / 100 - opex * 1000

  const presetToday = () => {
    setFloatVal(10)
    setRotVal(110)
  }
  const presetTarget = () => {
    setFloatVal(200)
    setRotVal(50)
  }

  return (
    <>
      <style>{tableStyles}</style>
      <style>{lampStyles}</style>
      <style>{mapStyles}</style>
      <style>{pageStyles}</style>
      <main
        style={{
          fontFamily: "'DM Sans', system-ui, sans-serif",
          color: CHARCOAL,
          background: '#fff',
          fontVariantNumeric: 'tabular-nums',
          height: '100vh',
          overflowY: 'auto',
          overflowX: 'hidden',
        }}
      >
        {/* Fixed Header */}
        <header
          className="yzi-fixed-header"
          style={{
            padding: '16px clamp(16px, 4vw, 40px)',
          }}
        >
          <div
            style={{
              maxWidth: 1040,
              margin: '0 auto',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <Link
              href="https://www.mozpaga.xyz"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                textDecoration: 'none',
                color: CHARCOAL,
                minHeight: 44,
              }}
            >
              <DeskLamp className="mk" />
              <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: 0.2 }}>PAGA</span>
            </Link>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <PillButton href="https://drive.google.com/drive/folders/1sJPX6tmiJZB3CUZrHYrEpYGnNoVeTYOs?usp=sharing">
                License
              </PillButton>
              <PillButton href="https://youtu.be/VIQCU-PNngA" variant="dark">
                Demo
              </PillButton>
            </div>
          </div>
        </header>

        {/* Content */}
        <div
          style={{
            maxWidth: 1040,
            margin: '0 auto',
            boxSizing: 'border-box',
            padding: '100px clamp(16px, 4vw, 40px) 64px',
            display: 'flex',
            flexDirection: 'column',
            gap: 40,
          }}
        >

          {/* Hero */}
          <div
            className="yzi-hero"
            style={{
              position: 'relative',
              borderRadius: 28,
              overflow: 'hidden',
              minHeight: 'clamp(560px, 60vw, 600px)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
            }}
          >
            {/* Video background - desktop */}
            <video
              className="yzi-hero-video-desktop"
              autoPlay
              loop
              muted
              playsInline
              poster="/assets/yzi-hero-desktop-poster.jpg"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                zIndex: 0,
              }}
            >
              <source src="/assets/yzi-hero-desktop.mp4" type="video/mp4" />
            </video>
            {/* Video background - mobile */}
            <video
              className="yzi-hero-video-mobile"
              autoPlay
              loop
              muted
              playsInline
              poster="/assets/yzi-hero-mobile-poster.jpg"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                zIndex: 0,
              }}
            >
              <source src="/assets/yzi-hero-mobile.mp4" type="video/mp4" />
            </video>
            {/* Poster fallback for reduced motion */}
            <div
              className="yzi-hero-poster"
              style={{
                position: 'absolute',
                inset: 0,
                backgroundImage: 'url(/assets/yzi-hero-desktop-poster.jpg)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                zIndex: 0,
              }}
            />
            {/* Dark tint overlay */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, rgba(14,12,10,.55) 0%, rgba(14,12,10,.45) 40%, rgba(14,12,10,.85) 100%)',
                zIndex: 1,
              }}
            />
            {/* Text content */}
            <div
              style={{
                position: 'relative',
                padding: 'clamp(24px, 5vw, 48px)',
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
                color: '#fff',
                zIndex: 2,
              }}
            >
              <h1
                style={{
                  fontSize: 'clamp(34px, 6vw, 60px)',
                  lineHeight: 1.04,
                  fontWeight: 600,
                  letterSpacing: '-0.03em',
                  maxWidth: 760,
                  textWrap: 'balance',
                  margin: 0,
                } as CSSProperties}
              >
                Response to the EASY Residency
              </h1>
              <p
                style={{
                  fontSize: 19,
                  lineHeight: 1.5,
                  maxWidth: 600,
                  opacity: 0.9,
                  textWrap: 'pretty',
                  margin: 0,
                } as CSSProperties}
              >
                Ownership, capital efficiency, and scale
              </p>
              {/* Flag cascade */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  marginTop: 6,
                }}
              >
                {/* Mozambique - solid */}
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    border: '2px solid rgba(255,255,255,0.9)',
                    overflow: 'hidden',
                    position: 'relative',
                    zIndex: 5,
                    background: '#fff',
                  }}
                >
                  <img
                    src="/assets/flags/mz.png"
                    alt="Mozambique"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
                {/* South Africa - solid */}
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    border: '2px solid rgba(255,255,255,0.9)',
                    overflow: 'hidden',
                    position: 'relative',
                    marginLeft: -10,
                    zIndex: 4,
                    background: '#fff',
                  }}
                >
                  <img
                    src="/assets/flags/za.png"
                    alt="South Africa"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
                {/* Malawi - fading */}
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    border: '2px solid rgba(255,255,255,0.7)',
                    overflow: 'hidden',
                    position: 'relative',
                    marginLeft: -10,
                    zIndex: 3,
                    background: '#fff',
                    opacity: 0.7,
                  }}
                >
                  <img
                    src="/assets/flags/mw.png"
                    alt="Malawi"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
                {/* Zimbabwe - more faded */}
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    border: '2px solid rgba(255,255,255,0.5)',
                    overflow: 'hidden',
                    position: 'relative',
                    marginLeft: -10,
                    zIndex: 2,
                    background: '#fff',
                    opacity: 0.5,
                  }}
                >
                  <img
                    src="/assets/flags/zw.png"
                    alt="Zimbabwe"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
                {/* Angola - most faded */}
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    border: '2px solid rgba(255,255,255,0.3)',
                    overflow: 'hidden',
                    position: 'relative',
                    marginLeft: -10,
                    zIndex: 1,
                    background: '#fff',
                    opacity: 0.3,
                  }}
                >
                  <img
                    src="/assets/flags/ao.png"
                    alt="Angola"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav aria-label="Sections" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <NavPill href="#summary">Summary</NavPill>
            <NavPill href="#ownership">Ownership</NavPill>
            <NavPill href="#lessons">Lessons learned</NavPill>
            <NavPill href="#capital">Capital efficiency</NavPill>
            <NavPill href="#fees">Fee compression</NavPill>
            <NavPill href="#transfer">Transferability</NavPill>
          </nav>

          {/* Section: Summary */}
          <section
            id="summary"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '24px 48px',
              borderTop: `1px solid ${BORDER}`,
              paddingTop: 40,
            }}
          >
            <div
              style={{
                flex: '1 1 180px',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <SectionNumber num="01" label="Summary" />
              <div
                style={{
                  borderTop: `1px solid ${BORDER}`,
                  paddingTop: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                }}
              >
                <span style={{ fontSize: 12, color: '#6E6E76' }}>Supporting documents</span>
                <a
                  href="https://drive.google.com/drive/folders/1fFuCeXimDqU645b8JfroxY2Upt_CxMYj?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: 15, fontWeight: 600, letterSpacing: 0, lineHeight: 1.25, color: '#5B4BC4', textDecoration: 'none' }}
                >
                  Data room ↗
                </a>
              </div>
            </div>
            <div
              style={{
                flex: '999 1 480px',
                minWidth: 0,
                maxWidth: 700,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <h2
                style={{
                  fontSize: 30,
                  lineHeight: 1.15,
                  fontWeight: 600,
                  letterSpacing: '-0.8px',
                  textWrap: 'balance',
                  margin: 0,
                } as CSSProperties}
              >
                Three short answers
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <ShortAnswerCard
                  href="#ownership"
                  title="PAGA is independent."
                  description={<>It is a new, separate company, and no previous investors hold rights in it. NASASA Network Agency holds FSP 52815, and we operate as its <b style={{ fontWeight: 600 }}>juristic representative</b> under an exclusive five-year sponsorship arrangement.</>}
                />
                <ShortAnswerCard
                  href="#capital"
                  title="Capital velocity sets capacity, not capital size."
                  description="A US$200k float needs 50 rotations a quarter to settle US$10m. External USDC lets us accept additional payments; providers share only the margin attributable to their capital."
                />
                <ShortAnswerCard
                  href="#fees"
                  title="PAGA breaks even just below a 2.5% fee."
                  description="At the target volume, a 3% fee produces US$650k of annual operating profit before tax and risk provisions. The routing engine transfers to new corridors once bank allocation binds."
                />
              </div>
            </div>
          </section>

          {/* Section: Ownership and licensing */}
          <section
            id="ownership"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '24px 48px',
              borderTop: `1px solid ${BORDER}`,
              paddingTop: 40,
            }}
          >
            <div
              style={{
                flex: '1 1 180px',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <SectionNumber num="02" label="Ownership and licensing" />
              <div
                style={{
                  borderTop: `1px solid ${BORDER}`,
                  paddingTop: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                }}
              >
                <span style={{ fontSize: 12, color: '#6E6E76' }}>Licence and sponsorship</span>
                <a
                  href="https://drive.google.com/drive/folders/1sJPX6tmiJZB3CUZrHYrEpYGnNoVeTYOs?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: 15, fontWeight: 600, letterSpacing: 0, lineHeight: 1.25, color: '#5B4BC4', textDecoration: 'none' }}
                >
                  FSP 52815 ↗
                </a>
              </div>
            </div>
            <div
              style={{
                flex: '999 1 480px',
                minWidth: 0,
                maxWidth: 700,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <h2
                style={{
                  fontSize: 30,
                  lineHeight: 1.15,
                  fontWeight: 600,
                  letterSpacing: '-0.8px',
                  textWrap: 'balance',
                  margin: 0,
                } as CSSProperties}
              >
                PAGA is a new, independent company
              </h2>
              <HighlightBox>
                <span style={{ fontSize: 13, fontWeight: 500, opacity: 0.7 }}>Short answer</span>
                <span
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    lineHeight: 1.35,
                    letterSpacing: '-0.2px',
                    textWrap: 'pretty',
                  } as CSSProperties}
                >
                  No previous investors hold equity, contractual rights or claims against PAGA.
                </span>
              </HighlightBox>
              <h3
                style={{
                  fontSize: 20,
                  lineHeight: 1.25,
                  fontWeight: 600,
                  letterSpacing: '-0.3px',
                  paddingTop: 10,
                  margin: 0,
                }}
              >
                Ownership
              </h3>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                PAGA operates through Econometrica (Pty) Ltd (2026/785154/07), a new company owned 80% by
                Ygor Francisco and 20% by Omar Nazir, registered in South Africa on 1 August 2026 and
                headquartered in Midrand.
              </p>
              <h3
                style={{
                  fontSize: 20,
                  lineHeight: 1.25,
                  fontWeight: 600,
                  letterSpacing: '-0.3px',
                  paddingTop: 10,
                  margin: 0,
                }}
              >
                Licensing
              </h3>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                NASASA Network Agency holds FSP 52815. Econometrica operates as its juristic
                representative under an exclusive five-year arrangement, with renewal and termination
                provisions.
              </p>
            </div>
          </section>

          {/* Section: What GoBankless taught us */}
          <section
            id="lessons"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '24px 48px',
              borderTop: `1px solid ${BORDER}`,
              paddingTop: 40,
            }}
          >
            <div
              style={{
                flex: '1 1 180px',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>
                  What GoBankless taught us
                </span>
              </div>
              <div
                style={{
                  borderTop: `1px solid ${BORDER}`,
                  paddingTop: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                }}
              >
                <span style={{ fontSize: 12, color: '#6E6E76' }}>Technical paper</span>
                <a
                  href="https://zenodo.org/records/24773733"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: 15, fontWeight: 600, letterSpacing: 0, lineHeight: 1.25, color: '#5B4BC4', textDecoration: 'none' }}
                >
                  Settlement Under Hidden Liquidity ↗
                </a>
              </div>
            </div>
            <div
              style={{
                flex: '999 1 480px',
                minWidth: 0,
                maxWidth: 700,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <h2
                style={{
                  fontSize: 30,
                  lineHeight: 1.15,
                  fontWeight: 600,
                  letterSpacing: '-0.8px',
                  textWrap: 'balance',
                  margin: 0,
                } as CSSProperties}
              >
                Stablecoins solved transfer. The constraint was settlement.
              </h2>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: MUTED, margin: 0 } as CSSProperties}>
                Moving stablecoins was the easy part. We served retail customers using USDC and relied on
                fiat partners to complete settlement. Three lessons shaped PAGA.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <NumberedPoint num={1}>
                  <b style={{ fontWeight: 600 }}>Settlement is the constraint.</b> As payment sizes grew,
                  the banking system repeatedly struggled to deliver. Fast crypto-to-fiat partners
                  disappeared. Offramps rationed liquidity or shut down without notice.
                </NumberedPoint>
                <NumberedPoint num={2}>
                  <b style={{ fontWeight: 600 }}>If we needed it done, we had to do it ourselves.</b>{' '}
                  External settlement partners couldn&apos;t deliver at our speed, volume or reliability
                  requirements, so we built internal capacity.
                </NumberedPoint>
                <NumberedPoint num={3}>
                  <b style={{ fontWeight: 600 }}>Retail UX is expensive.</b> High user-acquisition cost,
                  low transaction values and deep competition from mobile money made retail uneconomic.
                  Operators pay more, retain better and need less support.
                </NumberedPoint>
              </div>
            </div>
          </section>

          {/* Section: Capital efficiency */}
          <section
            id="capital"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '24px 48px',
              borderTop: `1px solid ${BORDER}`,
              paddingTop: 40,
            }}
          >
            <div
              style={{
                flex: '1 1 180px',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <SectionNumber num="03" label="Capital efficiency" />
              <SidebarStatLarge label="For US$10m a quarter" value="50 rotations" />
            </div>
            <div
              style={{
                flex: '999 1 480px',
                minWidth: 0,
                maxWidth: 700,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <h2
                style={{
                  fontSize: 30,
                  lineHeight: 1.15,
                  fontWeight: 600,
                  letterSpacing: '-0.8px',
                  textWrap: 'balance',
                  margin: 0,
                } as CSSProperties}
              >
                Float binds first, then bank allocation
              </h2>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: MUTED, margin: 0 } as CSSProperties}>
                Demand does not bind: our five operators routinely request larger payments than we accept.
                Movitel, Mozambique&apos;s largest mobile operator with 11.7 million subscribers and already a
                customer, has asked us to provide wholesale settlement from 2027. Reference: Francisco
                Chate, Executive Director; contact details on request.
              </p>

              <h3
                style={{
                  fontSize: 20,
                  lineHeight: 1.25,
                  fontWeight: 600,
                  letterSpacing: '-0.3px',
                  paddingTop: 10,
                  margin: 0,
                }}
              >
                Capital velocity sets capacity
              </h3>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                A US$200k float needs 50 rotations a quarter to settle US$10m. Our immediate objective is
                US$10m quarterly and ten paying operators. At sufficient bank allocation, we can achieve
                both without external USDC.
              </p>

              {/* Float × Rotations Tool */}
              <ToolBox>
                <ToolHeader
                  label="Try it"
                  title="Float × rotations = settlement capacity"
                  description="Quarterly volume is the float multiplied by how many times it turns. A quarter is taken as 2,160 hours."
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <ToggleButton label="Today · ~US$10k × ~110" active={false} onClick={presetToday} />
                  <ToggleButton label="Target · US$200k × 50" active={false} onClick={presetTarget} />
                </div>
                <SliderControl
                  id="float"
                  label="Working float"
                  value={floatVal}
                  displayValue={`US$${floatVal}k`}
                  min={10}
                  max={500}
                  step={10}
                  onChange={setFloatVal}
                />
                <SliderControl
                  id="rot"
                  label="Rotations a quarter"
                  value={rotVal}
                  displayValue={String(rotVal)}
                  min={10}
                  max={120}
                  step={5}
                  onChange={setRotVal}
                />
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: 12,
                  }}
                >
                  <ResultCard label="Quarterly volume" value={formatUSD(volQ)} highlight />
                  <ResultCard label="Annualised" value={formatUSD(volQ * 4)} />
                  <ResultCard label="Time per rotation" value={`~${Math.round(2160 / rotVal)} hours`} />
                </div>
              </ToolBox>

              <h3
                style={{
                  fontSize: 20,
                  lineHeight: 1.25,
                  fontWeight: 600,
                  letterSpacing: '-0.3px',
                  paddingTop: 10,
                  margin: 0,
                }}
              >
                Where USDC fits
              </h3>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                External capital allows us to accept additional payments beyond what our own balance sheet
                can prudently support. Consider a US$100k settlement cycle that banks can execute in full,
                where our proprietary capacity covers US$80k.
              </p>

              {/* US$100k Settlement Cycle Tool */}
              <ToolBox>
                <ToolHeader
                  label="Try it"
                  title="One US$100k settlement cycle"
                  description="Move the slider to change how much of the cycle our own capital covers. The document's example is US$80,000."
                />
                <SliderControl
                  id="prop"
                  label="Proprietary capacity"
                  value={propVal}
                  displayValue={`US$${formatNum(pv)}`}
                  min={0}
                  max={100}
                  step={5}
                  onChange={setPropVal}
                />
                <Table>
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: '52%' }}>
                        US$
                      </th>
                      <th scope="col" style={{ width: '24%', textAlign: 'right' }}>
                        Proprietary
                      </th>
                      <th scope="col" style={{ width: '24%', textAlign: 'right' }}>
                        External USDC
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>
                        Delivered volume
                      </th>
                      <td style={{ textAlign: 'right' }}>{formatNum(pv)}</td>
                      <td style={{ textAlign: 'right' }}>{formatNum(ev)}</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>
                        Revenue (10%)
                      </th>
                      <td style={{ textAlign: 'right' }}>{formatNum(pv * 0.1)}</td>
                      <td style={{ textAlign: 'right' }}>{formatNum(ev * 0.1)}</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>
                        Bank costs (2%)
                      </th>
                      <td style={{ textAlign: 'right' }}>{formatNeg(pv * 0.02)}</td>
                      <td style={{ textAlign: 'right' }}>{formatNeg(ev * 0.02)}</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>
                        Provider share (40% of attributable margin)
                      </th>
                      <td style={{ textAlign: 'right' }}>—</td>
                      <td style={{ textAlign: 'right' }}>{formatNeg(ep)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">PAGA contribution</th>
                      <td style={{ textAlign: 'right' }}>{formatNum(pv * 0.08)}</td>
                      <td style={{ textAlign: 'right' }}>{formatNum(em - ep)}</td>
                    </tr>
                  </tfoot>
                </Table>
                <HighlightBox>
                  <span style={{ fontSize: 13, fontWeight: 500, opacity: 0.7 }}>Result</span>
                  <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>
                    PAGA retains US${formatNum(keep)} of the US$8,000 margin, or{' '}
                    {parseFloat((keep / 80).toFixed(1))}%.
                  </span>
                </HighlightBox>
              </ToolBox>

              {/* Metical Exposure Tool */}
              <ToolBox>
                <ToolHeader
                  label="Try it"
                  title="Who holds the metical exposure, and for how long"
                  description="Vault providers enter only after confirmed conversion."
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 500, color: MUTED }}>Stage of the payment</span>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 4,
                      background: '#fff',
                      borderRadius: 26,
                      padding: 4,
                      alignSelf: 'flex-start',
                      maxWidth: '100%',
                      boxSizing: 'border-box',
                    }}
                  >
                    <ToggleButtonAlt
                      label="Before rate lock"
                      active={stage === 0}
                      onClick={() => setStage(0)}
                    />
                    <ToggleButtonAlt
                      label="Mozambique leg"
                      active={stage === 1}
                      onClick={() => setStage(1)}
                    />
                    <ToggleButtonAlt
                      label="South African leg"
                      active={stage === 2}
                      onClick={() => setStage(2)}
                    />
                  </div>
                </div>
                <InfoCardWithNote
                  label={stageInfo[stage][0]}
                  title={stageInfo[stage][1]}
                  note={stageInfo[stage][2]}
                />
              </ToolBox>

              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                PAGA takes no FX position. Providers retain institutional, settlement and sovereign
                transfer risk without direct metical exposure.
              </p>
            </div>
          </section>

          {/* Section: Fee compression */}
          <section
            id="fees"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '24px 48px',
              borderTop: `1px solid ${BORDER}`,
              paddingTop: 40,
            }}
          >
            <div
              style={{
                flex: '1 1 180px',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <SectionNumber num="04" label="Fee compression" />
              <SidebarStatLarge label="Break-even fee, current opex" value="2.30%" />
            </div>
            <div
              style={{
                flex: '999 1 480px',
                minWidth: 0,
                maxWidth: 700,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <h2
                style={{
                  fontSize: 30,
                  lineHeight: 1.15,
                  fontWeight: 600,
                  letterSpacing: '-0.8px',
                  textWrap: 'balance',
                  margin: 0,
                } as CSSProperties}
              >
                PAGA breaks even just below a 2.5% fee
              </h2>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: MUTED, margin: 0 } as CSSProperties}>
                PAGA remains profitable at a 3% fee at target volume.
              </p>

              {/* Fee Tool */}
              <ToolBox>
                <ToolHeader
                  label="Try it"
                  title="Annual operating profit at any fee"
                  description="US$40m a year, before tax, settlement losses and external capital costs."
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 500, color: MUTED }}>Operating expenditure</span>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 4,
                      background: '#fff',
                      borderRadius: 26,
                      padding: 4,
                      alignSelf: 'flex-start',
                    }}
                  >
                    <ToggleButtonAlt
                      label="Current · US$120k"
                      active={opex === 120}
                      onClick={() => setOpex(120)}
                    />
                    <ToggleButtonAlt
                      label="Expanded · US$195k"
                      active={opex === 195}
                      onClick={() => setOpex(195)}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 500, color: MUTED }}>Bank costs</span>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 4,
                      background: '#fff',
                      borderRadius: 26,
                      padding: 4,
                      alignSelf: 'flex-start',
                    }}
                  >
                    <ToggleButtonAlt label="2%" active={bank === 2} onClick={() => setBank(2)} />
                    <ToggleButtonAlt label="1%" active={bank === 1} onClick={() => setBank(1)} />
                  </div>
                </div>
                <SliderControl
                  id="fee"
                  label="Fee"
                  value={feeVal}
                  displayValue={`${feeVal.toFixed(1)}%`}
                  min={1}
                  max={5}
                  step={0.1}
                  onChange={setFeeVal}
                />
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: 12,
                  }}
                >
                  <ResultCard label="Annual operating profit" value={formatUSD(profit)} highlight />
                  <ResultCard label="Break-even fee" value={`${be.toFixed(2)}%`} />
                  <ResultCard
                    label="Headroom"
                    value={`${feeVal - be < 0 ? '−' : '+'}${Math.abs(feeVal - be).toFixed(2)} pts`}
                  />
                </div>
              </ToolBox>
            </div>
          </section>

          {/* Section: Transferability */}
          <section
            id="transfer"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '24px 48px',
              borderTop: `1px solid ${BORDER}`,
              paddingTop: 40,
            }}
          >
            <div
              style={{
                flex: '1 1 180px',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <SectionNumber num="05" label="Transferability" />
              <SidebarStatLarge label="Next corridor" value="Malawi, pilot planned" />
            </div>
            <div
              style={{
                flex: '999 1 480px',
                minWidth: 0,
                maxWidth: 700,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <h2
                style={{
                  fontSize: 30,
                  lineHeight: 1.15,
                  fontWeight: 600,
                  letterSpacing: '-0.8px',
                  textWrap: 'balance',
                  margin: 0,
                } as CSSProperties}
              >
                Can the engine scale without Omar&apos;s relationships?
              </h2>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Yes. Omar contributed four decades of experience managing fragmented bank liquidity:
                judging which banks would release currency, splitting payments and watching what cleared. I
                recognised that as a partially observable, sequential optimisation problem and encoded it
                into software. The engine now selects routes and learns bank capacity directly from
                settlement outcomes. Replication requires authorised banking access, observable transactions
                and local regulatory permissions, not bank APIs.
              </p>

              {/* Corridor Map */}
              <ToolBox>
                <ToolHeader label="Corridors" title="Click a corridor to see details" />
                <CorridorMap activeMarket={market} onSelectMarket={setMarket} />
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 4,
                    alignSelf: 'flex-start',
                  }}
                >
                  {Object.keys(marketInfo).map((k) => (
                    <ToggleButtonAlt
                      key={k}
                      label={marketInfo[k][0]}
                      active={market === k}
                      onClick={() => setMarket(k)}
                    />
                  ))}
                </div>
                <InfoCard title={marketInfo[market][1]} description={marketInfo[market][2]} />
              </ToolBox>
            </div>
          </section>

          {/* Section: Sources */}
          <section
            id="sources"
            style={{
              borderTop: `1px solid ${BORDER}`,
              paddingTop: 40,
              display: 'flex',
              flexDirection: 'column',
              gap: 24,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h3 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Sources</h3>
              <a
                href="https://www.bancomoc.mz/media/bozopmnr/dlc_comunicado_normativo-cambial_web_en_v01.pdf"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                Bank of Mozambique, statement on foreign exchange rules
              </a>
              <a
                href="https://bancomoc.mz/media/hizjcy2o/aviso-n-º-3-gbm-2024-estabelece-normas-e-procedimentos-para-a-realização-de-operações-cambiais.pdf"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                Bank of Mozambique, Notice 3/GBM/2024
              </a>
              <a
                href="https://www.dlapiperafrica.com/pt/mozambique/insights/2025/Term-of-Commitment-in-the-Import-and-Export-of-Goods-and-Merchandise"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                DLA Piper, Termo de Compromisso in the import and export of goods
              </a>
              <a
                href="https://www.rbm.mw/Home/GetContentFile/?ContentID=61432"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                Reserve Bank of Malawi, Amendment of Exchange Control Regulations
              </a>
            </div>

            {/* Contact */}
            <div
              style={{
                background: `linear-gradient(160deg, ${LILAC_GRADIENT_START} 0%, ${LILAC_GRADIENT_END} 100%)`,
                boxShadow: '0 12px 26px rgba(91,75,196,.14), inset 0 1px 0 rgba(255,255,255,.5)',
                borderRadius: 28,
                padding: 'clamp(22px, 4vw, 36px)',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <p
                style={{
                  fontSize: 24,
                  lineHeight: 1.3,
                  fontWeight: 600,
                  letterSpacing: '-0.5px',
                  maxWidth: 640,
                  textWrap: 'balance',
                  margin: 0,
                } as CSSProperties}
              >
                Happy to walk you through the live system, the mathematics and the settlement evidence.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 16, fontWeight: 600 }}>Ygor Francisco</span>
                <a
                  href="mailto:ygor@mozpaga.xyz"
                  style={{ fontSize: 15, color: CHARCOAL, textDecoration: 'none' }}
                >
                  ygor@mozpaga.xyz
                </a>
                <a href="tel:+27608578513" style={{ fontSize: 15, color: CHARCOAL, textDecoration: 'none' }}>
                  +27 60 857 8513
                </a>
              </div>
            </div>
          </section>
        </div>
      </main>
    </>
  )
}
