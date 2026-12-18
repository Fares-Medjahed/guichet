'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Barre, euros } from '../ui';

const COUL = ['#1f5bff', '#12b886', '#e8a13c', '#e5484d', '#7c5cff', '#0ca7c4'];
const coul = v => v == null ? 'var(--gris)' : v >= 85 ? '#e5484d' : v >= 65 ? '#e8a13c' : '#1f9d3a';

function Multi({ series, unit = '', h = 150 }) {
  const s = (series || []).filter(x => x.points?.some(p => p[1] != null));
  if (!s.length) return <p className="meta petit">Pas encore de données — utilise le site pour voir les courbes bouger.</p>;
  const n = Math.max(...s.map(x => x.points.length));
  const vals = s.flatMap(x => x.points.map(p => p[1]).filter(v => v != null));
  const max = Math.max(1, ...vals) * 1.15, w = 680;
  const X = i => (i / Math.max(1, n - 1)) * w, Y = v => h - (Math.min(max, Math.max(0, v)) / max) * h;
  const fmt = v => unit === 'Mo' ? `${Math.round(v)} Mo` : unit === '%' ? `${v.toFixed(0)} %` : unit === 'ms' ? `${Math.round(v)} ms` : unit === 'r/s' ? v.toFixed(1) : v.toFixed(1);
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: h }} preserveAspectRatio="none">
        {[0.25, 0.5, 0.75].map(g => <line key={g} x1="0" x2={w} y1={h * g} y2={h * g} stroke="var(--trait)" strokeWidth="1" />)}
        {s.map((x, k) => {
          const d = x.points.filter(p => p[1] != null).map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ');
          return <path key={k} d={d} fill="none" stroke={COUL[k % COUL.length]} strokeWidth="2.3" strokeLinejoin="round" />;
        })}
      </svg>
      <div className="legende">
        {s.map((x, k) => <span key={k}><i style={{ background: COUL[k % COUL.length] }} />{x.nom} <b>{dernier(x.points) == null ? '—' : fmt(dernier(x.points))}</b></span>)}
      </div>
    </div>
  );
}
const dernier = pts => { const f = (pts || []).filter(p => p[1] != null); return f.length ? f[f.length - 1][1] : null; };

export default function Admin() {
  const [mail, setMail] = useState(''); const [mdp, setMdp] = useState('');
  const [auth, setAuth] = useState(null); const [d, setD] = useState(null); const [err, setErr] = useState('');

  async function charger(a) {
    try {
      const r = await fetch(`/api/admin/slo?email=${encodeURIComponent(a.email)}&mdp=${encodeURIComponent(a.mdp)}`, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) { setErr(j.erreur || 'Erreur'); if (r.status === 403 || r.status === 401) { setAuth(null); localStorage.removeItem('guichet_admin'); } return false; }
      setErr(''); setD(j); setAuth(a); try { localStorage.setItem('guichet_admin', JSON.stringify(a)); } catch {} return true;
    } catch { setErr('Service indisponible'); return false; }
  }
  useEffect(() => { try { const a = JSON.parse(localStorage.getItem('guichet_admin') || 'null'); if (a) { setMail(a.email); charger(a); } } catch {} }, []);
  useEffect(() => { if (!auth) return; const t = setInterval(() => charger(auth), 10000); return () => clearInterval(t); }, [auth]);
  async function action(service, act) {
    await fetch(`/api/admin/slo?email=${encodeURIComponent(auth.email)}&mdp=${encodeURIComponent(auth.mdp)}&service=${service}&action=${act}`, { method: 'POST' });
    setTimeout(() => charger(auth), 400);
  }

  if (!auth) {
    return (
      <>
        <Barre step="" />
        <div className="suivi" style={{ maxWidth: 440 }}>
          <div className="pastille" style={{ background: 'var(--bleu-pale)', color: 'var(--bleu)' }}>🔐</div>
          <h2 style={{ textAlign: 'center' }}>Espace administrateur</h2>
          <form onSubmit={e => { e.preventDefault(); charger({ email: mail.trim(), mdp }); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="email" required placeholder="E-mail administrateur" value={mail} onChange={e => setMail(e.target.value)} />
            <input type="password" required placeholder="Mot de passe" value={mdp} onChange={e => setMdp(e.target.value)} />
            <button className="btn" type="submit">Se connecter</button>
            {err && <p className="erreur">{err}</p>}
          </form>
          <Link href="/" className="meta petit" style={{ textAlign: 'center' }}>← Retour au site</Link>
        </div>
      </>
    );
  }

  const st = d?.stats, sli = d?.sli || {}, pa = d?.paiements || {};
  const kpi = [
    ['Billets vendus', st ? st.billetsVendus : '—', '🎟️'],
    ['Recette', st ? euros(st.recetteCentimes) : '—', '💶'],
    ['Paiements réussis', pa.reussi ?? '—', '✅'],
    ['Paiements refusés', pa.echoue ?? '—', '❌'],
    ['Requêtes / min', d?.requetes == null ? '—' : d.requetes.toFixed(0), '📈'],
  ];
  // Alertes calculées à partir des mesures
  const al = [];
  if (sli.servicesUp != null && sli.servicesUp < 100) al.push('Un service applicatif est hors ligne');
  if (d?.etats?.paiement === 'maintenance') al.push('Service paiement coupé (maintenance)');
  if (d?.etats?.billetterie === 'maintenance') al.push('Service billetterie coupé (maintenance)');
  if (sli.latenceP95 != null && sli.latenceP95 > 0.5) al.push(`Latence élevée (p95 ${Math.round(sli.latenceP95 * 1000)} ms)`);
  (d?.services?.erreurs || []).forEach(s => { if (dernier(s.points) > 0) al.push(`Erreurs 5xx sur ${s.nom}`); });
  (d?.serveurs || []).forEach(s => { if (s.cpu > 85) al.push(`CPU élevé sur ${s.nom} (${Math.round(s.cpu)} %)`); if (s.mem > 85) al.push(`Mémoire élevée sur ${s.nom} (${Math.round(s.mem)} %)`); });

  const objectifs = [
    ['Disponibilité API', sli.disponibilite, '≥ 99 %', v => v >= 99, v => `${v.toFixed(2)} %`],
    ['SLI du mois (30 j)', sli.mensuel, '≥ 99 %', v => v >= 99, v => `${v.toFixed(2)} %`],
    ['Latence p95', sli.latenceP95, '< 500 ms', v => v < 0.5, v => `${Math.round(v * 1000)} ms`],
    ['Mail après paiement', sli.mails, '≥ 99 %', v => v >= 99, v => `${v.toFixed(0)} %`],
    ['Services en ligne', sli.servicesUp, '≥ 99 %', v => v >= 99, v => `${v.toFixed(0)} %`],
  ];

  return (
    <>
      <Barre step="" />
      <div className="admin">
        <div className="atete">
          <div><h1>Tableau de bord</h1><p className="meta petit">{auth.email} · mise à jour toutes les 10 s</p></div>
          <div className="aact">
            <button className="rond2" onClick={() => charger(auth)}>⟳ Rafraîchir</button>
            <button className="rond2" onClick={() => { setAuth(null); setD(null); setMdp(''); localStorage.removeItem('guichet_admin'); }}>Quitter</button>
          </div>
        </div>
        {err && <p className="erreur">{err}</p>}

        <div className="kpis">
          {kpi.map(([t, v, i]) => <div className="kpi" key={t}><span className="ico">{i}</span><div><div className="val">{v}</div><div className="lab">{t}</div></div></div>)}
        </div>

        <div className={`alertes ${al.length ? 'ko' : 'ok'}`}>
          <b>{al.length ? `⚠ ${al.length} problème${al.length > 1 ? 's' : ''} détecté${al.length > 1 ? 's' : ''}` : '✓ Aucun problème détecté'}</b>
          {al.length > 0 && <ul>{al.map((a, i) => <li key={i}>{a}</li>)}</ul>}
        </div>

        <h3 className="asec">Par serveur — consommation (worker 1, worker 2…)</h3>
        <div className="serveurs">
          {(d?.serveurs?.length ? d.serveurs : []).map(s => (
            <div className="srv" key={s.nom}>
              <div className="srv-t">🖥️ {s.nom}</div>
              <div className="srv-m"><span>Processeur</span><b style={{ color: coul(s.cpu) }}>{s.cpu == null ? '—' : `${Math.round(s.cpu)} %`}</b></div>
              <Multi series={[{ nom: 'CPU', points: s.cpuSerie }]} unit="%" h={54} />
              <div className="srv-m"><span>Mémoire</span><b style={{ color: coul(s.mem) }}>{s.mem == null ? '—' : `${Math.round(s.mem)} %`}</b></div>
              <Multi series={[{ nom: 'Mém', points: s.memSerie }]} unit="%" h={54} />
            </div>
          ))}
          {!d?.serveurs?.length && <p className="meta petit">En attente des mesures serveur (node-exporter).</p>}
        </div>

        <h3 className="asec">Par service — trafic & ressources</h3>
        <div className="graphes">
          <div className="carteg"><h4>Requêtes HTTPS par seconde</h4><Multi series={d?.services?.reqs} unit="r/s" /></div>
          <div className="carteg"><h4>Erreurs 5xx par seconde</h4><Multi series={d?.services?.erreurs} unit="r/s" /></div>
          <div className="carteg"><h4>Latence p95 par service (ms)</h4><Multi series={d?.services?.latence} unit="ms" /></div>
          <div className="carteg"><h4>Processeur par conteneur (%)</h4><Multi series={d?.services?.cpu} unit="%" /></div>
          <div className="carteg"><h4>Mémoire par conteneur (Mo)</h4><Multi series={d?.services?.mem} unit="Mo" /></div>
          <div className="carteg"><h4>Disponibilité de l’API (%)</h4><Multi series={d?.courbeDispo ? [{ nom: 'disponibilité', points: d.courbeDispo }] : []} unit="%" /></div>
        </div>

        <h3 className="asec">Qualité de service — SLI / SLO</h3>
        <div className="cartes5">
          {objectifs.map(([nm, v, slo, ok, fmt]) => {
            const o = v == null ? null : ok(v);
            return <div className="jauge" key={nm} style={{ borderColor: o == null ? 'var(--trait)' : o ? '#2fb344' : '#e5484d' }}>
              <div className="jv" style={{ color: o == null ? 'var(--gris)' : o ? '#1f9d3a' : '#e5484d' }}>{v == null ? '—' : fmt(v)}</div>
              <div className="jn">{nm}</div><div className="meta petit">SLO {slo}</div></div>;
          })}
        </div>

        <div className="deux">
          <Controle etats={d?.etats} action={action} pa={pa} />
          <div className="carteg sla">
            <h4>SLA — engagement clients (exemple)</h4>
            <div className="r"><span>Disponibilité mensuelle garantie</span><b>99 %</b></div>
            <div className="r"><span>Sous 99 %</span>crédit 10 %</div>
            <div className="r"><span>Sous 95 %</span>crédit 25 %</div>
            <div className="r"><span>État du mois</span><b style={{ color: sli.mensuel == null ? 'var(--gris)' : sli.mensuel >= 99 ? '#1f9d3a' : '#e5484d' }}>{sli.mensuel == null ? '—' : sli.mensuel >= 99 ? 'SLA respecté' : 'SLA non respecté'}</b></div>
            <p className="meta petit">SLI = mesuré · SLO = objectif interne · SLA = promesse contractuelle.</p>
          </div>
        </div>

        <div className="deux">
          <div className="carteg">
            <h4>Clients fidèles (plus de commandes)</h4>
            {st?.clients?.length ? <table className="tbl"><thead><tr><th>Client</th><th>Commandes</th><th>Total</th></tr></thead>
              <tbody>{st.clients.map(c => <tr key={c.email}><td>{c.email}</td><td><b>{c.commandes}</b></td><td>{euros(c.totalCentimes)}</td></tr>)}</tbody></table>
              : <p className="meta petit">Aucune commande confirmée.</p>}
          </div>
          <Validation />
        </div>

        <div className="carteg">
          <h4>Dernières réservations</h4>
          {st?.recentes?.length ? <table className="tbl"><thead><tr><th>Réf.</th><th>Client</th><th>Événement</th><th>Montant</th><th>Statut</th></tr></thead>
            <tbody>{st.recentes.map(r => <tr key={r.ref}><td className="mono">{r.ref}</td><td>{r.email}</td><td>{r.titre}</td><td>{euros(r.montantCentimes)}</td><td><span className={`badge ${r.statut}`}>{r.statut}</span></td></tr>)}</tbody></table>
            : <p className="meta petit">Aucune réservation.</p>}
        </div>

        <Link href="/" className="btn" style={{ alignSelf: 'start', marginTop: 8 }}>← Retour au site</Link>
      </div>
    </>
  );
}

function Controle({ etats, action, pa }) {
  const L = (titre, cle) => {
    const e = etats?.[cle]; const coupe = e === 'maintenance';
    return (
      <div className="ctl">
        <div><b>{titre}</b> <span className={`badge ${coupe ? 'EXPIREE' : 'CONFIRMEE'}`}>{e === 'inconnu' ? 'inconnu' : coupe ? 'coupé' : 'en ligne'}</span></div>
        {coupe
          ? <button className="btn-mini ok" onClick={() => action(cle, 'ok')}>Rétablir</button>
          : <button className="btn-mini ko" onClick={() => action(cle, 'panne')}>Couper</button>}
      </div>
    );
  };
  return (
    <div className="carteg">
      <h4>Contrôle des services (test du tableau de bord)</h4>
      {L('Paiement', 'paiement')}
      {L('Billetterie', 'billetterie')}
      <p className="meta petit">Coupe un service pour voir les alertes, erreurs et indicateurs réagir en direct. Paiements : {pa?.reussi ?? 0} réussis · {pa?.echoue ?? 0} refusés.</p>
    </div>
  );
}

function Validation() {
  const [ref, setRef] = useState(''); const [b, setB] = useState(null); const [msg, setMsg] = useState(''); const [occupe, setOccupe] = useState(false);
  async function chercher(e) {
    e?.preventDefault(); setMsg(''); setB(null);
    try { const r = await fetch(`/api/reservation/billets/${encodeURIComponent(ref.trim())}`); const j = await r.json(); if (!r.ok) { setMsg(j.erreur || 'Billet introuvable'); return; } setB(j); }
    catch { setMsg('Service indisponible'); }
  }
  async function valider() {
    setOccupe(true); setMsg('');
    try { const r = await fetch(`/api/reservation/billets/${encodeURIComponent(b.ref)}/valider`, { method: 'POST' }); const j = await r.json(); if (!r.ok) setMsg(j.erreur || 'Refusé'); else { setB(j); setMsg('✓ Entrée validée'); } }
    catch { setMsg('Service indisponible'); } finally { setOccupe(false); }
  }
  return (
    <div className="carteg">
      <h4>Validation des billets (contrôle à l’entrée)</h4>
      <form onSubmit={chercher} className="valform"><input placeholder="Référence (ex. 3f9a2b7c)" value={ref} onChange={e => setRef(e.target.value)} /><button className="btn" type="submit">Vérifier</button></form>
      {b && <div className="recu" style={{ marginTop: 10 }}>
        <div className="r"><span>Événement</span><b>{b.titre}</b></div>
        <div className="r"><span>Places</span>{b.places}</div>
        <div className="r"><span>Statut</span><span className={`badge ${b.statut}`}>{b.statut}</span></div>
        {b.statut === 'CONFIRMEE' && !b.valideLe && <button className="btn" disabled={occupe} onClick={valider} style={{ marginTop: 6 }}>Valider l’entrée</button>}
        {b.valideLe && <div className="r"><span>Validation</span><b style={{ color: '#1f9d3a' }}>{b.valideLe}</b></div>}
      </div>}
      {msg && <p className={msg.startsWith('✓') ? 'ok-msg' : 'erreur'}>{msg}</p>}
    </div>
  );
}
