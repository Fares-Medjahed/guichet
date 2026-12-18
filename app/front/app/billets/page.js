'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Barre, euros } from '../ui';

const statuts = { CONFIRMEE: ['Confirmé', 'ok'], EN_ATTENTE: ['Paiement en cours', 'att'], ECHOUEE: ['Refusé', 'ko'], EXPIREE: ['Expiré', 'ko'] };

// « Compte » de démonstration : pas de mot de passe ni de table utilisateurs.
// L'e-mail est gardé dans le navigateur et sert à retrouver les réservations existantes.
export default function MesBillets() {
  const [saisie, setSaisie] = useState('');
  const [email, setEmail] = useState('');
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState('');

  async function charger(adresse) {
    setErreur(''); setListe(null);
    try {
      const r = await fetch(`/api/reservation/reservations?email=${encodeURIComponent(adresse)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.erreur || 'Impossible de charger vos billets');
      setListe(d); setEmail(adresse);
      try { localStorage.setItem('guichet_email', adresse); } catch {}
    } catch (x) { setErreur(x.message); }
  }
  useEffect(() => {
    try { const e = localStorage.getItem('guichet_email'); if (e) { setSaisie(e); charger(e); } } catch {}
  }, []);
  function quitter() { try { localStorage.removeItem('guichet_email'); } catch {} setEmail(''); setListe(null); setSaisie(''); }

  return (
    <>
      <Barre step="" />
      <div className="suivi" style={{ textAlign: 'left', alignItems: 'stretch' }}>
        <h2 style={{ textAlign: 'center' }}>Mes billets</h2>
        {!email ? (
          <form onSubmit={e => { e.preventDefault(); charger(saisie.trim()); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="meta" style={{ textAlign: 'center' }}>Entrez l’e-mail utilisé lors de votre réservation pour retrouver vos billets.</p>
            <input type="email" required placeholder="vous@exemple.fr" value={saisie} onChange={e => setSaisie(e.target.value)} />
            <button className="btn" type="submit">Retrouver mes billets</button>
            {erreur && <p className="erreur">{erreur}</p>}
          </form>
        ) : (
          <>
            <p className="meta" style={{ textAlign: 'center' }}>Connecté : <b>{email}</b> · <a onClick={quitter} style={{ cursor: 'pointer', color: 'var(--bleu)' }}>Changer</a></p>
            {liste === null ? <p className="meta" style={{ textAlign: 'center' }}>Chargement…</p>
              : liste.length === 0 ? <p className="meta" style={{ textAlign: 'center' }}>Aucun billet pour cette adresse.</p>
              : liste.map(r => {
                const [txt, cls] = statuts[r.statut] || [r.statut, 'att'];
                return (
                  <Link key={r.id} href={`/reservations/${r.id}`} className="recu" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div className="r"><b>{r.titre}</b><span className={`pastille ${r.statut}`} style={{ width: 'auto', height: 'auto', fontSize: 12, padding: '3px 10px', borderRadius: 99 }}>{txt}</span></div>
                    <div className="r"><span>Places</span>{r.places}</div>
                    <div className="r"><span>Montant</span>{euros(r.montantCentimes)}</div>
                    <div className="r"><span>Référence</span>{String(r.id).slice(0, 8)}</div>
                  </Link>
                );
              })}
            {erreur && <p className="erreur">{erreur}</p>}
          </>
        )}
        {email && (<Link href="/admin" className="meta" style={{ textAlign: 'center', fontSize: 12 }}>Administration</Link>)}
        <Link href="/" className="btn" style={{ alignSelf: 'center' }}>Retour à l’accueil</Link>
      </div>
    </>
  );
}
