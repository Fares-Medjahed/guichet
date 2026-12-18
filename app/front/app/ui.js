import Link from 'next/link';

export const euros = c => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
export const quand = d => new Date(d).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
export const court = d => new Date(d).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

export const Ticket = ({ c = '#fff', s = 18 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4V7.5Z" stroke={c} strokeWidth="1.6"/><path d="M14 6v12" stroke={c} strokeWidth="1.4" strokeDasharray="1.8 2"/></svg>
);
export const Panier = ({ s = 19 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M3 4h2l2.3 11.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 8H6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/><circle cx="10" cy="20" r="1.4" fill="currentColor"/><circle cx="18" cy="20" r="1.4" fill="currentColor"/></svg>
);
export const User = ({ s = 19 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="3.4" stroke="currentColor" strokeWidth="1.7"/><path d="M5 20a7 7 0 0 1 14 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
);

const steps = [['Événement', 'event'], ['Places', 'places'], ['Paiement', 'paiement'], ['Confirmation', 'confirmation']];

export function Barre({ step, panier = 0 }) {
  const i = steps.findIndex(s => s[1] === step);
  return (
    <header className="barre">
      <Link href="/" className="marque"><span className="pic"><Ticket /></span>Guichet</Link>
      <nav className="stepper">
        {steps.map(([nom, cle], k) => (
          <span key={cle} style={{ display: 'contents' }}>
            {k > 0 && <span className="lien-pas" />}
            <span className={`pas${k === i ? ' actif' : k < i ? ' fait' : ''}`}><span className="n">{k < i ? '✓' : k + 1}</span>{nom}</span>
          </span>
        ))}
      </nav>
      <div className="droite">
        <button className="rond" aria-label="Panier"><Panier />{panier > 0 && <span className="pastic">{panier}</span>}</button>
        <Link href="/billets" className="rond" aria-label="Mes billets"><User /></Link>
      </div>
    </header>
  );
}

export const Chaise = ({ c = 'currentColor', s = 20 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M7 10V6.5A2.5 2.5 0 0 1 9.5 4h5A2.5 2.5 0 0 1 17 6.5V10M5.5 10h13a.8.8 0 0 1 .8.9l-.5 3.1H5.2l-.5-3.1a.8.8 0 0 1 .8-.9ZM6 15v3.5M18 15v3.5" stroke={c} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

// Photos Unsplash (licence Unsplash, libres d'usage). Chargées par le navigateur ; dégradé de secours sinon.
const IMG = {
  hero: 'photo-1549452026-91574599e7f6',
  concertA: 'photo-1658843343904-0341c4400c25',
  concertB: 'photo-1584521347968-ebb12c65f9bd',
  theatre: 'photo-1578337834535-357ad7dccdfd',
  humour: 'photo-1618861297248-3438b3d9aae9',
};
export const photo = (id, w = 800) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=72`;
export const heroImg = photo(IMG.hero, 1600);
export const imgPour = e => {
  const c = (e?.categorie || '').toLowerCase();
  if (c.includes('th\u00e9\u00e2t') || c.includes('theat')) return IMG.theatre;
  if (c.includes('humour')) return IMG.humour;
  return e?.id % 2 ? IMG.concertA : IMG.concertB;
};
