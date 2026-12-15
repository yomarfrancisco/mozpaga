/**
 * Card Stack Style Calculator
 * 
 * Centralizes the math for computing card positions, sizes, and z-index
 * based on depth (0 = top card, increasing for cards behind).
 * 
 * Uses the audited step sizes:
 * - WIDTH_STEP = 32px per depth
 * - HEIGHT_STEP = 25px per depth
 * - TOP_STEP = 50px per depth
 * - LEFT_STEP = 16px per depth
 */

export type StackStyle = {
  width: string;      // calc(100% - (depth * 32px))
  maxWidth: number;   // 398 - depth * 32
  // height removed: card height is now determined by .card-canvas aspect-ratio (86/54)
  top: number;        // depth * 50
  left: number;       // depth * 16
  zIndex: number;     // total - depth
};

const BASE_WIDTH_PX = 398;
const WIDTH_STEP_PX = 32;
// BASE_HEIGHT_PX removed: card height is now determined by .card-canvas aspect-ratio (86/54)
// HEIGHT_STEP_PX removed: no longer needed since height is content-driven
const Y_STEP_PX = 44; // Reduced from 50 to 44 to accommodate 5 cards within viewport
const X_STEP_PX = 16;
/** Matches `.card-canvas { aspect-ratio: 86 / 54 }` — height / width. */
const CARD_ASPECT_H_OVER_W = 54 / 86;

export function getStackStyle(depth: number, total: number): StackStyle {
  // Clamp depth to prevent negative values from animation (prevents cards moving above container top)
  const safeDepth = Math.max(depth, 0);
  
  return {
    width: `calc(100% - ${safeDepth * WIDTH_STEP_PX}px)`,
    maxWidth: BASE_WIDTH_PX - WIDTH_STEP_PX * safeDepth,
    // height removed: card height is now determined by .card-canvas aspect-ratio (86/54)
    top: Y_STEP_PX * safeDepth, // Clamped to never be negative
    left: X_STEP_PX * safeDepth,
    zIndex: total - safeDepth,
  };
}

/**
 * Stack box height that ends at the visible back card’s bottom edge
 * (mobile-first). Width-dependent so 375 / 430 / desktop all land the same
 * relative card→dots spacing. Does not include elastic travel or shadow bleed —
 * those live on `.home-card-sides` overflow-clip-margin.
 */
export function stackContentHeightPx(stackWidthPx: number, visibleCount: number): number {
  if (!(stackWidthPx > 0) || visibleCount <= 0) return 0;
  let maxBottom = 0;
  for (let depth = 0; depth < visibleCount; depth++) {
    const cardW = Math.max(0, stackWidthPx - depth * WIDTH_STEP_PX);
    const cardH = cardW * CARD_ASPECT_H_OVER_W;
    maxBottom = Math.max(maxBottom, depth * Y_STEP_PX + cardH);
  }
  return Math.ceil(maxBottom);
}

