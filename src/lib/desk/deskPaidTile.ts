/**
 * Desktop paid-tile clip. Phones keep the live portrait rollercoaster.
 * Set DESK_PAID_TILE to 'rollercoaster' to swap in the landscape cut.
 */
export const DESK_PAID_TILE: 'milkshake' | 'rollercoaster' = 'milkshake'

export const DESK_PAID_TILES = {
  milkshake: {
    video: '/assets/desk/desk-paid-milkshake-1920.mp4',
    poster: '/assets/desk/desk-paid-milkshake-1920-poster.jpg',
  },
  rollercoaster: {
    video: '/assets/desk/desk-paid-rollercoaster-1080.mp4',
    poster: '/assets/desk/desk-paid-rollercoaster-1080-poster.jpg',
  },
} as const
