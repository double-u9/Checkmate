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
  // Set before anything is drawn, so that an Arabic screen never starts out from the left. A language with a file of its own waits for it.
  const early = "try{var l=JSON.parse(localStorage.getItem('checkmate.settings.v2')||'{}').lang;var r=document.documentElement;if(l&&l!=='en'){r.lang=l;if(l!=='tr')r.dir='rtl';if(l!=='ar')r.dataset.wait=''}}catch(e){}";
  return <html lang="en" className={archivo.variable} suppressHydrationWarning><body><script dangerouslySetInnerHTML={{ __html: early }} />{children}</body></html>;
}
