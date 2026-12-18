'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { Barre, euros } from '../../ui';
const textes = {
  EN_ATTENTE: ['…', 'Paiement en cours', 'Vos places sont bloquées pendant que nous validons le paiement.'],
  CONFIRMEE: ['✓', 'C’est réservé !', 'Le paiement est accepté. Un e-mail de confirmation est en route.'],
  ECHOUEE: ['✕', 'Paiement refusé', 'Le paiement n’a pas abouti. Les places ont été remises en vente.'],
  EXPIREE: ['✕', 'Réservation expirée', 'Le délai est dépassé, les places ont été remises en vente.'],
};
export default function Suivi({ params }) {
  const { id } = use(params);
  const [r, setR] = useState(null); const [intro, setIntro] = useState(true);
  useEffect(() => {
    let stop = false, t;
    const lire = async () => {
      try { const res = await fetch(`/api/reservation/reservations/${id}`); if (res.ok) { const d = await res.json(); setR(d); setIntro(false); if (d.statut !== 'EN_ATTENTE') return; } } catch {}
      if (!stop) t = setTimeout(lire, 1500);
    };
    lire(); return () => { stop = true; clearTimeout(t); };
  }, [id]);
  const [icone, titre, texte] = r ? textes[r.statut] : textes.EN_ATTENTE;
  return (
    <>
      <Barre step="confirmation" />
      <div className="suivi">
        {intro ? <p className="meta">Chargement…</p> : (
          <>
            <div className={`pastille ${r.statut}`}>{icone}</div>
            <h2>{titre}</h2><p className="meta">{texte}</p>
            <div className="recu">
              <div className="r"><span>Événement</span>{r.titre}</div>
              <div className="r"><span>Places</span>{r.places}</div>
              <div className="r"><span>Montant</span>{euros(r.montantCentimes)}</div>
              <div className="r"><span>Référence</span>{String(r.id).slice(0, 8)}</div>
            </div>
            <Link href="/" className="btn">Retour à l’accueil</Link>
          </>
        )}
      </div>
    </>
  );
}
