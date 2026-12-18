export default function manifest() {
  return {
    name: 'Leitor de Mangá',
    short_name: 'Mangá',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8f7f4',
    theme_color: '#f8f7f4',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
