'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { euros, Ticket, Panier, User, photo, heroImg, imgPour } from './ui';

const puces = [['Concert', '🎵'], ['Spectacle', '🎭'], ['Sport', '🏀'], ['Théâtre', '🏛️'], ['Autres', '•••']];
const tuiles = [['Concerts', 't0'], ['Spectacles', 't3'], ['Sport', 't2'], ['Théâtre', 't1'], ['Festivals', 't3'], ['Autres', 't2']];
const sansAccent = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const connues = ['concert', 'spectacle', 'sport', 'theatre'];

function correspond(evt, cat) {
  if (!cat) return true;
  const c = sansAccent(evt.categorie);
  if (cat === 'Autres') return !connues.some(k => c.includes(k));
  return c.includes(sansAccent(cat));
}

export default function Accueil() {
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState('');
  const [fav, setFav] = useState({});
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [stock, setStock] = useState({}); // { id: {reste, cap} }

  useEffect(() => {
    fetch('/api/catalogue/evenements')
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.erreur || 'Erreur'); setListe(d); return d; })
      .then(d => d.forEach(e => {
        if (!e.seanceId) return;
        fetch(`/api/reservation/seances/${e.seanceId}/disponibilites`)
          .then(r => (r.ok ? r.json() : null))
          .then(dd => { if (dd?.restantes) setStock(s => ({ ...s, [e.id]: { reste: dd.restantes.reduce((a, b) => a + b, 0), cap: e.capacite || 0 } })); })
          .catch(() => {});
      }))
      .catch(e => setErreur(e.message));
  }, []);

  const filtres = useMemo(() => {
    if (!liste) return null;
    const t = sansAccent(q.trim());
    return liste.filter(e => correspond(e, cat) &&
      (!t || [e.titre, e.salle, e.ville, e.categorie].some(x => sansAccent(x).includes(t))));
  }, [liste, q, cat]);

  function Dispo({ id }) {
    const s = stock[id];
    if (!s) return null;
    if (s.reste <= 0) return <span className="stock complet">Complet</span>;
    const bas = s.cap && s.reste / s.cap < 0.15;
    return <span className={`stock ${bas ? 'bas' : 'ok'}`}>{bas ? `Plus que ${s.reste} places` : `${s.reste} places`}</span>;
  }

  return (
    <>
      <header className="nav">
        <Link href="/" className="marque"><span className="pic"><Ticket /></span>Guichet</Link>
        <nav className="menu">
          <a className="on">Accueil</a>
          <a href="#evts">Événements</a>
          <Link href="/billets">Mes billets</Link>
        </nav>
        <div className="droite">
          <Link href="/billets" className="rond" aria-label="Mes billets"><User /></Link>
          <Link href="/admin" className="btn-admin">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.4-3 8-7 10-4-2-7-5.6-7-10V6l7-3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="m9 12 2 2 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Admin</Link>
        </div>
      </header>

      <div className="accueil">
        <section className="hero anim">
          <img className="ph" src={heroImg} alt="" onLoad={e => e.currentTarget.classList.add('ok')} onError={e => e.currentTarget.remove()} />
          <h1>Vos événements,<br />vos places, en toute simplicité.</h1>
          <p>Concerts, spectacles, théâtre, sport et bien plus encore.</p>
          <form className="recherche" onSubmit={e => { e.preventDefault(); document.getElementById('evts')?.scrollIntoView({ behavior: 'smooth' }); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" /><path d="m20 20-3.2-3.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            <input placeholder="Rechercher un événement, un artiste, une salle…" value={q} onChange={e => setQ(e.target.value)} />
            {q && <span className="vider" onClick={() => setQ('')}>✕</span>}
            <button type="submit">Rechercher</button>
          </form>
          <div className="puces">
            {puces.map(([n, e]) => (
              <span className={`puce${cat === n ? ' actif' : ''}`} key={n} onClick={() => setCat(cat === n ? '' : n)}><span>{e}</span>{n}</span>
            ))}
          </div>
        </section>

        <div id="evts" className="section" style={{ animationDelay: '.05s' }}>
          <h2>{cat || q ? 'Résultats' : 'Événements à la une'}</h2>
          {(cat || q) && <span className="voir" onClick={() => { setCat(''); setQ(''); }} style={{ cursor: 'pointer' }}>Réinitialiser ✕</span>}
        </div>
        {erreur && <p className="erreur">{erreur}</p>}
        {filtres && filtres.length === 0 && <p className="meta" style={{ padding: '10px 2px' }}>Aucun événement ne correspond à votre recherche.</p>}
        <div className="grille">
          {filtres?.map((e, i) => (
            <div className="carte anim" key={e.id} style={{ animationDelay: `${0.05 + i * 0.04}s` }}>
              <Link href={`/evenements/${e.id}`} className={`vign t${(e.id - 1) % 4}`}>
                <img className="ph" src={photo(imgPour(e), 560)} alt="" loading="lazy" onLoad={ev => ev.currentTarget.classList.add('ok')} onError={ev => ev.currentTarget.remove()} />
                <span className="et">{e.categorie}</span>
                <span className="coeur" role="button" onClick={ev => { ev.preventDefault(); setFav(f => ({ ...f, [e.id]: !f[e.id] })); }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill={fav[e.id] ? '#e8486b' : 'none'} stroke={fav[e.id] ? '#e8486b' : 'currentColor'} strokeWidth="1.8"><path d="M12 20s-7-4.4-9.3-8.4C1.2 8.9 2.6 5.8 5.6 5.4 7.6 5.1 9 6.2 12 9c3-2.8 4.4-3.9 6.4-3.6 3 .4 4.4 3.5 2.9 6.2C19 15.6 12 20 12 20Z" /></svg>
                </span>
              </Link>
              <div className="ct">
                <div className="titreline"><h3>{e.titre}</h3><Dispo id={e.id} /></div>
                <div className="l"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" stroke="currentColor" strokeWidth="1.7" /><circle cx="12" cy="10" r="2.4" stroke="currentColor" strokeWidth="1.7" /></svg>{e.salle} – {e.ville}</div>
                <div className="pied">
                  <span className="px">Dès<b>{euros(e.prixMin)}</b></span>
                  <Link href={`/evenements/${e.id}`} className="fab" aria-label="Réserver"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12h13m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="section"><h2>Nos catégories</h2></div>
        <div className="cats">
          {tuiles.map(([n, t], i) => (
            <div className={`tuile ${t} anim`} key={n} style={{ animationDelay: `${i * 0.04}s`, cursor: 'pointer' }}
              onClick={() => { setCat(puces.some(p => p[0] === n) ? n : (n === 'Concerts' ? 'Concert' : n === 'Spectacles' ? 'Spectacle' : n === 'Festivals' ? 'Autres' : n)); document.getElementById('evts')?.scrollIntoView({ behavior: 'smooth' }); }}>
              <span>{n}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
