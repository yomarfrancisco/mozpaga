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
      padding: variant === 'dark' ? '0 20px' : '0 18px',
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

const SectionNumber = ({ num, label, matchReference = false }: { num: string; label: string; matchReference?: boolean }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <span
      className={matchReference ? 'yzi-sec-num' : undefined}
      style={
        matchReference
          ? { fontWeight: 600, lineHeight: 0.9, color: '#5B4BC4' }
          : { fontSize: 'clamp(64px, 10vw, 80px)', fontWeight: 600, letterSpacing: '-2px', lineHeight: 1, color: '#5B4BC4' }
      }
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
.yzi-sec-num { font-size: 80px; letter-spacing: -3px; }
@media (max-width: 720px) {
  .yzi-sec-num { font-size: 64px; letter-spacing: -2.4px; }
}
.yzi-hero { height: 600px; min-height: 440px; }
@media (max-width: 720px) {
  .yzi-hero { height: 560px; }
}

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

const Figure3Map = ({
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Caption */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>Figure 3 · South Africa hub, one live corridor and three adjacent markets</div>
        <div style={{ fontSize: 12, color: '#6E6E76' }}>Routes drawn schematically. Borders: Natural Earth. Choose a market to highlight its route.</div>
      </div>

      {/* Pills and Status Card */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {(['MZ', 'MW', 'ZW', 'AO'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onSelectMarket(k)}
              aria-pressed={activeMarket === k}
              style={{
                minHeight: 44,
                padding: '0 18px',
                border: 0,
                borderRadius: 22,
                font: 'inherit',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
                background: activeMarket === k ? '#18181B' : '#F4F2FB',
                color: activeMarket === k ? '#FFFFFF' : '#18181B',
              }}
            >
              {marketInfo[k][0]}
            </button>
          ))}
        </div>
        <div
          style={{
            background: '#F4F2FB',
            borderRadius: 24,
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: '#5E5E66' }}>{marketInfo[activeMarket][1]}</span>
          <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{marketInfo[activeMarket][0]} ↔ South Africa</span>
          <span style={{ fontSize: 15, lineHeight: 1.55, color: '#5E5E66' }}>{marketInfo[activeMarket][2]}</span>
        </div>
      </div>

      {/* Desktop Map */}
      <div
        className="map-d"
        ref={mapRef}
        style={{ overflowX: 'auto', borderRadius: 28 }}
      >
        <div style={{ position: 'relative', width: 666, height: 410, borderRadius: 28, overflow: 'hidden', background: '#F4F2FB' }}>
          <svg viewBox="0 30 666 410" width="666" height="410" role="img" aria-label="Map of southern Africa: South Africa hub, live Mozambique corridor, planned Malawi pilot, and candidate routes to Zimbabwe and Angola" style={{ position: 'absolute', inset: 0 }}>
            <path d="M403.2,243.8L401.9,242.9L400.2,242.3L398,242.1L395.2,242.2L391.7,242.7L387.9,242.1L383.9,240.5L380.6,239.9L376.6,240.6L376.4,240.6L375.8,240.1L374.6,238.9L372.8,238.7L372.3,238.4L371.9,238L371.6,237.4L371.5,236.8L371.8,234.9L371.7,234.7L371.2,234.4L370.2,234.2L367.8,233.3L364.8,232.5L359.9,231.6L358,231.3L357.6,231L357,230.3L356.1,228.1L355.2,226.7L353.1,224.4L352.8,223.7L352.9,221.9L353.1,220.5L353.3,219.3L353.2,218.1L353.1,216.7L353.2,215.7L352.9,215.3L352.2,215L350,214.9L347.3,215L347.3,213.5L347,211.3L346.5,210L345.9,209.3L344.7,208.7L342.3,207.7L339,206.3L336.1,204.1L332.9,201.5L331.8,201L330.6,198.5L328.8,194.3L328.9,192.9L328.7,192.2L326.9,190.1L326.5,189L326.2,187.9L323.4,184.8L322.4,183.5L321.7,181.8L321,180.5L320.3,179.9L319.5,179L318.9,177.9L318.7,177.1L318.9,176.1L319.2,175.3L321.9,176.1L323.4,176.2L324.5,175.8L325.9,176.3L327.6,177.7L329.5,177.9L331.4,177.1L334.1,177.3L337.6,178.7L340.4,179L343.7,177.8L346.7,174.4L349.6,171.2L352.3,167.6L354,164.6L356.4,162.2L359.7,160.4L363,158.8L368,156.9L369,155.4L369.3,153.6L369.3,151.3L369.6,149.7L370.1,149L370.9,148.5L372,147.8L375.4,146L378.1,144.8L381.5,144.1L385.2,144.1L388.8,144.1L390.8,144L390.8,146.3L391,148.9L391.4,149.1L394.1,149.2L398.4,149.4L402.5,149.6L405.2,151.4L406.1,151.8L408.8,152.3L412.3,155.4L416.6,155.7L419.5,156.7L422,157.8L423.5,159L424.4,159.4L425.7,159.5L426.4,159.6L426.2,160.5L425.4,162.1L425.5,164.3L426.7,167.4L426.8,170.1L426.4,174.9L426.5,179.6L426.6,181.2L426.8,182.3L427,183L427,183.6L426.3,185.6L425.7,187.7L425.7,188.5L425.5,189.1L425.1,189.6L423.2,190.5L422.9,191.1L422.9,192.2L423.1,193.1L423.8,193.4L424.7,193.9L425,194.6L425,195.3L424.7,196.6L424,198.8L424.7,201.3L425.6,202.9L426.7,204.8L427.2,206L427.1,206.8L427,207.6L425.3,211.1L424,213.2L422.5,215.5L420.5,217L420,217.7L419.8,218.5L419.9,220.2L419.8,222L418.1,224.8L419.2,227.2L418.9,227.4L418.3,227.7L415.9,230.4L413.4,233.2L411.6,235.2L409.5,237.5L407.2,240L405.2,242.2Z" fill="#E9E6F6" stroke="#C9C4DA" strokeWidth="0.8" />
            <path d="M390.8,144L388.8,144.1L385.2,144.1L381.5,144.1L378.1,144.8L375.4,146L372,147.8L370.9,148.5L370.1,149L369.6,149.7L369.3,151.3L369.3,153.6L369,155.4L368,156.9L363,158.8L359.7,160.4L356.4,162.2L354,164.6L352.3,167.6L349.6,171.2L346.7,174.4L343.7,177.8L340.4,179L337.6,178.7L334.1,177.3L331.4,177.1L329.5,177.9L327.6,177.7L325.9,176.3L324.5,175.8L323.4,176.2L321.9,176.1L319.2,175.3L316.8,173L315.6,172L314.6,171.7L311.9,171.3L305.4,170.8L304.8,170.9L302.1,171.4L298.8,171.9L296,172.5L293,173.1L290.2,170.7L287.1,167.9L283.8,164.8L281.4,162.4L280.2,161L278,159.2L276.4,158.3L275.8,157.9L274.3,153L273.5,148.6L273.5,145.2L273.5,140.6L273.5,135.9L273.5,131.3L273.5,126.7L273.5,122.1L273.5,117.5L273.5,112.8L273.5,108.2L273.5,106L276.7,106L280.3,106L284.1,106L288.3,106L292.4,106L296.6,106L299.5,106L300.2,106L301.1,105.8L301.2,105.4L300,103.1L300.1,102.3L300.4,100.8L300.9,99.5L301.5,97.8L301.6,96.7L301.1,93.4L301.1,91.6L301.3,89.6L301.4,87.8L301.2,86.5L301.4,85.9L301.8,84.9L302,83.8L302.3,83.3L302.2,82.8L302,82L301.8,80.1L301.5,77.5L301.2,75.7L301.7,75.8L302.7,76L303.2,76.9L303.5,77.9L304.2,77.9L306.1,78.5L306.7,79.4L307.1,81.1L306.9,82L306.3,82.8L306.9,83.4L308.2,83.9L308.9,83.7L311,82.5L311.8,82.3L312.9,82.1L313.9,81.8L316.6,81.2L318.1,81L319,80.5L319.6,80.5L320,80.9L319.6,82.1L319.5,83.3L320,85.4L320.4,86.4L321.4,87.1L322,87.5L322.7,88.2L324.2,88.1L327.5,89.2L328.5,89.7L329.9,90.2L330.8,90.3L334.2,90.7L335.5,91L337.8,91.3L339.7,91.4L341,91.2L341.9,90.9L342.5,90.6L342.7,90.3L343.1,89.2L343.8,86.9L344.1,86.3L344.8,85.9L345.7,85.7L346.2,86.1L346.8,88.6L349.4,90.9L350.3,92.9L350.9,94.5L351.5,95L352.4,95.5L354,95.7L355.4,95.8L358.3,97L360.7,97.9L362.4,98.6L363.2,99.1L363.7,100L364,100.6L364.5,102.3L365.1,103.7L366,103.9L366.8,104L367.6,104.9L368.2,105.7L369.4,107.7L370.2,109.1L370.5,110.4L371.5,111.3L372.9,111.7L374.1,111.7L374.8,111.3L376.7,110.6L378.1,109.8L379.1,109.6L379.7,109.7L380.1,110.3L380.4,111.4L380.4,112L381.4,112.5L382.1,112.3L382.4,111.6L382.4,111.3L382.4,108.4L382.4,105.9L382.4,103.5L382.4,100.7L382.4,98.1L382.4,96.1L382.4,93.9L381.8,94.1L381,94.6L379.1,94.6L378.4,95L378.2,95.5L378.3,96.3L378.4,97.2L378.1,97.7L377.3,97.9L376.1,97.5L374,97L372.2,96.7L371,95.4L369.2,93.4L368.1,92.5L365.4,90.4L365,90L364.1,89.1L363.4,87.4L363.1,86.4L362.8,85.6L362.4,84.4L363,82.5L364,79.1L364.6,76.5L365,74.7L366.3,72.8L366.4,71.1L365.9,69L366,67.8L366.1,64.7L366.2,62.2L366.2,60.9L365.8,58.8L364.9,56.4L363,53.1L363,52.4L364.2,51.6L366,50.2L366.9,49.4L368,48.2L368.5,47.7L369.5,46.2L370.2,45L370.4,43.4L369.9,41.9L370.9,41.6L374.3,41.1L378.1,40.6L382,39.9L386,39.3L389.9,38.7L393.3,38.2L395.7,37.8L396.1,38.8L396.8,40.5L397.7,41.8L398.8,42.9L399.7,43.5L400.3,43.7L404.1,43.6L405.5,44.3L406.7,45.2L407,46.5L407.8,47.3L408.6,47.9L409,48L409.6,47.8L410.6,47.8L411.6,48.1L412,48.4L412.1,49.5L412.3,50L413.6,50.1L414.9,50.2L416.3,51L417.6,51.1L419.2,51.4L420,52.2L421.6,53L423.7,53.7L425.2,54.6L426,54.9L426,55.3L426.4,56L426.8,56.5L426.8,57.3L427,58L427.6,58.2L428.1,58.2L428.5,57.7L429.2,57.7L429.8,58L430.1,58.8L430.6,59.9L431.4,60.7L432,61.4L431.8,62.7L431.5,63.9L432.6,65L434.1,66.2L434.5,66.7L434.6,68.3L434.8,68.9L435.8,70.2L436.3,71.2L436.3,71.7L433.6,74.4L432.7,74.7L431.9,74.8L431.2,75.4L430.8,76L430.9,76.3L431.2,77.2L431.8,78.7L432.4,79.8L431.9,81L430.9,83.2L430.4,83.4L430.3,85.1L430.6,85.7L431.1,86.2L431.3,87.3L431.4,88.9L431.3,90.1L430.6,93.3L431.9,96.1L432.3,96.4L434,96.4L434.2,96.7L433.8,97.5L433.1,98.3L432.7,98.7L430.5,99.7L427.4,100.7L426.7,101.7L426.3,103.2L426.7,104.1L427.1,104.6L426.9,105.9L426.7,107.2L426.8,108.3L426.6,109.2L426.2,109.7L425.7,111.1L425,112.6L424.5,113.2L423.7,113.9L422.5,114.5L422.5,114.7L423.9,115.4L424.3,115.9L424.4,116.2L424.1,116.5L423.8,116.9L424.5,117.4L425.2,117.7L426,118.7L426.6,120L426.8,120.5L427,120.7L427.2,120.7L427.7,120.5L428.5,119.8L429.2,119.5L429.9,120.5L426.9,121.6L425.3,122.1L420.9,123.6L417,125L416,125.2L413.9,125.9L412.9,126.3L409.4,127.5L407.9,128.1L406.7,128.6L403.8,129.5L401,130.3L398,131.2L394.7,132.1L392.8,132.8L391.5,133.4L388.5,134.6L388.3,134.9L388.4,135.7L388.8,137.4L389.6,138.9L390.2,139.8L390.6,142Z" fill="#FFFFFF" stroke="#C9C4DA" strokeWidth="0.8" />
            <path d="M376.4,240.6L376.6,240.6L380.6,239.9L383.9,240.5L387.9,242.1L391.7,242.7L395.2,242.2L398,242.1L400.2,242.3L401.9,242.9L403.2,243.8L403.3,244.6L403.4,244.9L404.1,247L405.1,250.2L405.7,253.1L406.6,257L406.6,259.3L406.8,260.1L407.6,261.2L408.6,263.1L409,264.1L409.3,264.9L410.4,266.4L411.2,268.6L411.9,271.6L412.5,273L412.7,273.8L412.9,275.1L412.9,277.8L412.9,280.9L412.9,284.5L413,287.4L412.9,288.9L412.9,293.1L412,295.3L412.1,297L412.4,298.1L412.1,298.3L411.4,298.5L408.1,296.7L405,294.8L404.6,294.8L403.9,295L402.1,296.3L400.4,298.5L399.7,300.3L398.4,302.2L396.5,305.2L396.3,305.9L396.2,308.3L396.3,310.7L396.5,311L397.6,311.1L398.3,313L400.1,316.1L403.1,318.1L405.8,319L409.6,319.2L412.6,319.2L412.4,317.1L412.7,313.7L413.1,311.5L413.5,311.4L414.3,311.6L414.7,311.8L416,311.7L418.1,312.2L419.8,312.1L421.4,312.1L424,312L425.5,312L425,315.6L423,321.3L422.3,323.9L420.6,333.2L418.4,337.9L417.2,339.9L413.5,343.4L412.5,344.1L411.6,344.5L410.1,344.9L403.9,352L401.6,355.4L399.5,360.3L397.5,363.1L394.5,369L391.9,373.5L389.3,377.6L384.9,383.4L382.9,385L381.6,385.8L378.1,389.1L373.1,394.5L369.3,399.3L363.7,404.8L360.4,407.2L355.4,411.9L354.1,412.6L348.5,417L344.5,419.7L338.1,422.8L335.5,423.7L329.4,422.9L326.8,423.3L324.7,425.2L324.5,427.9L323.6,428.3L322.2,428.2L317.9,427.1L315.6,427.3L314.3,428.7L313.2,430.6L310,430.7L304.2,428.8L297.4,427.6L295.9,427.5L292.6,428.9L291.4,429.1L286.7,428.8L284,427.9L281.5,427.9L279.5,428.6L277.2,428.9L270.8,434L267.5,434L264.7,434.6L263.3,434.6L260.6,433.9L259.7,433.9L258.2,434.2L256.7,435.1L253.3,435.5L251.9,436.3L246.2,441L244.9,440.8L243.8,440.5L240.8,440.5L237.4,437.9L236.1,438.1L236.4,437.3L236.5,436L235.8,435.1L235.3,434.7L234,434.8L233.3,433.6L231.3,433.5L230.6,433.8L229.6,433.9L229.5,432.7L229.6,432L229.5,430.9L229.3,429.5L228.5,429.1L227.9,428.9L226.5,429L225.4,429.2L224.9,429.6L224.4,430.5L224.4,433.6L223.7,432.7L222.9,430.9L222.6,429L222.9,426.7L224.5,425.8L224.3,424.3L224,423L222.3,419.6L221.6,418L220.2,417L219,414.5L217.9,413.5L217.4,411.8L216.3,410.4L215.9,408.1L216.5,406.9L217.5,406.2L218.5,407.3L219.7,406.8L221.5,405.2L222.5,402.8L222.6,398.9L222.3,396.5L220.9,390.2L220.3,388.8L217.1,384.4L213.5,378.4L208.9,369.1L206.7,363.6L203.4,352.4L200.4,346.1L196.8,340.2L196.3,339.8L196.9,339.1L198.9,337.8L199.7,337.4L200.2,337.6L200.7,337.2L201.1,336.3L201.2,335.5L201.4,334.3L201.9,333.5L202.3,332.1L203.1,331.2L204.8,330.6L206.1,331.4L206.7,332.2L206.9,333.2L207.5,333.7L208.4,333.7L209,334.3L209.4,335.7L209.3,336.6L208.8,337.2L208.9,338L209.6,339L209.8,339.9L210.3,341.1L212.7,341.8L213.8,342.2L215.8,342.4L217.7,342.9L219.4,343.9L222.3,344.1L226.4,343.6L229.7,343.8L232.3,344.8L234.2,345L235.4,344.4L235.9,343.5L235.7,342.4L236.3,341.7L237.6,341.4L238.6,340.5L239.5,339.2L241.3,338.1L244.2,337.2L245.6,337.2L245.6,335L245.6,328L245.6,321L245.6,314L245.6,307L245.6,300.1L245.6,293.2L245.6,286.4L245.6,279.9L246.3,280.4L250.7,283.8L251.9,285.6L252.4,286.7L254.4,290.9L255.8,294.7L256.9,297.5L257,298.8L257.2,300L257.4,300.7L257.2,301.3L256.4,302.9L255.6,304.1L254.6,305.7L254.5,307.8L254.8,310.3L255.4,311.6L256.2,312L258,311.4L259.2,311.5L260.8,312L266.1,311.7L266.8,311.9L268.8,312.1L269.5,311.9L270.1,311.3L270.8,309.8L271.4,309.3L272.6,309.1L273.9,308.7L275,307.8L276.8,304.8L280.3,302.2L281.4,301.5L282.1,300.8L282.7,299.9L283.9,296.6L284.9,293.8L285.2,292.5L286,290.4L287,289L288,288.3L288.5,288.1L289.8,287.8L291.4,287.4L293.1,287.8L295,288.6L297.1,290L299.2,291.7L300.2,292.6L301.2,293L303.1,293.1L304.3,293.1L306.2,294.8L307.2,294.9L309.4,295.4L312.1,295.9L313.8,295.9L315.6,295L316.9,294.9L318.5,295L320.4,294.7L321.8,294.4L322.8,293.6L323.7,292.7L324.8,290.1L325.4,288L326.3,285.6L327.5,282.3L327.9,280.1L328.3,279.5L329.9,278.8L331.3,278.3L335.1,277.4L335.8,276.9L336.5,275.9L338.1,274.1L340.1,272.5L341.2,271.7L343,264.4L343.3,263.5L344.6,261.6L345.5,260.8L346,260.8L346.8,260.2L347.8,259.3L349,258.6L350.4,258.4L351.3,257.7L351.7,256.6L352.4,256.1L353.5,256.1L354,255.8L354.2,255.1L354.8,254.4L355.9,253.9L356.4,253.3L356.5,252.6L357.8,250.9L360.3,248.2L362.7,246.7L365,246.3L367.1,245.8L369.1,245L370.6,243.7L371.5,241.9L373.1,240.9Z" fill="#A99EF2" stroke="#C9C4DA" strokeWidth="0.8" />
            <path d="M293,173.1L296,172.5L298.8,171.9L302.1,171.4L304.8,170.9L305.4,170.8L311.9,171.3L314.6,171.7L315.6,172L316.8,173L319.2,175.3L318.6,175.3L314.3,175.7L312.7,176.4L309,179.1L308.3,178.8L307.4,178.2L306.6,178L305,178.7L303.4,179.5L301.7,180.6L300.2,181.7L299.7,182.3L297.5,184.6L296.7,185L296.1,185.1L295.8,185L295.5,184L294.1,181.8L291.8,178.8L291.2,178.5L290.7,178.4L289.1,178.5L284.3,179.4L280.2,180.1L273.9,181.3L267.2,182.3L263,182.9L259.5,183.1L259.5,186L259.5,192L259.5,198L259.5,204.1L259.5,210.1L259.5,216.2L259.5,222.3L259.5,228.4L259.5,234.5L259.5,237.1L259.4,237.7L257.4,237.7L252.6,237.7L248.7,237.7L245.6,237.7L245.6,241.4L245.6,245.7L245.6,250L245.6,254.4L245.6,258.7L245.6,263.1L245.6,267.4L245.6,271.8L245.6,276.2L245.6,279.5L245.6,279.9L245.6,286.4L245.6,293.2L245.6,300.1L245.6,307L245.6,314L245.6,321L245.6,328L245.6,335L245.6,337.2L244.2,337.2L241.3,338.1L239.5,339.2L238.6,340.5L237.6,341.4L236.3,341.7L235.7,342.4L235.9,343.5L235.4,344.4L234.2,345L232.3,344.8L229.7,343.8L226.4,343.6L222.3,344.1L219.4,343.9L217.7,342.9L215.8,342.4L213.8,342.2L212.7,341.8L210.3,341.1L209.8,339.9L209.6,339L208.9,338L208.8,337.2L209.3,336.6L209.4,335.7L209,334.3L208.4,333.7L207.5,333.7L206.9,333.2L206.7,332.2L206.1,331.4L204.8,330.6L203.1,331.2L202.3,332.1L201.9,333.5L201.4,334.3L201.2,335.5L201.1,336.3L200.7,337.2L200.2,337.6L199.7,337.4L198.9,337.8L196.9,339.1L196.3,339.8L194.8,338.6L190.2,333.7L188.6,332.5L186.2,329.5L180.9,320.4L180.2,318.7L179.2,314.3L178,311L177.9,309.2L178.4,308.1L178.1,306.7L177.5,305.4L175.7,303.7L175.2,298.1L174,294.5L174.3,291.6L173.7,288.9L173.7,287.1L173.9,283.8L173,280.1L171,276.4L169.2,271.1L169,268.8L169.1,262.6L168.8,260L168.8,257.1L168.1,254L167.8,252.3L168.3,251L168.6,251.4L169.1,251.6L169.5,249.9L169.5,248.3L168.7,244.5L166.7,240.6L161.9,234.2L160.7,231.8L160,229.8L154.6,221.5L152.3,215.6L150.6,210.6L148.9,208.3L140.7,192L138.9,189.4L135.7,186.3L134.9,185.3L133.7,182.3L131.3,178.4L130.6,174.7L130.4,170.6L130.7,167.4L133,167L134.6,166.2L136,166.2L137.3,166.8L138.8,166.9L139.4,166.8L142,166.8L143.5,166.1L145.3,165.3L146.3,164.7L147.8,164L149.7,163.3L150.8,163.3L152.1,163.6L153.9,163.9L154.9,164.3L156.1,165.8L157.9,167.1L159.4,168L160.9,169L161.4,169.4L162.1,169.7L162.5,169.7L165.4,169.6L168,169.4L170.8,169.4L176.2,169.4L181.5,169.4L186.9,169.4L192.2,169.5L197.5,169.5L202.9,169.5L208.2,169.5L213.5,169.5L215.7,169.5L219.5,169.5L223.5,169.6L223.9,169.7L224.4,170L224.8,170.2L226.2,172.1L228,174L229.5,174.9L231.3,175.5L233,175.7L234.6,175.6L237.2,175.8L240.9,176.4L244.7,176.6L248.6,176.4L251.3,176.7L252.9,177.7L254.6,178.3L256.3,178.6L258.5,178.4L261.4,177.7L263.8,177.8L264.9,178.4L265.6,178.4L269.8,177.6L273.2,177L278.3,176L282.5,175.2L288.6,174Z" fill="#FFFFFF" stroke="#C9C4DA" strokeWidth="0.8" />
            <path d="M403.2,243.8L405.2,242.2L407.2,240L409.5,237.5L411.6,235.2L413.4,233.2L415.9,230.4L418.3,227.7L418.9,227.4L419.2,227.2L418.1,224.8L419.8,222L419.9,220.2L419.8,218.5L420,217.7L420.5,217L422.5,215.5L424,213.2L425.3,211.1L427,207.6L427.1,206.8L427.2,206L426.7,204.8L425.6,202.9L424.7,201.3L424,198.8L424.7,196.6L425,195.3L425,194.6L424.7,193.9L423.8,193.4L423.1,193.1L422.9,192.2L422.9,191.1L423.2,190.5L425.1,189.6L425.5,189.1L425.7,188.5L425.7,187.7L426.3,185.6L427,183.6L427,183L426.8,182.3L426.6,181.2L426.5,179.6L426.4,174.9L426.8,170.1L426.7,167.4L425.5,164.3L425.4,162.1L426.2,160.5L426.4,159.6L425.7,159.5L424.4,159.4L423.5,159L422,157.8L419.5,156.7L416.6,155.7L412.3,155.4L408.8,152.3L406.1,151.8L405.2,151.4L402.5,149.6L398.4,149.4L394.1,149.2L391.4,149.1L391,148.9L390.8,146.3L390.8,144L390.6,142L390.2,139.8L389.6,138.9L388.8,137.4L388.4,135.7L388.3,134.9L388.5,134.6L391.5,133.4L392.8,132.8L394.7,132.1L398,131.2L401,130.3L403.8,129.5L406.7,128.6L407.9,128.1L409.4,127.5L412.9,126.3L413.9,125.9L416,125.2L417,125L420.9,123.6L425.3,122.1L426.9,121.6L429.9,120.5L430.5,121L432.5,124.5L434.1,126.6L436,128.5L436.3,128.4L436.8,128L437.7,127.8L440.6,127.3L441.7,127.3L442.4,126.8L444,126.4L445.7,126.2L446.3,126.5L448.1,128.9L448.3,130.9L448.7,133.6L448.8,135L448.8,136.8L448.6,139L447.1,141.6L446.8,142.9L446,144.9L445,145.9L444.5,146.7L444.5,147.6L445.1,148.3L446.3,149.6L446.7,150.4L446.6,151.1L446.6,152.1L446.9,152.8L447.2,153.2L448.4,153.8L449.6,155.5L451.6,157.5L454,160.3L455.2,161.1L456.1,161.3L456.6,162.3L456.3,163.4L455.6,164L455.9,164.9L456.3,165.4L456.7,165.6L457.8,165.6L458.8,165.5L459,165.2L458.9,160.9L458.2,158.5L457.5,157.5L457.3,157.4L457.6,156.5L458.4,154.7L459.1,152.8L459.5,152L460,151.5L463.3,151L464.9,150.6L465.5,150.1L466,148.6L466.4,144.6L466.5,140.8L466.2,138.6L466.7,135.2L467.4,133.2L467,132.8L466.8,130L464.6,127L461.8,123.2L460.2,121.2L458.4,118.9L455.1,115.2L453.7,113.9L452.9,113.4L450.3,113L449.6,112.3L448.9,111.2L448.6,109.1L448.6,107.6L448.3,104.9L447.8,101.2L447.5,100.2L446.8,97.4L446.1,94.7L446,94.1L446.3,93.4L447.5,91.5L448.4,90.1L448.8,89.4L449.5,87.3L449.7,86.3L450.2,85.9L452.5,85.7L454.4,85.7L457.5,85.7L460.8,85.8L461.3,85.9L462,86.1L462.8,86.1L463.8,85.8L464.8,85.1L465.9,83.9L467.7,84L470.1,85.1L471.4,86.2L471.6,87L473.2,87.6L476.1,87.7L478.3,87.2L479.7,86.2L481.1,85.6L482.5,85.6L483.7,85.9L484.5,86.7L485.9,87.3L488.1,87.6L490.4,87.1L493,85.8L494.4,84.3L494.8,82.9L495.2,82L495.7,81.7L497.1,81.5L499.3,81.5L501.2,81.9L503.7,83.4L505.2,82.4L507.9,80.8L510.6,79.9L513.1,79.9L515.2,79.2L516.9,78L518.6,77.2L520.4,76.9L522.1,76.3L524.5,75L527,73.1L529.5,71.1L531.1,69.9L531.9,71.4L533.2,72.7L532.4,73.5L531.5,74.2L533,75.1L531.9,76.5L531.7,77.5L532,77.9L532.3,78.4L531.5,80L530.5,81.3L530.3,82.2L531.2,83.9L530.7,86.8L531.6,89.5L531.8,90.9L532.1,91.8L531.7,93.4L531.8,96.2L532,97.3L531.5,98.7L532.3,99.2L532.8,100.8L532.6,102.6L532.4,103.5L530.9,104.6L530.7,105.1L530.8,105.8L532.6,105.8L532.7,106.8L532.5,107.7L532.6,109.2L532.4,110.2L532.8,111.4L532.3,112.6L532.5,113.6L532.5,114.9L532.9,118.1L533,122.1L533.1,122.7L533.7,123.2L534.6,123.4L534.6,124.5L533.6,126L533.5,126.8L533.7,128.1L534.8,126.4L535.5,126.4L536.1,127.1L536,128L536.2,128.5L536.1,129.5L536.4,130.7L536.3,131.7L535.5,132.5L534.4,133.7L534.2,134.9L534.3,135.7L533.6,135.9L533.3,136.4L533.8,137.5L533.7,138.5L532.5,141.6L529.1,145.8L527.6,147.3L526.2,148.9L526.2,149.6L526.1,150.2L524.5,152.5L522.7,152.9L521.7,153.5L522.5,155.5L521.4,156L519.4,157.6L514.1,160.7L513.3,161.4L511.9,163.3L510.1,163.8L509.1,164.4L507.3,164.6L506.7,164.4L506.1,164.5L505.6,164.9L502.1,166.2L498.8,167.3L498,167.8L497.5,168.4L494.5,169.5L490,172.1L486.3,174.6L483.6,177L482.8,177.4L482,178.3L481.7,179.5L481.4,180.3L479.4,182.9L476.4,186L475.9,186.8L474.7,188.5L474.6,189.7L473.5,190L472.6,188.9L472.2,191L471.5,191.2L470.7,190.7L468.6,191.8L466.9,193L464.1,195.5L460.1,200.4L454.2,205.1L453.4,205.2L452.9,205.2L451.1,203.6L450.1,203.4L451,204.4L451.6,205.2L451.4,206.8L451.5,209.2L450.8,213.9L450.9,214.9L451.7,216.2L453.2,217.8L454.7,219.9L456.6,225.7L456.8,228.7L458.7,232.5L458.8,234.1L459.6,238.3L459.5,241.6L459.4,243.7L460.3,244.6L460.7,243.8L460.6,242.5L460.8,240.4L461.3,239.5L461.9,239.6L462,240.6L462.4,241.5L462.5,242.3L462.5,243.4L461.8,247.6L462,249.4L463,252.3L461.9,255.6L460.2,263.6L460.2,264.9L460.5,265.5L461.4,265.7L461.7,264.7L462.3,264.7L462.5,265.3L461.8,269L461.1,270.6L458.5,274.6L457.2,276.3L454.8,278L449.5,280.6L438.7,284.4L434.5,286.2L432,287.4L426.5,290.9L424.2,293.3L423.2,296L422.3,297.3L421.4,298.8L422.2,300.2L423,301.2L423.9,301.9L424.4,302.5L425,302.9L425.6,300.8L425.9,300.1L426.5,300.1L426.2,302.7L425.5,311.7L425.5,312L424,312L421.4,312.1L419.8,312.1L418.1,312.2L416,311.7L414.7,311.8L414.6,306.9L414.2,305.8L413.8,304.2L413.7,303.1L414,302.1L414.1,300.5L414,299.1L412.7,298.3L412.4,298.1L412.1,297L412,295.3L412.9,293.1L412.9,288.9L413,287.4L412.9,284.5L412.9,280.9L412.9,277.8L412.9,275.1L412.7,273.8L412.5,273L411.9,271.6L411.2,268.6L410.4,266.4L409.3,264.9L409,264.1L408.6,263.1L407.6,261.2L406.8,260.1L406.6,259.3L406.6,257L405.7,253.1L405.1,250.2L404.1,247L403.4,244.9L403.3,244.6Z" fill="#A99EF2" stroke="#C9C4DA" strokeWidth="0.8" />
            <path d="M319.2,175.3L318.9,176.1L318.7,177.1L318.9,177.9L319.5,179L320.3,179.9L321,180.5L321.7,181.8L322.4,183.5L323.4,184.8L326.2,187.9L326.5,189L326.9,190.1L328.7,192.2L328.9,192.9L328.8,194.3L330.6,198.5L331.8,201L332.9,201.5L336.1,204.1L339,206.3L342.3,207.7L344.7,208.7L345.9,209.3L346.5,210L347,211.3L347.3,213.5L347.3,215L350,214.9L352.2,215L352.9,215.3L353.2,215.7L353.1,216.7L353.2,218.1L353.3,219.3L353.1,220.5L352.9,221.9L352.8,223.7L353.1,224.4L355.2,226.7L356.1,228.1L357,230.3L357.6,231L358,231.3L359.9,231.6L364.8,232.5L367.8,233.3L370.2,234.2L371.2,234.4L371.7,234.7L371.8,234.9L371.5,236.8L371.6,237.4L371.9,238L372.3,238.4L372.8,238.7L374.6,238.9L375.8,240.1L376.4,240.6L373.1,240.9L371.5,241.9L370.6,243.7L369.1,245L367.1,245.8L365,246.3L362.7,246.7L360.3,248.2L357.8,250.9L356.5,252.6L356.4,253.3L355.9,253.9L354.8,254.4L354.2,255.1L354,255.8L353.5,256.1L352.4,256.1L351.7,256.6L351.3,257.7L350.4,258.4L349,258.6L347.8,259.3L346.8,260.2L346,260.8L345.5,260.8L344.6,261.6L343.3,263.5L343,264.4L341.2,271.7L340.1,272.5L338.1,274.1L336.5,275.9L335.8,276.9L335.1,277.4L331.3,278.3L329.9,278.8L328.3,279.5L327.9,280.1L327.5,282.3L326.3,285.6L325.4,288L324.8,290.1L323.7,292.7L322.8,293.6L321.8,294.4L320.4,294.7L318.5,295L316.9,294.9L315.6,295L313.8,295.9L312.1,295.9L309.4,295.4L307.2,294.9L306.2,294.8L304.3,293.1L303.1,293.1L301.2,293L300.2,292.6L299.2,291.7L297.1,290L295,288.6L293.1,287.8L291.4,287.4L289.8,287.8L288.5,288.1L288,288.3L287,289L286,290.4L285.2,292.5L284.9,293.8L283.9,296.6L282.7,299.9L282.1,300.8L281.4,301.5L280.3,302.2L276.8,304.8L275,307.8L273.9,308.7L272.6,309.1L271.4,309.3L270.8,309.8L270.1,311.3L269.5,311.9L268.8,312.1L266.8,311.9L266.1,311.7L260.8,312L259.2,311.5L258,311.4L256.2,312L255.4,311.6L254.8,310.3L254.5,307.8L254.6,305.7L255.6,304.1L256.4,302.9L257.2,301.3L257.4,300.7L257.2,300L257,298.8L256.9,297.5L255.8,294.7L254.4,290.9L252.4,286.7L251.9,285.6L250.7,283.8L246.3,280.4L245.6,279.9L245.6,279.5L245.6,276.2L245.6,271.8L245.6,267.4L245.6,263.1L245.6,258.7L245.6,254.4L245.6,250L245.6,245.7L245.6,241.4L245.6,237.7L248.7,237.7L252.6,237.7L257.4,237.7L259.4,237.7L259.5,237.1L259.5,234.5L259.5,228.4L259.5,222.3L259.5,216.2L259.5,210.1L259.5,204.1L259.5,198L259.5,192L259.5,186L259.5,183.1L263,182.9L267.2,182.3L273.9,181.3L280.2,180.1L284.3,179.4L289.1,178.5L290.7,178.4L291.2,178.5L291.8,178.8L294.1,181.8L295.5,184L295.8,185L296.1,185.1L296.7,185L297.5,184.6L299.7,182.3L300.2,181.7L301.7,180.6L303.4,179.5L305,178.7L306.6,178L307.4,178.2L308.3,178.8L309,179.1L312.7,176.4L314.3,175.7L318.6,175.3Z" fill="#FFFFFF" stroke="#C9C4DA" strokeWidth="0.8" />
            {/* Routes */}
            <path d="M358.1,301.9 Q285.4,149.6 151.5,46.9" opacity={dim('AO')} fill="none" stroke="#8A8A92" strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" />
            <path d="M358.1,301.9 Q394.1,243.9 399.9,175.9" opacity={dim('ZW')} fill="none" stroke="#8A8A92" strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" />
            <path d="M358.1,301.9 Q379.9,202.8 438.1,119.8" opacity={dim('MW')} fill="none" stroke="#5B4BC4" strokeWidth="2.5" strokeDasharray="7 5" strokeLinecap="round" />
            <path d="M358.1,301.9 Q388.7,284.4 421.1,298.3" opacity={dim('MZ')} fill="none" stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          {/* Labels */}
          <span style={{ position: 'absolute', left: 176, top: 104, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 600, letterSpacing: '1.6px', color: '#5E5E66', whiteSpace: 'nowrap' }}>ANGOLA</span>
          <span style={{ position: 'absolute', left: 330, top: 52, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 600, letterSpacing: '1.6px', color: '#5E5E66', whiteSpace: 'nowrap' }}>ZAMBIA</span>
          <span style={{ position: 'absolute', left: 470, top: 62, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 600, letterSpacing: '1.6px', color: '#5E5E66', whiteSpace: 'nowrap' }}>MALAWI</span>
          <span style={{ position: 'absolute', left: 500, top: 185, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 600, letterSpacing: '1.6px', color: '#5E5E66', whiteSpace: 'nowrap' }}>MOZAMBIQUE</span>
          <span style={{ position: 'absolute', left: 352, top: 182, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 600, letterSpacing: '1.6px', color: '#5E5E66', whiteSpace: 'nowrap' }}>ZIMBABWE</span>
          <span style={{ position: 'absolute', left: 292, top: 220, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 600, letterSpacing: '1.6px', color: '#5E5E66', whiteSpace: 'nowrap' }}>BOTSWANA</span>
          <span style={{ position: 'absolute', left: 200, top: 220, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 600, letterSpacing: '1.6px', color: '#5E5E66', whiteSpace: 'nowrap' }}>NAMIBIA</span>
          <span style={{ position: 'absolute', left: 300, top: 342, transform: 'translateX(-50%)', fontSize: 11, fontWeight: 600, letterSpacing: '1.6px', color: '#5E5E66', whiteSpace: 'nowrap' }}>SOUTH AFRICA</span>
          {/* City dots */}
          <span style={{ position: 'absolute', left: 350.1, top: 263.9, width: 12, height: 12, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
          <span style={{ position: 'absolute', left: 413.1, top: 260.3, width: 12, height: 12, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
          <span style={{ position: 'absolute', left: 431.1, top: 82.8, width: 10, height: 10, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
          <span style={{ position: 'absolute', left: 392.9, top: 138.9, width: 10, height: 10, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
          <span style={{ position: 'absolute', left: 144.5, top: 9.9, width: 10, height: 10, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
          {/* City labels */}
          <span style={{ position: 'absolute', right: 319.9, top: 277.9, fontSize: 13, fontWeight: 600, color: '#18181B', whiteSpace: 'nowrap' }}>Johannesburg</span>
          <span style={{ position: 'absolute', left: 433.1, top: 259.3, fontSize: 13, fontWeight: 600, color: '#18181B', whiteSpace: 'nowrap' }}>Maputo</span>
          <span style={{ position: 'absolute', right: 237.9, top: 81.8, fontSize: 12, fontWeight: 500, color: '#5E5E66', whiteSpace: 'nowrap' }}>Lilongwe</span>
          <span style={{ position: 'absolute', left: 409.9, top: 137.9, fontSize: 12, fontWeight: 500, color: '#5E5E66', whiteSpace: 'nowrap' }}>Harare</span>
          <span style={{ position: 'absolute', left: 161.5, top: 8.9, fontSize: 12, fontWeight: 500, color: '#5E5E66', whiteSpace: 'nowrap' }}>Luanda</span>
        </div>
      </div>

      {/* Mobile Map */}
      <div
        className="map-m"
        style={{ position: 'relative', width: 358, height: 400, borderRadius: 28, overflow: 'hidden', background: '#F4F2FB', margin: '0 auto' }}
      >
        <svg viewBox="0 0 358 400" width="358" height="400" role="img" aria-label="Map of southern Africa: South Africa hub, live Mozambique corridor, planned Malawi pilot, candidate routes to Zimbabwe and Angola" style={{ position: 'absolute', inset: 0 }}>
          <path d="M240,209.9L239,209.1L237.6,208.7L235.8,208.5L233.4,208.6L230.5,208.9L227.4,208.5L224.1,207.1L221.3,206.6L218,207.2L217.8,207.3L217.3,206.8L216.4,205.8L214.9,205.7L214.5,205.4L214.1,205.1L213.9,204.6L213.8,204.1L214.1,202.5L213.9,202.3L213.5,202.1L212.7,201.9L210.7,201.2L208.2,200.5L204.2,199.7L202.6,199.5L202.3,199.3L201.8,198.7L201,196.9L200.3,195.7L198.6,193.8L198.3,193.2L198.3,191.7L198.5,190.6L198.7,189.5L198.6,188.6L198.6,187.4L198.6,186.6L198.4,186.3L197.8,186.1L196,185.9L193.8,186L193.7,184.8L193.5,183L193.1,181.9L192.6,181.3L191.6,180.8L189.6,180L186.8,178.8L184.5,177L181.8,174.8L180.9,174.4L179.9,172.4L178.4,168.8L178.5,167.7L178.3,167.1L176.8,165.4L176.5,164.5L176.2,163.6L173.9,161L173.1,159.9L172.5,158.5L171.9,157.4L171.4,156.9L170.7,156.2L170.2,155.3L170,154.6L170.2,153.8L170.5,153.2L172.7,153.8L173.9,153.8L174.9,153.5L176,153.9L177.4,155.1L179,155.3L180.6,154.6L182.8,154.8L185.7,155.9L188,156.2L190.8,155.2L193.3,152.4L195.6,149.7L197.9,146.7L199.3,144.3L201.3,142.3L204,140.8L206.7,139.5L210.9,137.9L211.7,136.6L212,135.2L212,133.2L212.2,131.9L212.6,131.4L213.3,130.9L214.2,130.3L217,128.8L219.3,127.9L222.1,127.2L225.1,127.2L228.1,127.2L229.8,127.2L229.8,129.1L229.9,131.2L230.2,131.4L232.5,131.5L236.1,131.7L239.5,131.8L241.7,133.3L242.4,133.7L244.7,134.1L247.6,136.7L251.1,136.9L253.5,137.7L255.6,138.6L256.8,139.7L257.6,139.9L258.7,140L259.3,140.1L259.1,140.9L258.4,142.2L258.5,144L259.5,146.6L259.6,148.8L259.3,152.8L259.3,156.7L259.4,158L259.6,159L259.8,159.5L259.8,160L259.2,161.7L258.7,163.4L258.7,164L258.5,164.5L258.2,165L256.6,165.7L256.4,166.2L256.4,167.1L256.6,167.9L257.1,168.1L257.8,168.6L258.1,169.1L258.1,169.7L257.9,170.8L257.3,172.6L257.9,174.7L258.6,176L259.5,177.6L259.9,178.5L259.9,179.2L259.8,179.9L258.3,182.8L257.3,184.5L256.1,186.4L254.4,187.6L254,188.2L253.8,188.9L253.8,190.3L253.8,191.8L252.4,194.1L253.3,196.1L253.1,196.3L252.6,196.6L250.5,198.8L248.5,201.1L247,202.7L245.2,204.6L243.3,206.8L241.7,208.6Z" fill="#E9E6F6" stroke="#C9C4DA" strokeWidth="0.8" />
          <path d="M217.8,207.3L218,207.2L221.3,206.6L224.1,207.1L227.4,208.5L230.5,208.9L233.4,208.6L235.8,208.5L237.6,208.7L239,209.1L240,209.9L240.1,210.5L240.2,210.8L240.8,212.5L241.6,215.1L242.1,217.5L242.9,220.8L242.9,222.7L243,223.4L243.7,224.3L244.5,225.8L244.8,226.7L245.1,227.3L246,228.6L246.7,230.4L247.2,232.9L247.7,234.1L247.9,234.7L248.1,235.8L248.1,238L248.1,240.6L248.1,243.6L248.2,246L248.1,247.2L248.1,250.7L247.4,252.5L247.4,253.9L247.7,254.9L247.4,255L246.8,255.2L244.1,253.7L241.5,252.2L241.2,252.1L240.6,252.3L239.1,253.4L237.8,255.2L237.1,256.7L236.1,258.2L234.5,260.7L234.3,261.3L234.3,263.3L234.4,265.3L234.5,265.5L235.4,265.6L236,267.2L237.5,269.8L239.9,271.4L242.2,272.2L245.3,272.3L247.8,272.3L247.7,270.6L247.9,267.8L248.2,265.9L248.6,265.9L249.2,266L249.6,266.2L250.6,266.2L252.4,266.5L253.8,266.5L255.1,266.4L257.3,266.4L258.5,266.4L258.1,269.4L256.4,274.1L255.9,276.2L254.5,283.9L252.6,287.9L251.6,289.5L248.6,292.4L247.8,292.9L247,293.3L245.7,293.6L240.6,299.5L238.7,302.3L237,306.4L235.3,308.7L232.9,313.6L230.7,317.3L228.5,320.7L224.9,325.5L223.2,326.9L222.1,327.5L219.2,330.3L215.1,334.7L212,338.7L207.3,343.2L204.6,345.2L200.5,349.1L199.3,349.7L194.7,353.4L191.4,355.6L186.1,358.2L184,358.9L178.9,358.2L176.8,358.6L175,360.1L174.8,362.4L174.1,362.7L172.9,362.6L169.4,361.7L167.5,361.9L166.4,363.1L165.5,364.6L162.8,364.7L158,363.1L152.4,362.1L151.1,362L148.4,363.2L147.5,363.4L143.5,363.1L141.3,362.4L139.2,362.4L137.6,363L135.7,363.2L130.4,367.4L127.6,367.4L125.3,367.9L124.1,367.9L121.9,367.3L121.1,367.4L119.9,367.6L118.6,368.4L115.8,368.7L114.7,369.4L110,373.2L108.9,373.1L108,372.8L105.5,372.8L102.7,370.7L101.6,370.8L101.9,370.2L102,369.1L101.4,368.3L101,368L99.9,368.1L99.3,367.1L97.6,367L97,367.3L96.2,367.3L96.2,366.4L96.2,365.8L96.2,364.9L95.9,363.7L95.3,363.4L94.8,363.2L93.6,363.3L92.8,363.4L92.4,363.8L92,364.6L92,367.1L91.3,366.4L90.7,364.9L90.5,363.3L90.7,361.4L92,360.7L91.9,359.4L91.6,358.3L90.2,355.5L89.6,354.2L88.4,353.3L87.5,351.2L86.5,350.5L86.1,349L85.2,347.8L84.9,346L85.4,345L86.2,344.4L87.1,345.3L88,344.9L89.5,343.6L90.4,341.6L90.4,338.4L90.2,336.4L89,331.2L88.5,330L85.9,326.3L82.9,321.4L79.1,313.7L77.2,309.1L74.5,299.8L72,294.6L69,289.8L68.7,289.4L69.1,288.8L70.8,287.7L71.5,287.4L71.9,287.6L72.3,287.3L72.6,286.5L72.7,285.8L72.9,284.8L73.2,284.2L73.6,283L74.3,282.2L75.7,281.7L76.8,282.4L77.2,283.1L77.4,283.9L77.9,284.4L78.7,284.3L79.2,284.9L79.5,286L79.4,286.8L79,287.3L79.1,287.9L79.7,288.7L79.9,289.5L80.2,290.5L82.2,291.1L83.1,291.4L84.8,291.5L86.3,292L87.8,292.8L90.2,293L93.5,292.6L96.3,292.8L98.4,293.5L100,293.7L101,293.2L101.4,292.5L101.3,291.5L101.8,291L102.8,290.7L103.7,290L104.4,288.9L105.9,288L108.3,287.2L109.5,287.2L109.5,285.4L109.5,279.6L109.5,273.8L109.5,268L109.5,262.2L109.5,256.5L109.5,250.8L109.5,245.1L109.5,239.8L110,240.2L113.7,243L114.7,244.5L115.2,245.4L116.7,248.9L117.9,252L118.9,254.3L118.9,255.4L119.1,256.5L119.2,257L119.1,257.5L118.4,258.8L117.8,259.8L116.9,261.1L116.9,262.9L117.1,265L117.6,266L118.3,266.4L119.8,265.8L120.7,266L122.1,266.4L126.5,266.2L127,266.3L128.7,266.4L129.3,266.3L129.8,265.8L130.4,264.6L130.9,264.2L131.8,264L132.9,263.6L133.9,262.9L135.3,260.4L138.2,258.2L139.1,257.7L139.7,257.1L140.2,256.3L141.2,253.6L142,251.3L142.3,250.2L143,248.5L143.8,247.4L144.6,246.8L145,246.6L146.1,246.3L147.4,246L148.8,246.3L150.4,247L152.1,248.2L153.9,249.6L154.7,250.3L155.6,250.6L157.1,250.7L158.1,250.7L159.7,252.1L160.5,252.2L162.3,252.6L164.5,253.1L166,253L167.5,252.3L168.5,252.2L169.9,252.3L171.4,252.1L172.6,251.8L173.4,251.1L174.2,250.4L175.1,248.2L175.6,246.5L176.4,244.5L177.3,241.8L177.6,239.9L178,239.4L179.3,238.8L180.5,238.4L183.6,237.7L184.2,237.3L184.8,236.4L186.1,234.9L187.8,233.7L188.7,233L190.2,226.9L190.4,226.2L191.5,224.6L192.2,223.9L192.7,223.9L193.3,223.5L194.1,222.7L195.1,222.2L196.3,222L197.1,221.4L197.4,220.5L198,220.1L198.8,220.1L199.3,219.8L199.4,219.2L199.9,218.7L200.8,218.3L201.3,217.8L201.3,217.2L202.4,215.7L204.5,213.5L206.5,212.2L208.4,212L210.1,211.5L211.8,210.8L213,209.8L213.8,208.3L215.1,207.5Z" fill="#A99EF2" stroke="#C9C4DA" strokeWidth="0.8" />
          <path d="M148.7,151.3L151.2,150.8L153.6,150.3L156.3,149.9L158.5,149.5L159.1,149.4L164.4,149.8L166.7,150.1L167.5,150.4L168.5,151.2L170.5,153.2L170,153.1L166.4,153.5L165,154L162,156.3L161.4,156L160.7,155.5L160.1,155.4L158.7,156L157.4,156.6L155.9,157.5L154.7,158.4L154.3,158.9L152.4,160.8L151.8,161.1L151.3,161.3L151.1,161.2L150.8,160.4L149.7,158.5L147.8,156L147.3,155.7L146.9,155.7L145.5,155.8L141.5,156.5L138.1,157.1L132.9,158.1L127.4,158.9L123.9,159.4L121,159.5L121,162L121,167L121,172L121,177L121,182L121,187L121,192L121,197.1L121,202.2L121,204.4L120.9,204.8L119.2,204.8L115.3,204.8L112.1,204.8L109.5,204.8L109.5,207.9L109.5,211.4L109.5,215L109.5,218.6L109.5,222.2L109.5,225.8L109.5,229.5L109.5,233.1L109.5,236.7L109.5,239.5L109.5,239.8L109.5,245.1L109.5,250.8L109.5,256.5L109.5,262.2L109.5,268L109.5,273.8L109.5,279.6L109.5,285.4L109.5,287.2L108.3,287.2L105.9,288L104.4,288.9L103.7,290L102.8,290.7L101.8,291L101.3,291.5L101.4,292.5L101,293.2L100,293.7L98.4,293.5L96.3,292.8L93.5,292.6L90.2,293L87.8,292.8L86.3,292L84.8,291.5L83.1,291.4L82.2,291.1L80.2,290.5L79.9,289.5L79.7,288.7L79.1,287.9L79,287.3L79.4,286.8L79.5,286L79.2,284.9L78.7,284.3L77.9,284.4L77.4,283.9L77.2,283.1L76.8,282.4L75.7,281.7L74.3,282.2L73.6,283L73.2,284.2L72.9,284.8L72.7,285.8L72.6,286.5L72.3,287.3L71.9,287.6L71.5,287.4L70.8,287.7L69.1,288.8L68.7,289.4L67.4,288.4L63.6,284.4L62.3,283.3L60.3,280.9L55.9,273.3L55.3,271.9L54.5,268.3L53.5,265.6L53.4,264L53.8,263.1L53.6,262L53.1,260.9L51.6,259.5L51.2,254.9L50.2,251.9L50.4,249.4L49.9,247.2L49.9,245.8L50.1,243L49.3,239.9L47.7,236.9L46.2,232.5L46,230.6L46.1,225.4L45.9,223.3L45.9,220.9L45.3,218.3L45.1,216.9L45.5,215.8L45.7,216.2L46.1,216.4L46.4,214.9L46.5,213.6L45.8,210.4L44.1,207.2L40.1,201.9L39.1,200L38.6,198.3L34.1,191.4L32.2,186.5L30.8,182.4L29.3,180.4L22.6,166.9L21.1,164.8L18.4,162.3L17.8,161.4L16.7,159L14.8,155.7L14.3,152.7L14.1,149.2L14.3,146.6L16.2,146.3L17.5,145.6L18.7,145.5L19.8,146.1L21,146.1L21.5,146.1L23.7,146.1L24.9,145.5L26.4,144.9L27.2,144.3L28.4,143.7L30.1,143.2L30.9,143.2L32,143.4L33.5,143.6L34.4,144L35.4,145.3L36.9,146.4L38,147L39.3,147.9L39.7,148.3L40.3,148.4L40.6,148.5L43,148.4L45.2,148.2L47.6,148.2L52,148.3L56.4,148.3L60.8,148.3L65.2,148.3L69.6,148.3L74.1,148.3L78.5,148.3L82.9,148.3L84.7,148.3L87.9,148.3L91.2,148.4L91.5,148.4L91.9,148.7L92.2,148.9L93.4,150.4L94.9,152.1L96.2,152.8L97.7,153.3L99,153.5L100.4,153.3L102.5,153.5L105.6,154.1L108.7,154.2L112,154L114.2,154.3L115.6,155.1L116.9,155.6L118.3,155.9L120.2,155.7L122.6,155.1L124.6,155.2L125.5,155.7L126.1,155.7L129.5,155L132.4,154.5L136.6,153.7L140,153L145.1,152Z" fill="#FFFFFF" stroke="#C9C4DA" strokeWidth="0.8" />
          <path d="M240,209.9L241.7,208.6L243.3,206.8L245.2,204.6L247,202.7L248.5,201.1L250.5,198.8L252.6,196.6L253.1,196.3L253.3,196.1L252.4,194.1L253.8,191.8L253.8,190.3L253.8,188.9L254,188.2L254.4,187.6L256.1,186.4L257.3,184.5L258.3,182.8L259.8,179.9L259.9,179.2L259.9,178.5L259.5,177.6L258.6,176L257.9,174.7L257.3,172.6L257.9,170.8L258.1,169.7L258.1,169.1L257.8,168.6L257.1,168.1L256.6,167.9L256.4,167.1L256.4,166.2L256.6,165.7L258.2,165L258.5,164.5L258.7,164L258.7,163.4L259.2,161.7L259.8,160L259.8,159.5L259.6,159L259.4,158L259.3,156.7L259.3,152.8L259.6,148.8L259.5,146.6L258.5,144L258.4,142.2L259.1,140.9L259.3,140.1L258.7,140L257.6,139.9L256.8,139.7L255.6,138.6L253.5,137.7L251.1,136.9L247.6,136.7L244.7,134.1L242.4,133.7L241.7,133.3L239.5,131.8L236.1,131.7L232.5,131.5L230.2,131.4L229.9,131.2L229.8,129.1L229.8,127.2L229.6,125.6L229.2,123.7L228.7,123L228.1,121.7L227.8,120.3L227.7,119.7L227.9,119.4L230.4,118.4L231.4,117.9L233,117.4L235.8,116.6L238.3,115.9L240.5,115.2L243,114.5L244,114L245.2,113.5L248.1,112.5L248.9,112.2L250.6,111.7L251.4,111.4L254.7,110.3L258.4,109L259.7,108.6L262.2,107.8L262.7,108.1L264.3,111.1L265.7,112.8L267.2,114.4L267.4,114.3L267.9,113.9L268.6,113.8L271,113.4L272,113.4L272.6,113L273.8,112.6L275.2,112.5L275.7,112.7L277.2,114.7L277.4,116.3L277.8,118.6L277.8,119.7L277.8,121.2L277.6,123.1L276.4,125.2L276.2,126.3L275.5,128L274.6,128.8L274.2,129.5L274.3,130.2L274.7,130.7L275.7,131.8L276,132.5L276,133.1L276,133.9L276.2,134.5L276.5,134.8L277.5,135.4L278.5,136.7L280.2,138.3L282.2,140.7L283.1,141.4L283.9,141.5L284.2,142.3L284,143.2L283.4,143.8L283.7,144.5L284,144.9L284.4,145.1L285.3,145.1L286.1,145L286.3,144.7L286.2,141.2L285.6,139.2L285,138.4L284.9,138.3L285.1,137.6L285.7,136L286.3,134.5L286.7,133.8L287.1,133.4L289.9,133L291.1,132.7L291.6,132.2L292.1,131L292.4,127.7L292.5,124.5L292.2,122.7L292.6,119.9L293.3,118.2L292.9,117.9L292.7,115.6L290.9,113.1L288.6,110L287.3,108.3L285.8,106.4L283.1,103.3L281.9,102.3L281.2,101.8L279,101.5L278.5,100.9L277.9,100L277.7,98.3L277.7,97L277.4,94.8L277,91.8L276.8,90.9L276.1,88.6L275.6,86.4L275.5,85.8L275.7,85.3L276.7,83.7L277.5,82.6L277.8,81.9L278.4,80.2L278.5,79.4L279,79L280.9,78.9L282.5,78.9L285,78.9L287.8,79L288.1,79L288.8,79.2L289.4,79.2L290.2,79L291.1,78.4L292,77.4L293.5,77.5L295.4,78.4L296.5,79.3L296.7,80L298,80.4L300.5,80.5L302.3,80.2L303.4,79.3L304.6,78.8L305.8,78.8L306.7,79.1L307.4,79.7L308.6,80.2L310.3,80.5L312.3,80.1L314.4,78.9L315.6,77.8L315.9,76.6L316.3,75.8L316.7,75.6L317.8,75.4L319.6,75.4L321.2,75.8L323.3,77L324.6,76.2L326.8,74.8L329,74.1L331.1,74.1L332.8,73.5L334.2,72.5L335.6,71.8L337.2,71.6L338.6,71.1L340.5,70L342.6,68.4L344.7,66.8L346,65.8L346.6,67L347.7,68.1L347.1,68.8L346.3,69.3L347.6,70.1L346.6,71.3L346.5,72.1L346.8,72.4L347,72.9L346.4,74.2L345.5,75.2L345.3,76L346.1,77.4L345.7,79.8L346.4,82.1L346.6,83.2L346.8,83.9L346.5,85.3L346.6,87.6L346.7,88.5L346.3,89.7L347,90.1L347.4,91.4L347.3,92.9L347.1,93.6L345.9,94.6L345.7,95L345.7,95.5L347.2,95.5L347.3,96.4L347.2,97.1L347.3,98.4L347.1,99.2L347.4,100.2L347,101.2L347.1,102L347.1,103.1L347.5,105.8L347.6,109.1L347.6,109.6L348.2,110L348.9,110.1L348.9,111.1L348.1,112.3L348,113L348.1,114L349.1,112.6L349.6,112.6L350.1,113.2L350.1,114L350.2,114.4L350.1,115.2L350.4,116.2L350.3,117L349.6,117.6L348.8,118.7L348.6,119.7L348.7,120.3L348.1,120.5L347.8,120.9L348.2,121.8L348.2,122.6L347.1,125.2L344.3,128.7L343.1,129.9L341.9,131.3L341.9,131.8L341.8,132.3L340.5,134.2L339.1,134.5L338.2,135.1L338.9,136.8L338,137.1L336.3,138.5L331.9,141L331.2,141.6L330.1,143.2L328.6,143.6L327.8,144.1L326.3,144.2L325.8,144.1L325.3,144.2L324.9,144.5L322,145.6L319.2,146.5L318.6,146.9L318.1,147.4L315.7,148.3L311.9,150.5L308.9,152.5L306.6,154.6L306,154.9L305.3,155.6L305.1,156.6L304.9,157.2L303.2,159.4L300.7,162L300.2,162.7L299.2,164.1L299.2,165L298.3,165.3L297.5,164.4L297.2,166.1L296.6,166.3L295.9,165.9L294.3,166.8L292.8,167.8L290.5,169.8L287.2,173.9L282.3,177.8L281.7,177.9L281.2,177.9L279.7,176.5L278.9,176.4L279.6,177.2L280.1,177.9L280,179.2L280,181.2L279.5,185.1L279.5,185.9L280.2,187L281.5,188.3L282.7,190L284.3,194.8L284.4,197.3L286,200.5L286.1,201.9L286.7,205.3L286.7,208.1L286.6,209.8L287.4,210.5L287.6,209.9L287.6,208.8L287.8,207L288.2,206.3L288.6,206.4L288.8,207.2L289.1,207.9L289.2,208.6L289.2,209.5L288.6,213L288.8,214.5L289.6,216.9L288.6,219.7L287.3,226.2L287.2,227.4L287.5,227.9L288.3,228L288.5,227.2L289,227.2L289.2,227.7L288.6,230.8L288,232.1L285.9,235.4L284.7,236.8L282.8,238.2L278.4,240.3L269.5,243.5L265.9,245L263.9,246L259.4,248.9L257.4,250.8L256.6,253.1L255.8,254.2L255.1,255.5L255.8,256.6L256.4,257.5L257.2,258L257.6,258.5L258.1,258.9L258.6,257.1L258.9,256.5L259.3,256.5L259.1,258.7L258.5,266.1L258.5,266.4L257.3,266.4L255.1,266.4L253.8,266.5L252.4,266.5L250.6,266.2L249.6,266.2L249.5,262.1L249.2,261.2L248.9,259.9L248.8,259L249,258.2L249.1,256.8L249,255.7L247.9,255.1L247.7,254.9L247.4,253.9L247.4,252.5L248.1,250.7L248.1,247.2L248.2,246L248.1,243.6L248.1,240.6L248.1,238L248.1,235.8L247.9,234.7L247.7,234.1L247.2,232.9L246.7,230.4L246,228.6L245.1,227.3L244.8,226.7L244.5,225.8L243.7,224.3L243,223.4L242.9,222.7L242.9,220.8L242.1,217.5L241.6,215.1L240.8,212.5L240.2,210.8L240.1,210.5Z" fill="#A99EF2" stroke="#C9C4DA" strokeWidth="0.8" />
          <path d="M170.5,153.2L170.2,153.8L170,154.6L170.2,155.3L170.7,156.2L171.4,156.9L171.9,157.4L172.5,158.5L173.1,159.9L173.9,161L176.2,163.6L176.5,164.5L176.8,165.4L178.3,167.1L178.5,167.7L178.4,168.8L179.9,172.4L180.9,174.4L181.8,174.8L184.5,177L186.8,178.8L189.6,180L191.6,180.8L192.6,181.3L193.1,181.9L193.5,183L193.7,184.8L193.8,186L196,185.9L197.8,186.1L198.4,186.3L198.6,186.6L198.6,187.4L198.6,188.6L198.7,189.5L198.5,190.6L198.3,191.7L198.3,193.2L198.6,193.8L200.3,195.7L201,196.9L201.8,198.7L202.3,199.3L202.6,199.5L204.2,199.7L208.2,200.5L210.7,201.2L212.7,201.9L213.5,202.1L213.9,202.3L214.1,202.5L213.8,204.1L213.9,204.6L214.1,205.1L214.5,205.4L214.9,205.7L216.4,205.8L217.3,206.8L217.8,207.3L215.1,207.5L213.8,208.3L213,209.8L211.8,210.8L210.1,211.5L208.4,212L206.5,212.2L204.5,213.5L202.4,215.7L201.3,217.2L201.3,217.8L200.8,218.3L199.9,218.7L199.4,219.2L199.3,219.8L198.8,220.1L198,220.1L197.4,220.5L197.1,221.4L196.3,222L195.1,222.2L194.1,222.7L193.3,223.5L192.7,223.9L192.2,223.9L191.5,224.6L190.4,226.2L190.2,226.9L188.7,233L187.8,233.7L186.1,234.9L184.8,236.4L184.2,237.3L183.6,237.7L180.5,238.4L179.3,238.8L178,239.4L177.6,239.9L177.3,241.8L176.4,244.5L175.6,246.5L175.1,248.2L174.2,250.4L173.4,251.1L172.6,251.8L171.4,252.1L169.9,252.3L168.5,252.2L167.5,252.3L166,253L164.5,253.1L162.3,252.6L160.5,252.2L159.7,252.1L158.1,250.7L157.1,250.7L155.6,250.6L154.7,250.3L153.9,249.6L152.1,248.2L150.4,247L148.8,246.3L147.4,246L146.1,246.3L145,246.6L144.6,246.8L143.8,247.4L143,248.5L142.3,250.2L142,251.3L141.2,253.6L140.2,256.3L139.7,257.1L139.1,257.7L138.2,258.2L135.3,260.4L133.9,262.9L132.9,263.6L131.8,264L130.9,264.2L130.4,264.6L129.8,265.8L129.3,266.3L128.7,266.4L127,266.3L126.5,266.2L122.1,266.4L120.7,266L119.8,265.8L118.3,266.4L117.6,266L117.1,265L116.9,262.9L116.9,261.1L117.8,259.8L118.4,258.8L119.1,257.5L119.2,257L119.1,256.5L118.9,255.4L118.9,254.3L117.9,252L116.7,248.9L115.2,245.4L114.7,244.5L113.7,243L110,240.2L109.5,239.8L109.5,239.5L109.5,236.7L109.5,233.1L109.5,229.5L109.5,225.8L109.5,222.2L109.5,218.6L109.5,215L109.5,211.4L109.5,207.9L109.5,204.8L112.1,204.8L115.3,204.8L119.2,204.8L120.9,204.8L121,204.4L121,202.2L121,197.1L121,192L121,187L121,182L121,177L121,172L121,167L121,162L121,159.5L123.9,159.4L127.4,158.9L132.9,158.1L138.1,157.1L141.5,156.5L145.5,155.8L146.9,155.7L147.3,155.7L147.8,156L149.7,158.5L150.8,160.4L151.1,161.2L151.3,161.3L151.8,161.1L152.4,160.8L154.3,158.9L154.7,158.4L155.9,157.5L157.4,156.6L158.7,156L160.1,155.4L160.7,155.5L161.4,156L162,156.3L165,154L166.4,153.5L170,153.1Z" fill="#FFFFFF" stroke="#C9C4DA" strokeWidth="0.8" />
          {/* Routes */}
          <path d="M202.6,258 Q91.7,172.9 31.5,46.8" fill="none" stroke="#6E6E76" strokeWidth="2" strokeDasharray="6 5" strokeLinecap="round" opacity={dim('AO')} />
          <path d="M202.6,258 Q232.5,210.0 237.3,153.6" fill="none" stroke="#6E6E76" strokeWidth="2" strokeDasharray="6 5" strokeLinecap="round" opacity={dim('ZW')} />
          <path d="M202.6,258 Q256.9,191.8 269,107.1" fill="none" stroke="#5B4BC4" strokeWidth="2.5" strokeDasharray="6 5" strokeLinecap="round" opacity={dim('MW')} />
          <path d="M202.6,258 Q228.1,243.4 255,255" fill="none" stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" opacity={dim('MZ')} />
        </svg>
        {/* Labels */}
        <span style={{ position: 'absolute', left: 159.4, top: 308.8, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 700, letterSpacing: '1.4px', color: '#18181B', opacity: 0.7, whiteSpace: 'nowrap' }}>SOUTH AFRICA</span>
        <span style={{ position: 'absolute', left: 308.3, top: 180.5, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 700, letterSpacing: '1.4px', color: '#18181B', opacity: 0.7, whiteSpace: 'nowrap' }}>MOZAMBIQUE</span>
        <span style={{ position: 'absolute', left: 220.6, top: 168.2, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 700, letterSpacing: '1.4px', color: '#18181B', opacity: 0.7, whiteSpace: 'nowrap' }}>ZIMBABWE</span>
        <span style={{ position: 'absolute', left: 84.3, top: 84, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 700, letterSpacing: '1.4px', color: '#18181B', opacity: 0.7, whiteSpace: 'nowrap' }}>ANGOLA</span>
        <span style={{ position: 'absolute', left: 310.7, top: 80.4, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 700, letterSpacing: '1.4px', color: '#18181B', opacity: 0.7, whiteSpace: 'nowrap' }}>MALAWI</span>
        {/* City dots */}
        <span style={{ position: 'absolute', left: 195.6, top: 251, width: 10, height: 10, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
        <span style={{ position: 'absolute', left: 248, top: 248, width: 10, height: 10, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
        <span style={{ position: 'absolute', left: 263, top: 101.1, width: 8, height: 8, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
        <span style={{ position: 'absolute', left: 231.3, top: 147.6, width: 8, height: 8, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
        <span style={{ position: 'absolute', left: 25.5, top: 40.8, width: 8, height: 8, borderRadius: '50%', background: '#18181B', border: '2px solid #fff' }} />
        {/* City labels */}
        <span style={{ position: 'absolute', right: 165.4, top: 249, fontSize: 12, fontWeight: 600, color: '#18181B', whiteSpace: 'nowrap' }}>Johannesburg</span>
        <span style={{ position: 'absolute', left: 265, top: 246, fontSize: 12, fontWeight: 600, color: '#18181B', whiteSpace: 'nowrap' }}>Maputo</span>
        <span style={{ position: 'absolute', right: 99, top: 98.1, fontSize: 12, fontWeight: 600, color: '#18181B', whiteSpace: 'nowrap' }}>Lilongwe</span>
        <span style={{ position: 'absolute', right: 130.7, top: 144.6, fontSize: 12, fontWeight: 600, color: '#18181B', whiteSpace: 'nowrap' }}>Harare</span>
        <span style={{ position: 'absolute', left: 41.5, top: 37.8, fontSize: 12, fontWeight: 600, color: '#18181B', whiteSpace: 'nowrap' }}>Luanda</span>
      </div>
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

const RING_LILAC = '#D6D0FA'
const RING_VIOLET = '#8A7EDB'
const RING_CHARCOAL = '#3D3D45'

const RingClock = ({ activeStage, onSelectStage }: { activeStage: number; onSelectStage: (s: number) => void }) => {
  const size = 220
  const cx = size / 2
  const cy = size / 2
  const r = 85
  const strokeWidth = 28
  const gapDegrees = 4

  const arcPath = (startAngle: number, endAngle: number) => {
    const start = { x: cx + r * Math.sin((startAngle * Math.PI) / 180), y: cy - r * Math.cos((startAngle * Math.PI) / 180) }
    const end = { x: cx + r * Math.sin((endAngle * Math.PI) / 180), y: cy - r * Math.cos((endAngle * Math.PI) / 180) }
    const largeArc = endAngle - startAngle > 180 ? 1 : 0
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`
  }

  const arcs = [
    { start: 0 + gapDegrees / 2, end: 90 - gapDegrees / 2, color: RING_LILAC, label: '0–6h' },
    { start: 90 + gapDegrees / 2, end: 225 - gapDegrees / 2, color: RING_VIOLET, label: '6–15h' },
    { start: 225 + gapDegrees / 2, end: 360 - gapDegrees / 2, color: RING_CHARCOAL, label: '15–24h' },
  ]

  const stageNames = ['Before rate lock', 'Mozambique leg', 'South African leg']
  const stageHours = ['0–6h', '6–15h', '15–24h']

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible' }}>
        {arcs.map((arc, i) => (
          <path
            key={i}
            d={arcPath(arc.start, arc.end)}
            fill="none"
            stroke={arc.color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            opacity={activeStage === i ? 1 : 0.25}
            style={{ cursor: 'pointer', transition: 'opacity 0.2s' }}
            onClick={() => onSelectStage(i)}
          />
        ))}
        {/* Hour markers */}
        <text x={cx} y={28} textAnchor="middle" fontSize={11} fontWeight={600} fill="#5E5E66">0h</text>
        <text x={size - 20} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill="#5E5E66">6h</text>
        <text x={cx} y={size - 16} textAnchor="middle" fontSize={11} fontWeight={600} fill="#5E5E66">12h</text>
        <text x={22} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill="#5E5E66">18h</text>
        {/* Center text */}
        <text x={cx} y={cy - 6} textAnchor="middle" fontSize={22} fontWeight={600} fill={CHARCOAL}>{stageHours[activeStage]}</text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize={12} fontWeight={500} fill={MUTED}>{stageNames[activeStage]}</text>
      </svg>
    </div>
  )
}

const UseOfFundsBar = ({ label, amount, percent, maxPercent, color = '#B8AFF5' }: { label: string; amount: string; percent: number; maxPercent: number; color?: string }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}>
      <span>{label}</span>
      <span style={{ whiteSpace: 'nowrap' }}><b style={{ fontWeight: 600 }}>{amount}</b> <span style={{ color: '#5E5E66' }}>· {percent}%</span></span>
    </div>
    <div style={{ height: 10, background: '#fff', borderRadius: 4, overflow: 'hidden' }}>
      <div style={{ width: `${(percent / maxPercent) * 100}%`, height: '100%', background: color, borderRadius: 4 }} />
    </div>
  </div>
)

export default function YziPage() {
  const [floatVal, setFloatVal] = useState(200)
  const [rotVal, setRotVal] = useState(50)
  const [propVal, setPropVal] = useState(80)
  const [feeVal, setFeeVal] = useState(3)
  const [opex, setOpex] = useState(120)
  const [bank, setBank] = useState(2)
  const [stage, setStage] = useState(0)
  const [ringStage, setRingStage] = useState(1)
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
        <header className="yzi-fixed-header">
          <div
            style={{
              maxWidth: 1040,
              margin: '0 auto',
              padding: '16px clamp(16px, 4vw, 40px)',
              boxSizing: 'border-box',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <Link
              href="https://www.mozpaga.xyz"
              aria-label="PAGA home"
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
            </Link>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <PillButton href="https://drive.google.com/drive/folders/1sJPX6tmiJZB3CUZrHYrEpYGnNoVeTYOs?usp=sharing">
                License
              </PillButton>
              <PillButton href="https://youtu.be/e8TitsSEn58" variant="dark">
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
              <div style={{ display: 'flex', alignItems: 'center', paddingTop: 6 }}>
                <img src="/assets/flags/mz.png" alt="Mozambique" style={{ width: 36, height: 36, borderRadius: '50%', border: '2px solid #fff', objectFit: 'cover' }} />
                <img src="/assets/flags/za.png" alt="South Africa" style={{ width: 36, height: 36, borderRadius: '50%', border: '2px solid #fff', objectFit: 'cover', marginLeft: -10 }} />
                <img src="/assets/flags/mw.png" alt="Malawi" style={{ width: 36, height: 36, borderRadius: '50%', border: '2px solid #fff', objectFit: 'cover', marginLeft: -10, opacity: 0.55 }} />
                <img src="/assets/flags/zw.png" alt="Zimbabwe" style={{ width: 36, height: 36, borderRadius: '50%', border: '2px solid #fff', objectFit: 'cover', marginLeft: -10, opacity: 0.3 }} />
                <img src="/assets/flags/ao.png" alt="Angola" style={{ width: 36, height: 36, borderRadius: '50%', border: '2px solid #fff', objectFit: 'cover', marginLeft: -10, opacity: 0.14 }} />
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
              <SectionNumber num="01" label="Summary" matchReference />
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
                  title="PAGA is 100% founder-owned."
                  description={<>PAGA operates through Econometrica (Pty) Ltd, a new and independent company that owns its technology and IP. A prior company was dissolved in December 2024; its investors hold no equity or claims in PAGA. NASASA Bank holds FSP 52815, and Econometrica operates under it as a <b style={{ fontWeight: 600 }}>juristic representative</b>, under an exclusive five-year sponsorship. Earlier work taught us that bank settlement, not stablecoin transfer, is the binding constraint on cross-border payments.</>}
                />
                <ShortAnswerCard
                  href="#capital"
                  title="Float binds first, then bank allocation."
                  description="Demand exceeds what we accept. A US$200k proprietary float requires 50 quarterly rotations to deliver US$10m, against approximately 110 today. External USDC funds incremental capacity."
                />
                <ShortAnswerCard
                  href="#fees"
                  title="The economics hold at 2–3%."
                  description="At US$40m annual volume we break even below a 2.5% fee, and a 3% fee yields US$205k operating profit before tax. Real-time FX monitoring can improve allocation discipline, but it does not create dollars or guarantee delivery. The capacity model is built to learn bank capacity from settlement outcomes, not relationships. We already settle neighbouring corridors manually; the raise funds their automation, starting with Malawi."
                />
              </div>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: MUTED, margin: 0 } as CSSProperties}>
                NASASA’s signed confirmation accompanies this document. Supporting documentation is available in the{' '}
                <a href="https://drive.google.com/drive/folders/1fFuCeXimDqU645b8JfroxY2Upt_CxMYj?usp=sharing" style={{ color: '#5B4BC4' }}>
                  data room
                </a>
                .
              </p>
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
              <SectionNumber num="02" label="Ownership and licensing" matchReference />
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
                PAGA operates through Econometrica (Pty) Ltd (2026/785154/07), a wholly new company owned by co-founders Ygor and Omar Francisco. Econometrica owns PAGA’s technology and IP.
              </p>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                As of December 2024, the prior company has been dissolved. No assets, IP or liabilities transferred to PAGA. Neither Alliance DAO nor any other investor from that company holds equity, contractual rights or claims against PAGA. I remain on good terms with Alliance and would welcome them in our seed round.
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
                NASASA Network Agency (Pty) Ltd holds FSP 52815. Econometrica operates as its appointed juristic representative under mandate for approved financial services.
              </p>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                This sits within a binding, exclusive five-year institutional sponsorship agreement with the National Stokvel Association of South Africa (NASASA), running to 26 July 2031. NASASA cannot withdraw sponsorship for convenience or sponsor competing platforms within the same approved scope.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <div style={{ background: LILAC_BG, borderRadius: 24, padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>NASASA Financial Co-operative</span>
                  <span style={{ fontSize: 15, lineHeight: 1.55, color: MUTED, textWrap: 'pretty' } as CSSProperties}>
                    Holds registration CFI0024, granted by the Prudential Authority on 16 February 2021, and reports to it quarterly.
                  </span>
                </div>
                <div style={{ background: LILAC_BG, borderRadius: 24, padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>NASASA Transformation Fund</span>
                  <span style={{ fontSize: 15, lineHeight: 1.55, color: MUTED, textWrap: 'pretty' } as CSSProperties}>
                    The obligor under our conditional US$250k revolving settlement undertaking.
                  </span>
                </div>
              </div>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: MUTED, margin: 0 } as CSSProperties}>
                NASASA’s signed confirmation is attached. The licences, registrations and sponsorship agreement are in the{' '}
                <a href="https://drive.google.com/drive/folders/1sJPX6tmiJZB3CUZrHYrEpYGnNoVeTYOs?usp=sharing" style={{ color: '#5B4BC4' }}>
                  licensing and sponsorship folder
                </a>{' '}
                of the data room.
              </p>
            </div>
          </section>

          {/* Section: What earlier work taught us */}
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
                  What earlier work taught us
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
                Moving stablecoins was the easy part. We served retail customers using USDC and relied on fiat partners to complete settlement. Three lessons shaped PAGA:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <NumberedPoint num={1}>
                  <b style={{ fontWeight: 600 }}>Settlement is the constraint.</b> As payment sizes grew, banks systematically failed to deliver high-value payments within 30 days. Major off-ramp providers requested USD deposits. Stablecoins solved transfer, not settlement.
                </NumberedPoint>
                <NumberedPoint num={2}>
                  <b style={{ fontWeight: 600 }}>Intermediaries compound risk.</b> Human agents add counterparty and AML risk, take considerable margin and add administration costs that become untenable at scale. Bank APIs are often absent, which slows roll-out. PAGA settles through its own accounts at regulated banks, using the banks’ existing workflows.
                </NumberedPoint>
                <NumberedPoint num={3}>
                  <b style={{ fontWeight: 600 }}>Compliance extends to the border.</b> In Mozambique, commercial imports require a bank-approved ‘Termo de Compromisso’ linked to the customs declaration. In Angola, merchandise import settlements go through banks, which release the customs-clearance documents only after the documentary requirements are met. Malawi’s central bank has announced bank-transfer verification at import clearance offices. A stablecoin transfer alone cannot satisfy these documentary requirements.
                </NumberedPoint>
              </div>
              <HighlightBox>
                <span style={{ fontSize: 13, fontWeight: 500, opacity: 0.7 }}>Where stablecoins fit</span>
                <span
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    lineHeight: 1.35,
                    letterSpacing: '-0.2px',
                    textWrap: 'pretty',
                  } as CSSProperties}
                >
                  PAGA keeps settlement inside the banks and uses stablecoins where they are strongest, as programmable capital.
                </span>
              </HighlightBox>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                The capacity model is built to infer hidden liquidity across regulated banks, partition large payments across routes and rebalance capital. The live desk still selects routes from its current rules. The mathematics extends Pickhardt and Richter’s Lightning Network routing research to correlated bank liquidity, delayed settlement and capital controls. I published it in{' '}
                <a href="https://zenodo.org/records/24773733" style={{ color: '#5B4BC4' }}>
                  <i>Settlement Under Hidden Liquidity</i>
                </a>
                .
              </p>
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
              <SectionNumber num="03" label="Capital efficiency" matchReference />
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
                Float binds first, followed by the dollar allocation our accounts can secure from banks. Our five operators routinely request larger payments than we accept. Movitel, Mozambique’s largest mobile operator with 11.7 million subscribers, has asked us to provide wholesale settlement from 2027 (contact Francisco Chate, its Executive Director, on +258 84 398 7358).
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
                Why our float is still approximately US$10k
              </h3>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Because banks provide the underlying settlement liquidity. Our float backs delivery commitments and determines how much concurrent settlement risk we accept. On that base, we delivered US$1.5m, generated US$153k in revenue and settled every customer payment within 18 hours. Surplus went to reserves first.
              </p>

              {/* Table 1: Operating surplus and reserves */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Table 1 · Operating surplus and reserves</span>
                  <span style={{ fontSize: 12, color: '#6E6E76' }}>US$, August–November 2026</span>
                </div>
                <Table>
                  <thead>
                    <tr>
                      <th scope="col">August–November 2026</th>
                      <th scope="col" style={{ textAlign: 'right' }}>US$</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>Revenue</th>
                      <td style={{ textAlign: 'right' }}>152,647</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>Estimated bank costs</th>
                      <td style={{ textAlign: 'right' }}>(30,000)</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>Operating expenditure</th>
                      <td style={{ textAlign: 'right' }}>(40,000)</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 600 }}>Operating surplus</th>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>82,647</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>Six-month operating reserve</th>
                      <td style={{ textAlign: 'right' }}>(60,000)</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>Existing proprietary float</th>
                      <td style={{ textAlign: 'right' }}>(10,000)</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Headroom before tax and risk provisions</th>
                      <td style={{ textAlign: 'right' }}>12,647</td>
                    </tr>
                  </tfoot>
                </Table>
              </div>

              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Our NASASA agreement provides for a minimum deposit equivalent to eight weeks of operating expenses, subject to eligibility. Our treasury policy retains six months, including that amount.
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
                The aggregate market is substantially larger than our immediate ambitions
              </h3>

              {/* Table 2: PAGA against Mozambique’s bank FX flow */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Table 2 · PAGA against Mozambique’s bank FX flow</span>
                  <span style={{ fontSize: 12, color: '#6E6E76' }}>Bank FX sales: Bank of Mozambique data, January–November 2026, annualised</span>
                </div>
                <Table>
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: '44%' }}></th>
                      <th scope="col" style={{ width: '22%', textAlign: 'right' }}>Annual volume</th>
                      <th scope="col" style={{ width: '34%', textAlign: 'right', whiteSpace: 'nowrap' }}>Share of bank FX sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>PAGA today, annualised</th>
                      <td style={{ textAlign: 'right' }}>~US$4.5m</td>
                      <td style={{ textAlign: 'right' }}>~0.05%</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>PAGA target</th>
                      <td style={{ textAlign: 'right' }}>US$40m</td>
                      <td style={{ textAlign: 'right' }}>~0.5%</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>South Africa corridor imports</th>
                      <td style={{ textAlign: 'right' }}>~US$2.3bn</td>
                      <td style={{ textAlign: 'right' }}>~27%</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>Mozambique bank FX sales to clients</th>
                      <td style={{ textAlign: 'right' }}>~US$8.6bn</td>
                      <td style={{ textAlign: 'right' }}>100%</td>
                    </tr>
                  </tbody>
                </Table>
              </div>

              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Banks ration dollars across accounts through queues and internal policy decisions. Our eventual ceiling is the allocation accessible through our accounts and payment rails. This is why the engine evaluates 22,400 potential paths across 15 banks. We will measure that ceiling directly through changes in fill rates as payment sizes increase.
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
                The US$500k
              </h3>

              {/* Figure 1: Use of the US$500k raise */}
              <div
                style={{
                  background: LILAC_BG,
                  borderRadius: 24,
                  padding: 'clamp(16px, 4vw, 24px)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Figure 1 · Use of the US$500k raise</span>
                  <span style={{ fontSize: 12, color: '#6E6E76' }}>Bar length relative to the largest allocation</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <UseOfFundsBar label="Proprietary settlement float" amount="US$200k" percent={40} maxPercent={40} color="#5B4BC4" />
                  <UseOfFundsBar label="First-loss capital and liquidity reserves" amount="US$100k" percent={20} maxPercent={40} color="#B8AFF5" />
                  <UseOfFundsBar label="USDC facility, legal structuring and compliance" amount="US$100k" percent={20} maxPercent={40} color="#B8AFF5" />
                  <UseOfFundsBar label="Engineering and operations" amount="US$75k" percent={15} maxPercent={40} color="#B8AFF5" />
                  <UseOfFundsBar label="Second-corridor validation" amount="US$25k" percent={5} maxPercent={40} color="#B8AFF5" />
                </div>
              </div>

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
                A US$200k float needs 50 rotations a quarter to settle US$10m, or approximately 43 hours per rotation. Today, our delivered volume represents approximately 110 rotations of working float per quarter. Our immediate objective is US$10m quarterly and ten paying operators. At sufficient bank allocation, we can achieve both without external USDC.
              </p>

              {/* Tool 1: Float × Rotations */}
              <ToolBox>
                <ToolHeader
                  label="Try it"
                  title="Float × rotations = settlement capacity"
                  description="Quarterly volume is the float multiplied by how many times it turns. A quarter is taken as 2,160 hours."
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <ToggleButton label="Today · ~US$10k × ~110" active={floatVal === 10 && rotVal === 110} onClick={presetToday} />
                  <ToggleButton label="Target · US$200k × 50" active={floatVal === 200 && rotVal === 50} onClick={presetTarget} />
                </div>
                <SliderControl
                  id="float"
                  label="Working float"
                  value={floatVal}
                  displayValue={floatVal >= 1000 ? `US$${(floatVal / 1000).toFixed(1)}m` : `US$${floatVal}k`}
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
                External capital allows us to accept additional payments beyond what our own balance sheet can prudently support. Consider a US$100k settlement cycle that banks can execute in full, where our proprietary capacity covers US$80k.
              </p>

              {/* Tool 2: US$100k Settlement Cycle */}
              <ToolBox>
                <ToolHeader
                  label="Try it"
                  title="One US$100k settlement cycle"
                  description="Move the slider to change how much of the cycle our own capital covers. The document’s example is US$80,000."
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
                    PAGA retains US${formatNum(keep)} of the US$8,000 margin, or {parseFloat((keep / 80).toFixed(1))}%.
                  </span>
                </HighlightBox>
              </ToolBox>

              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Providers participate exclusively in earnings attributable to capital actually deployed. As retained earnings grow our proprietary float, our dependence on external capital declines. Once bank convertibility becomes the binding constraint, we reduce external capital intake and direct expansion towards another corridor.
              </p>

              {/* Tool 3: 24-hour Ring Clock */}
              <ToolBox>
                <ToolHeader
                  label="Try it"
                  title="Who holds the metical exposure, and for how long?"
                  description="Vault providers enter only after confirmed conversion."
                />
                <div
                  className="ring-clock-layout"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 20,
                    alignItems: 'center',
                  }}
                >
                  {/* Clock in white card */}
                  <div style={{ flex: '1 1 240px', minWidth: 0, background: '#fff', borderRadius: 24, padding: 18 }}>
                    <RingClock activeStage={ringStage} onSelectStage={setRingStage} />
                  </div>
                  {/* Pills + Info Card */}
                  <div style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
                    {/* Vertical Pills in white holder */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, background: '#fff', borderRadius: 26, padding: 4 }}>
                      {[
                        { idx: 0, label: 'Before rate lock', color: RING_LILAC },
                        { idx: 1, label: 'Mozambique leg · 6–9 h', color: RING_VIOLET },
                        { idx: 2, label: 'South African leg · 6–9 h', color: RING_CHARCOAL },
                      ].map(({ idx, label, color }) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setRingStage(idx)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '0 16px',
                            minHeight: 44,
                            background: ringStage === idx ? '#18181B' : 'transparent',
                            color: ringStage === idx ? '#fff' : '#18181B',
                            border: 0,
                            borderRadius: 22,
                            font: 'inherit',
                            fontSize: 14,
                            fontWeight: 600,
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, flex: 'none' }} />
                          {label}
                        </button>
                      ))}
                    </div>
                    {/* Single Info Card for selected stage */}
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
                      <span style={{ fontSize: 13, fontWeight: 500, color: '#6E6E76' }}>
                        {stageInfo[ringStage][0]}
                      </span>
                      <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>
                        {stageInfo[ringStage][1]}
                      </span>
                      <span style={{ fontSize: 15, lineHeight: 1.55, color: '#5E5E66' }}>
                        {stageInfo[ringStage][2]}
                      </span>
                    </div>
                  </div>
                </div>
              </ToolBox>

              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                <b style={{ fontWeight: 600 }}>PAGA takes no FX position.</b> Providers retain institutional, settlement and sovereign transfer risk without direct metical exposure.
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
                Our proposed loss allocation incorporates:
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <NumberedPoint num={1}>Recovery through the underlying bank transaction.</NumberedPoint>
                <NumberedPoint num={2}>NASASA Transformation Fund’s conditional US$250k revolving settlement undertaking for eligible shortfalls.</NumberedPoint>
                <NumberedPoint num={3}>PAGA’s dedicated first-loss capital.</NumberedPoint>
                <NumberedPoint num={4}>Providers' residual exposure under the facility terms.</NumberedPoint>
              </div>

              {/* NASASA settlement undertaking card */}
              <div
                style={{
                  background: '#F4F2FB',
                  borderRadius: 24,
                  padding: '16px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <span style={{ fontSize: 15, fontWeight: 600 }}>The NASASA settlement undertaking</span>
                <p style={{ fontSize: 15, lineHeight: 1.55, color: CHARCOAL, margin: 0 }}>
                  The Fund’s undertaking requires activation and individual transaction acceptance. Once cover attaches, eligible shortfalls are payable within 24 hours of the agreed settlement deadline, without prior pursuit of the bank. The undertaking protects PAGA against eligible settlement shortfalls. External providers have no direct claim against NASASA and retain residual exposure under the facility terms.
                </p>
              </div>

              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Our first-loss capital is designed around stressed residual losses, including correlated institutional and sovereign events.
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
              <SectionNumber num="04" label="Fee compression" matchReference />
              <SidebarStatLarge label="Break-even fee, expanded opex" value="2.49%" />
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
                Still profitable at a 2.5% fee
              </h2>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: MUTED, margin: 0 } as CSSProperties}>
                PAGA remains profitable at 3% and breaks even just below 2.5% at target volume.
              </p>

              {/* Fee Tool */}
              <ToolBox>
                <ToolHeader
                  label="Try it"
                  title="Annual operating profit at any fee"
                  description="US$40m a year, before tax, settlement losses and external capital costs."
                />
                <SliderControl
                  id="fee"
                  label="Customer fee"
                  value={feeVal}
                  displayValue={`${feeVal.toFixed(1)}%`}
                  min={2}
                  max={10}
                  step={0.1}
                  onChange={setFeeVal}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 500, color: MUTED }}>Operating costs</span>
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
                    label="Fee above break-even"
                    value={`${feeVal - be < 0 ? '−' : '+'}${Math.abs(feeVal - be).toFixed(2)} pts`}
                  />
                </div>
              </ToolBox>

              {/* Table 4 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Table 4 · Annual operating profit by customer fee</span>
                  <span style={{ fontSize: 12, color: '#6E6E76' }}>At US$40m a year and 2% bank costs, before tax, settlement losses and external capital costs</span>
                </div>
                <Table>
                  <thead>
                    <tr>
                      <th scope="col">Customer fee</th>
                      <th scope="col" style={{ textAlign: 'right' }}>Current opex (US$120k)</th>
                      <th scope="col" style={{ textAlign: 'right' }}>Expanded opex (US$195k)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>10%</th>
                      <td style={{ textAlign: 'right' }}>US$3.08m</td>
                      <td style={{ textAlign: 'right' }}>US$3.005m</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>5%</th>
                      <td style={{ textAlign: 'right' }}>US$1.08m</td>
                      <td style={{ textAlign: 'right' }}>US$1.005m</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>3%</th>
                      <td style={{ textAlign: 'right' }}>US$280k</td>
                      <td style={{ textAlign: 'right' }}>US$205k</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>2.5%</th>
                      <td style={{ textAlign: 'right' }}>US$80k</td>
                      <td style={{ textAlign: 'right' }}>US$5k</td>
                    </tr>
                    <tr>
                      <th scope="row" style={{ fontWeight: 500 }}>2%</th>
                      <td style={{ textAlign: 'right' }}>−US$120k</td>
                      <td style={{ textAlign: 'right' }}>−US$195k</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Break-even fee</th>
                      <td style={{ textAlign: 'right' }}>2.30%</td>
                      <td style={{ textAlign: 'right' }}>2.49%</td>
                    </tr>
                  </tfoot>
                </Table>
              </div>

              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                The model holds annual settlement volume constant at US$40m. At 50 quarterly rotations, every US$1 of retained earnings reinvested in float supports up to US$200 in additional annual settlement volume, until bank allocation binds. The table excludes this compounding effect.
              </p>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                The expanded case treats the entire US$75k team allocation as a recurring annual expense.
              </p>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                At a 3% customer fee, reducing bank costs from 2% to 1% increases expanded-case operating profit from US$205k to US$605k. We expect greater volume to improve our negotiating position with banks, while automated execution allows throughput to grow faster than headcount.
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
                Why we consider this a stress test
              </h3>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Today’s 10% fee reflects structural scarcity and the commercial cost of delayed settlement. The scarcity is a matter of allocation, not price. The IMF notes the metical has been stable against the dollar since mid-2021 despite a de jure float. Bank of Mozambique data shows banks’ FX purchases rose by US$1.02bn this year, yet businesses still struggle to access foreign currency. The payment backlog stands at US$500–800m by World Bank and lender estimates.
              </p>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                We welcome the Bank of Mozambique’s real-time FX monitoring. It can improve allocation discipline, but it does not create additional dollars or guarantee delivery.
              </p>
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
              <SectionNumber num="05" label="Transferability" matchReference />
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
                Can the engine scale without Omar’s relationships?
              </h2>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Yes. Omar contributed four decades of experience managing fragmented bank liquidity: judging which banks would release currency, splitting payments and watching what cleared. I recognised that as a partially observable, sequential optimisation problem and encoded it into software. The live desk still selects routes from its current rules. The repo now holds the capacity model, the three ledgers and the offline controller. Testing continues before any of that sets live float. Replication requires authorised banking access, observable transactions and local regulatory permissions, not bank APIs.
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
                Three systems, and where each one stands
              </h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 12,
                }}
              >
                <div style={{ background: '#F4F2FB', borderRadius: 20, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Bayesian routing</span>
                  <span style={{ fontSize: 14, lineHeight: 1.5, color: '#5E5E66' }}>Estimates hidden, time-varying bank capacity from settlement outcomes, including the corridor regime, and splits a payment across paths that can settle before the deadline. The live desk still sends payments with its current rules.</span>
                </div>
                <div style={{ background: '#F4F2FB', borderRadius: 20, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Soft Actor-Critic reinforcement learning</span>
                  <span style={{ fontSize: 14, lineHeight: 1.5, color: '#5E5E66' }}>Sets reserves, replenishment and route budgets so settlement can continue across cycles. Training stays offline. It is not yet setting live float. Testing continues.</span>
                </div>
                <div style={{ background: '#F4F2FB', borderRadius: 20, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>LLM bank-liaison agents</span>
                  <span style={{ fontSize: 14, lineHeight: 1.5, color: '#5E5E66' }}>Execute instructions through existing banking workflows, including email. Settlement is established through deterministic reconciliation against authenticated bank evidence.</span>
                </div>
              </div>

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
                Evidence beyond Mozambique
              </h3>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                We have manual evidence across neighbouring markets and automated evidence within our first corridor.
              </p>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Our family consortium already operates across Malawi, Zimbabwe and Angola; we encounter the same settlement constraints. Several banking groups span these markets. We have operating experience and language capabilities across all three. Moreover, PAGA’s FX clients already operate and request these routes.
              </p>

              {/* Figure 3 Map */}
              <Figure3Map activeMarket={market} onSelectMarket={setMarket} />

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
                One computational problem, many corridors
              </h3>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                These markets share a common computational problem: foreign currency is allocated through regulated institutions with hidden, time-varying capacity. Local permissions and banking procedures differ, while the routing architecture remains transferable.
              </p>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                What remains to be demonstrated is automated performance outside Mozambique–South Africa. Our US$25k second-corridor budget funds that validation. During the residency we will run leave-one-bank-out tests and a controlled Malawi–South Africa pilot through live bank accounts, measuring cold-start learning, predictive calibration, settlement reliability and throughput per dollar of capital. We will benchmark manual routing against the Bayesian router with and without reinforcement learning.
              </p>
              <p style={{ fontSize: 16, lineHeight: 1.6, textWrap: 'pretty', color: CHARCOAL, margin: 0 } as CSSProperties}>
                Mozambique alone offers substantial room for growth. Geographic expansion also improves resilience and, where liquidity shocks are imperfectly correlated, increases capital utilisation across the network.
              </p>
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
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                Bank of Mozambique, statement on foreign exchange rules
              </a>
              <a
                href="https://bancomoc.mz/media/hizjcy2o/aviso-n-º-3-gbm-2024-estabelece-normas-e-procedimentos-para-a-realização-de-operações-cambiais.pdf"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                Bank of Mozambique, Notice 3/GBM/2024
              </a>
              <a
                href="https://www.dlapiperafrica.com/pt/mozambique/insights/2025/Term-of-Commitment-in-the-Import-and-Export-of-Goods-and-Merchandise"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                DLA Piper, Termo de Compromisso in the import and export of goods
              </a>
              <a
                href="https://www.rbm.mw/Home/GetContentFile/?ContentID=61432"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                Reserve Bank of Malawi, Amendment of Exchange Control Regulations, 25 March 2025, section 4
              </a>
              <a
                href="https://www.heraldonline.co.zw/key-exchange-control-regulations-on-imports/"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                Reserve Bank of Zimbabwe import rules, as reported by The Herald
              </a>
              <a
                href="https://lex.ao/docs/banco-nacional-de-angola/2021/aviso-n-o-4-21-de-14-de-abril/"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 14, lineHeight: 1.5, minHeight: 24, color: '#5B4BC4' }}
              >
                Banco Nacional de Angola, Notice 4/21, articles 4 and 10(7)
              </a>
            </div>

            {/* Sign-off */}
            <div
              style={{
                background: 'linear-gradient(160deg, #D6D0FA 0%, #C6BEF6 100%)',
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
                Happy to walk you through the live system, mathematics and settlement evidence.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 16, fontWeight: 600 }}>Ygor Francisco</span>
                <span style={{ fontSize: 14, opacity: 0.75 }}>Co-founder & CEO, PAGA</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <a
                  href="https://www.mozpaga.xyz"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0 20px',
                    minHeight: 44,
                    background: '#fff',
                    borderRadius: 22,
                    fontSize: 14,
                    fontWeight: 600,
                    color: CHARCOAL,
                    textDecoration: 'none',
                  }}
                >
                  Website
                </a>
                <a
                  href="https://zenodo.org/records/24773733"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0 20px',
                    minHeight: 44,
                    background: '#fff',
                    borderRadius: 22,
                    fontSize: 14,
                    fontWeight: 600,
                    color: CHARCOAL,
                    textDecoration: 'none',
                  }}
                >
                  Technical paper
                </a>
                <a
                  href="https://docs.mozpaga.xyz"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0 20px',
                    minHeight: 44,
                    background: '#fff',
                    borderRadius: 22,
                    fontSize: 14,
                    fontWeight: 600,
                    color: CHARCOAL,
                    textDecoration: 'none',
                  }}
                >
                  Developer documentation
                </a>
                <a
                  href="https://youtu.be/e8TitsSEn58"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0 20px',
                    minHeight: 44,
                    background: CHARCOAL,
                    borderRadius: 22,
                    fontSize: 14,
                    fontWeight: 600,
                    color: '#fff',
                    textDecoration: 'none',
                  }}
                >
                  Product demo
                </a>
                <a
                  href="https://drive.google.com/drive/folders/1fFuCeXimDqU645b8JfroxY2Upt_CxMYj?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0 20px',
                    minHeight: 44,
                    background: '#fff',
                    borderRadius: 22,
                    fontSize: 14,
                    fontWeight: 600,
                    color: CHARCOAL,
                    textDecoration: 'none',
                  }}
                >
                  Data room
                </a>
              </div>
            </div>
          </section>
        </div>
      </main>
    </>
  )
}
