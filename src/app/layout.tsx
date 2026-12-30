import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import './globals.css'
import IosKeyboardShim from '@/components/IosKeyboardShim'
import TopNotifications from '@/components/notifications/TopNotifications'
import ActivityEventsListener from '@/components/ActivityEventsListener'
import DevNotificationSetup from '@/components/notifications/DevNotificationSetup'
import { WalletModeProvider } from '@/state/walletMode'
import { WalletAllocProvider } from '@/state/walletAlloc'
import SplashOnceProvider from '@/providers/SplashOnceProvider'
import TransactionSheet from '@/components/TransactionSheet'
import ProfileEditSheet from '@/components/ProfileEditSheet'
import HomeMenuSheet from '@/components/HomeMenuSheet'
import AvatarEditSheet from '@/components/AvatarEditSheet'
import ProfileNameHandleSheet from '@/components/ProfileNameHandleSheet'
import SocialLinksSheet from '@/components/SocialLinksSheet'
import EmailEditSheet from '@/components/EmailEditSheet'
import InstagramEditSheet from '@/components/InstagramEditSheet'
import LinkedInEditSheet from '@/components/LinkedInEditSheet'
import WhatsAppEditSheet from '@/components/WhatsAppEditSheet'
import UsernameEditSheet from '@/components/UsernameEditSheet'
import FullNameEditSheet from '@/components/FullNameEditSheet'
import CardDetailsSheet from '@/components/CardDetailsSheet'
import BankingDetailsSheet from '@/components/BankingDetailsSheet'
import UsdtWalletAddressSheet from '@/components/UsdtWalletAddressSheet'
import SupplyUsdcSheet from '@/components/SupplyUsdcSheet'
import VaultPositionListener from '@/components/VaultPositionListener'
import ProfileDescriptionSheet from '@/components/ProfileDescriptionSheet'
import SupportSheet from '@/components/SupportSheet'
import ShareProfileSheet from '@/components/ShareProfileSheet'
import AuthModal from '@/components/AuthModal'
import TileStillPrefetch from '@/components/TileStillPrefetch'
import AuthEntrySheet from '@/components/AuthEntrySheet'
import PaymentDetailsSheetWrapper from '@/components/PaymentDetailsSheetWrapper'
import WhatsAppClaimBootstrap from '@/components/WhatsAppClaimBootstrap'
import ProfilePreviewSheetWrapper from '@/components/ProfilePreviewSheetWrapper'
import FirebaseAuthListener from '@/components/FirebaseAuthListener'
import LanguageSync from '@/components/LanguageSync'
import { isDocsHostName } from '@/lib/docs/packPages'
import { InvoiceLinkChrome } from '@/components/InvoiceLinkChrome'

export const metadata: Metadata = {
  title: 'PAGA · AI-native settlement infrastructure',
  description:
    'AI-native settlement infrastructure for licensed FX operators. Dollars delivered where banks and stablecoins can\'t reach.',
  applicationName: 'PAGA',
  metadataBase: new URL('https://www.mozpaga.xyz'),
  keywords: [
    'PAGA',
    'settlement liquidity',
    'closed-currency corridors',
    'African FX',
    'FX operators',
    'liquidity',
    'dollars',
    'Africa',
    'fintech',
  ],
  icons: {
    icon: [
      { url: '/assets/core/favicon_io_G/favicon.ico', sizes: 'any' },
      {
        url: '/assets/core/favicon_io_G/favicon-16x16.png',
        sizes: '16x16',
        type: 'image/png',
      },
      {
        url: '/assets/core/favicon_io_G/favicon-32x32.png',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        url: '/assets/core/favicon_io_G/android-chrome-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        url: '/assets/core/favicon_io_G/android-chrome-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
    apple: [
      {
        url: '/assets/core/favicon_io_G/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
    shortcut: '/assets/core/favicon_io_G/favicon.ico',
  },
  manifest: '/assets/core/favicon_io_G/site.webmanifest',
  openGraph: {
    title: 'PAGA · AI-native settlement infrastructure',
    description:
      'AI-native settlement infrastructure for licensed FX operators. Dollars delivered where banks and stablecoins can\'t reach.',
    url: 'https://www.mozpaga.xyz',
    siteName: 'PAGA',
    type: 'website',
    images: [
      {
        url: '/assets/core/favicon_io_G/android-chrome-512x512.png',
        width: 512,
        height: 512,
        alt: 'PAGA',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'PAGA · AI-native settlement infrastructure',
    description:
      'AI-native settlement infrastructure for licensed FX operators. Dollars delivered where banks and stablecoins can\'t reach.',
    images: ['/assets/core/favicon_io_G/android-chrome-512x512.png'],
  },
  alternates: {
    canonical: 'https://www.mozpaga.xyz',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        {/* Disable iOS Safari phone number auto-detection to avoid blue/underlined flashes */}
        <meta name="format-detection" content="telephone=no" />
        {/* Runtime Google Fonts — avoids flaky next/font build-time fetches on Vercel. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&family=Fugaz+One&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        {/* Preload ActionSheet icons for immediate display */}
        <link rel="preload" href="/assets/Tether.png" as="image" type="image/png" />
        {/* Tile posters for the width that will actually paint. */}
        <link
          rel="preload"
          href="/assets/signup-tile-skyline-poster.jpg"
          as="image"
          type="image/jpeg"
          media="(max-width: 1199px)"
        />
        <link
          rel="preload"
          href="/assets/signup-skyline-1080-poster.jpg"
          as="image"
          type="image/jpeg"
          media="(min-width: 1200px)"
        />
        <link
          rel="preload"
          href="/assets/vault-tile-skyline-poster.jpg"
          as="image"
          type="image/jpeg"
          media="(max-width: 1199px)"
        />
        <link
          rel="preload"
          href="/assets/vault-skyline-chicago-1920-poster.jpg"
          as="image"
          type="image/jpeg"
          media="(min-width: 1200px)"
        />
        {/* Structured data (JSON-LD). Docs pages publish their own PAGA mark. */}
        {isDocsHostName(headers().get('host') || '') ? null : (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'FinancialService',
                name: 'PAGA',
                description:
                  'AI-native settlement infrastructure for licensed FX operators. Dollars delivered where banks and stablecoins can\'t reach.',
                slogan: 'AI-native settlement infrastructure',
                url: 'https://www.mozpaga.xyz',
                logo: 'https://www.mozpaga.xyz/assets/core/favicon_io_G/android-chrome-512x512.png',
              }),
            }}
          />
        )}
      </head>
      <body className="app-font-root">
        <script
          dangerouslySetInnerHTML={{
            __html: `
(function(){
  try {
    var m = localStorage.getItem('gb.walletMode') || 'manual';
    document.documentElement.dataset.walletMode = m;
  } catch(_) { 
    document.documentElement.dataset.walletMode = 'manual'; 
  }
})();`,
          }}
        />
        <InvoiceLinkChrome>
        <IosKeyboardShim />
        <FirebaseAuthListener />
        <LanguageSync />
        <TileStillPrefetch />
        </InvoiceLinkChrome>
        <SplashOnceProvider docsHost={isDocsHostName(headers().get('host') || '')}>
            <WalletModeProvider>
              <WalletAllocProvider>
              <InvoiceLinkChrome>
              <TopNotifications />
              <ActivityEventsListener />
              <DevNotificationSetup />
              </InvoiceLinkChrome>
              {children}
              <InvoiceLinkChrome>
              {/* Global Transact Sheet */}
              <TransactionSheet />
              {/* Global Profile Edit Sheet */}
              <ProfileEditSheet />
              {/* Home avatar menu (93.1) */}
              <HomeMenuSheet />
              {/* Global Avatar Edit Sheet */}
              <AvatarEditSheet />
              {/* Global Name & Handle Sheet */}
              <ProfileNameHandleSheet />
              {/* Global Social Links Sheet */}
              <SocialLinksSheet />
              {/* Global Email Edit Sheet */}
              <EmailEditSheet />
              {/* Global Instagram Edit Sheet */}
              <InstagramEditSheet />
              {/* Global LinkedIn Edit Sheet */}
              <LinkedInEditSheet />
              {/* Global WhatsApp Edit Sheet */}
              <WhatsAppEditSheet />
              {/* Global Username Edit Sheet */}
              <UsernameEditSheet />
              {/* Global Full Name Edit Sheet */}
              <FullNameEditSheet />
              {/* Global Card Details Sheet */}
              <CardDetailsSheet />
              {/* Global Banking Details Sheet */}
              <BankingDetailsSheet />
              {/* Global USDT Wallet Address Sheet */}
              <UsdtWalletAddressSheet />
              {/* Earn: Solana Pay USDC supply (desktop QR) */}
              <SupplyUsdcSheet />
              <VaultPositionListener />
              {/* Global Profile Description Sheet */}
              <ProfileDescriptionSheet />
              {/* Global Support Sheet */}
              <SupportSheet />
              {/* Global Share Profile Sheet */}
              <ShareProfileSheet />
              {/* Global Auth Entry Sheet */}
              <AuthEntrySheet />
              {/* Global Auth Modal */}
              <AuthModal />
              {/* Global Payment Details Sheet */}
              <PaymentDetailsSheetWrapper />
              <WhatsAppClaimBootstrap />
              {/* Global Profile Preview Sheet */}
              <ProfilePreviewSheetWrapper />
              </InvoiceLinkChrome>
            </WalletAllocProvider>
          </WalletModeProvider>
        </SplashOnceProvider>
        {/* Invisible reCAPTCHA container for Firebase Phone Auth */}
        <div id="recaptcha-container" style={{ display: 'none' }} />
      </body>
    </html>
  )
}

