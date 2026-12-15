import type { Metadata, Viewport } from 'next';
import { Fraunces, Manrope } from 'next/font/google';
import './globals.css';
const serif = Fraunces({ subsets:['latin'], variable:'--font-display' });
const sans = Manrope({ subsets:['latin'], variable:'--font-ui' });
export const metadata:Metadata = { title:'Acervo Livros', description:'Livros gratuitos em português' };
export const viewport:Viewport = { width:'device-width', initialScale:1, viewportFit:'cover',
  themeColor:[{ media:'(prefers-color-scheme: light)', color:'#ffffff' }, { media:'(prefers-color-scheme: dark)', color:'#0c0c0e' }] };
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="pt-BR" className={`${serif.variable} ${sans.variable}`}><body>{children}</body></html>;
}
