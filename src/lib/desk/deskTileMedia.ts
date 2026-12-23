import { DESK_PAID_TILE, DESK_PAID_TILES } from '@/lib/desk/deskPaidTile'

/** Phone tiles keep the live portrait files. Desktop uses the landscape cuts. */
export const DESK_TILE_MEDIA = {
  fund: {
    phone: {
      video: '/assets/desk/desk-fund.mp4',
      poster: '/assets/desk/desk-fund-poster.jpg',
    },
    desktop: {
      video: '/assets/desk/desk-fund-penny-1920.mp4',
      poster: '/assets/desk/desk-fund-penny-1920-poster.jpg',
    },
  },
  received: {
    phone: {
      video: '/assets/desk/desk-received.mp4',
      poster: '/assets/desk/desk-received-poster.jpg',
    },
    desktop: {
      video: '/assets/desk/desk-received-banknote-1920.mp4',
      poster: '/assets/desk/desk-received-banknote-1920-poster.jpg',
    },
  },
  paid: {
    phone: {
      video: '/assets/desk/desk-paid.mp4',
      poster: '/assets/desk/desk-paid-poster.jpg',
    },
    desktop: DESK_PAID_TILES[DESK_PAID_TILE],
  },
} as const

export function deskTileMedia(
  kind: keyof typeof DESK_TILE_MEDIA,
  desktop: boolean
): { video: string; poster: string } {
  return desktop ? DESK_TILE_MEDIA[kind].desktop : DESK_TILE_MEDIA[kind].phone
}
