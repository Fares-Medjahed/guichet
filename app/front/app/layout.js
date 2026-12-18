import './globals.css';

export const metadata = { title: 'Guichet · Billetterie', description: 'Concerts, théâtre, humour' };

export default function Layout({ children }) {
  return <html lang="fr"><body>{children}</body></html>;
}
