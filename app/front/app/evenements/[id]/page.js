'use client';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Barre, euros, quand, photo, imgPour } from '../../ui';

export default function Evenement({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [evt, setEvt] = useState(null);
  const [seance, setSeance] = useState(null);
  const [dispo, setDispo] = useState(null);     // { categories, restantes }
  const [qte, setQte] = useState({});           // { categorieIndex: nombre }
  const [email, setEmail] = useState('');
  const [carte, setCarte] = useState('pm_card_visa');
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    fetch(`/api/catalogue/evenements/${id}`)
      .then(async r => { if (!r.ok) throw new Error('Événement introuvable'); const d = await r.json(); setEvt(d); setSeance(d.seances[0]?.id); })
      .catch(e => setErreur(e.message));
  }, [id]);
  useEffect(() => {
    if (!seance) return;
    setQte({});
    fetch(`/api/reservation/seances/${seance}/disponibilites`).then(r => (r.ok ? r.json() : null)).then(setDispo).catch(() => setDispo(null));
  }, [seance]);

  if (!evt) return <><Barre step="places" /><div className="accueil"><p className={erreur ? 'erreur' : 'meta'}>{erreur || 'Chargement…'}</p></div></>;

  const cats = dispo?.categories || evt.categories || [];
  const restantes = dispo?.restantes || cats.map(() => 999);
  const totalBillets = Object.values(qte).reduce((a, b) => a + b, 0);
  const totalPrix = cats.reduce((t, c, i) => t + (qte[i] || 0) * c.prixCentimes, 0);
  const maj = (i, d) => setQte(q => {
    const v = Math.max(0, Math.min((q[i] || 0) + d, restantes[i]));
    return { ...q, [i]: v };
  });
  const date = evt.seances.find(s => s.id === seance);

  async function payer(e) {
    e.preventDefault(); setErreur(''); setEnvoi(true);
    try {
      const lignes = Object.entries(qte).filter(([, v]) => v > 0).map(([categorie, quantite]) => ({ categorie: Number(categorie), quantite }));
      const r = await fetch('/api/reservation/reservations', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ seanceId: seance, email, carte, lignes }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erreur || 'La réservation a échoué');
      try { localStorage.setItem('guichet_email', email); } catch {}
      router.push(`/reservations/${d.id}`);
    } catch (x) { setErreur(x.message); setEnvoi(false); }
  }

  return (
    <>
      <Barre step="places" panier={totalBillets} />
      <form className="simple" onSubmit={payer}>
        <span className="retour" onClick={() => router.push('/')} style={{ cursor: 'pointer' }}>← Retour à l’accueil</span>

        <div className="evcard">
          <div className={`vign t${(evt.id - 1) % 4}`}><img className="ph" src={photo(imgPour(evt), 220)} alt="" onLoad={e => e.currentTarget.classList.add('ok')} onError={e => e.currentTarget.remove()} /></div>
          <div>
            <h1>{evt.titre}</h1>
            {date && <div className="info">📅 {quand(date.debut)}</div>}
            <div className="info">📍 {evt.salle} — {evt.ville}</div>
          </div>
        </div>

        {evt.seances.length > 1 && (
          <div className="bloc2">
            <label className="champ">Séance
              <select value={seance} onChange={e => setSeance(Number(e.target.value))}>
                {evt.seances.map(s => <option key={s.id} value={s.id}>{quand(s.debut)}</option>)}
              </select>
            </label>
          </div>
        )}

        <div className="bloc2">
          <h2>Combien de billets ?</h2>
          {cats.map((c, i) => {
            const reste = restantes[i], n = qte[i] || 0, epuise = reste <= 0;
            return (
              <div className={`catline${epuise ? ' vide' : ''}`} key={c.libelle}>
                <span className="dot" style={{ background: c.couleur }} />
                <div>
                  <div className="nom">{c.libelle}</div>
                  <div className="sub">{epuise ? 'Complet' : `${reste} place${reste > 1 ? 's' : ''} disponible${reste > 1 ? 's' : ''}`}</div>
                </div>
                <span className="prix">{euros(c.prixCentimes)}</span>
                <div className="stepper2">
                  <button type="button" aria-label="Moins" disabled={n === 0} onClick={() => maj(i, -1)}>−</button>
                  <span className="q">{n}</span>
                  <button type="button" aria-label="Plus" disabled={epuise || n >= reste || totalBillets >= 10} onClick={() => maj(i, 1)}>+</button>
                </div>
              </div>
            );
          })}
          <div className="total"><span className="lab">Total</span><strong>{euros(totalPrix)}</strong></div>
        </div>

        <div className="bloc2">
          <h2>Paiement</h2>
          <label className="champ">E-mail de confirmation
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="vous@exemple.fr" />
          </label>
          <label className="champ">Carte de test
            <select value={carte} onChange={e => setCarte(e.target.value)}>
              <option value="pm_card_visa">Visa •••• 4242 · paiement accepté</option>
              <option value="pm_card_chargeDeclined">Visa •••• 0002 · paiement refusé</option>
            </select>
          </label>
          {erreur && <p className="erreur">{erreur}</p>}
          <button className="btn" disabled={!totalBillets || envoi}>{envoi ? 'Traitement…' : `Réserver et payer ${euros(totalPrix)}`}</button>
          <p className="sous" style={{ textAlign: 'center' }}>Les places sont attribuées automatiquement, au mieux dans chaque catégorie.</p>
        </div>
      </form>
    </>
  );
}
