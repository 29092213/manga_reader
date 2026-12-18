import './globals.css';

export const metadata = {
  title: 'Leitor de Mangá',
  description: 'Leia mangás em PDF com zoom, histórico e progresso salvo.',
  appleWebApp: { capable: true, title: 'Mangá', statusBarStyle: 'default' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#f8f7f4',
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
