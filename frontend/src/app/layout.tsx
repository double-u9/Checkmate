import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import './look.css';

const archivo = localFont({
  src: '../fonts/archivo.woff2', weight: '100 900', display: 'swap', variable: '--font', adjustFontFallback: false,
  declarations: [{ prop: 'font-stretch', value: '62% 125%' }],
});
// The Arabic letters, for Arabic, Persian and Kurdish: a round, liquid hand for what is large, and a plain face for what is read. Fetched only when such a letter is on the screen.
const round = localFont({ src: '../fonts/marhey-arabic.woff2', weight: '300 700', display: 'swap', variable: '--round', preload: false, adjustFontFallback: false });
const naskh = localFont({ src: '../fonts/vazirmatn-arabic.woff2', weight: '100 900', display: 'swap', variable: '--naskh', preload: false, adjustFontFallback: false });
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
  return <html lang="en" className={`${archivo.variable} ${round.variable} ${naskh.variable}`} suppressHydrationWarning><body><script dangerouslySetInnerHTML={{ __html: early }} />{children}</body></html>;
}
