import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/internal/',
        '/debug/',
        '/oauth/',
        '/yzi',
        '/landing2',
        '/tsdeck',
        '/techstars',
        '/activity',
        '/transactions',
        '/inbox',
        '/transfer',
        '/ama',
        '/profile',
      ],
    },
    sitemap: [
      'https://www.mozpaga.xyz/sitemap.xml',
      'https://docs.mozpaga.xyz/sitemap.xml',
    ],
    host: 'https://www.mozpaga.xyz',
  }
}
