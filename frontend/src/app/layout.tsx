import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const archivo = localFont({
  src: '../fonts/archivo.woff2', weight: '100 900', display: 'swap', variable: '--font',
  declarations: [{ prop: 'font-stretch', value: '62% 125%' }],
});
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: 'Checkmate: every move, rated',
  description: 'Free chess game review that runs on your own device. Brilliant, Great, Best and nine more ratings, with plain explanations.',
  manifest: `${base}/manifest.webmanifest`,
  icons: { icon: `${base}/icon.svg`, apple: `${base}/icon-192.png` },
};
export const viewport: Viewport = { themeColor: '#0B0B0C', colorScheme: 'dark', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={archivo.variable}><body>{children}</body></html>;
}
