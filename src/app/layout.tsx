import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://snapstyle.local'),
  title: 'Turn into Doctor Doom — SNAPSTYLE',
  description:
    'A single-button, on-device virtual try-on. Add a portrait, press the button, and become Doctor Doom.',
  applicationName: 'SNAPSTYLE',
  keywords: ['virtual try-on', 'Doctor Doom', 'on-device AI', 'digital fashion'],
  authors: [{ name: 'SNAPSTYLE Atelier' }],
  openGraph: {
    title: 'Turn into Doctor Doom — SNAPSTYLE',
    description: 'One portrait. One button. Everything stays on your device.',
    type: 'website',
    images: ['/catalog/archive/doom-front.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Turn into Doctor Doom — SNAPSTYLE',
    description: 'One portrait. One button.',
    images: ['/catalog/archive/doom-front.png'],
  },
  icons: {
    icon: '/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#0B3B22',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/fonts/fraunces-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/manrope-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
