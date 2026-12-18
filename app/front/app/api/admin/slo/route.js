// Tableau de bord admin : indicateurs Prometheus (par serveur + par service) + métier.
// Accès : e-mail (ADMIN_EMAIL) + mot de passe (ADMIN_PASSWORD, défaut "admin").
export const dynamic = 'force-dynamic';

const PROM = () => process.env.PROMETHEUS_URL || 'http://prometheus:9090';
const RES = () => process.env.RESERVATION_URL || 'http://reservation:8080';
const PAI = () => process.env.PAIEMENT_URL || 'http://paiement:3000';
const A = 'uri!~"/actuator.*"';
const TOT = `sum(rate(http_server_requests_seconds_count{${A}}[5m]))`;
const ERR = `sum(rate(http_server_requests_seconds_count{status=~"5..",${A}}[5m]))`;
const DISPO = `100 * (1 - ${ERR} / clamp_min(${TOT}, 1e-9))`;
const MENSUEL = `100 * (1 - sum(increase(http_server_requests_seconds_count{status=~"5..",${A}}[30d])) / clamp_min(sum(increase(http_server_requests_seconds_count{${A}}[30d])), 1))`;
const num = v => (v === undefined || v === null || v === 'NaN' ? null : Number(v));
const nom = m => (m.name || m.app || m.node || m.instance || 'série').replace(/^guichet-/, '').replace(/-1$/, '');

async function instant(expr) {
  const r = await fetch(`${PROM()}/api/v1/query?query=${encodeURIComponent(expr)}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  const d = await r.json();
  return num(d?.data?.result?.[0]?.value?.[1]);
}
async function instantParLabel(expr, label) {
  const r = await fetch(`${PROM()}/api/v1/query?query=${encodeURIComponent(expr)}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  const d = await r.json();
  const o = {};
  (d?.data?.result || []).forEach(s => { o[s.metric[label]] = num(s.value[1]); });
  return o;
}
async function range(expr, multi = false) {
  const fin = Math.floor(Date.now() / 1000), debut = fin - 30 * 60;
  const r = await fetch(`${PROM()}/api/v1/query_range?query=${encodeURIComponent(expr)}&start=${debut}&end=${fin}&step=30`, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  const d = await r.json();
  const series = (d?.data?.result || []).map(s => ({ nom: nom(s.metric), points: s.values.map(([t, v]) => [t, num(v)]) }));
  return multi ? series : (series[0]?.points || []);
}
const dernier = pts => { const f = (pts || []).filter(p => p[1] != null); return f.length ? f[f.length - 1][1] : null; };
async function etatService(url) {
  try { const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(3000) }); const j = await r.json(); return j.maintenance ? 'maintenance' : 'ok'; }
  catch { return 'inconnu'; }
}

export async function GET(req) {
  const u = new URL(req.url);
  const email = (u.searchParams.get('email') || '').trim().toLowerCase();
  const mdp = u.searchParams.get('mdp') || '';
  const admin = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const pass = process.env.ADMIN_PASSWORD || 'admin';
  if (!admin || email !== admin) return Response.json({ erreur: 'Adresse non autorisée' }, { status: 403 });
  if (mdp !== pass) return Response.json({ erreur: 'Mot de passe incorrect' }, { status: 401 });
  try {
    const [disponibilite, latenceP95, mails, servicesUp, mensuel, requetes, courbeDispo,
      cpuNode, memNode, cpuSvc, memSvc, reqs, erreurs, latence, paiements,
      etatPaiement, etatBillet, stats] = await Promise.all([
      instant(DISPO),
      instant(`histogram_quantile(0.95, sum by (le)(rate(http_server_requests_seconds_bucket{${A}}[5m])))`),
      instant('100 * min(1, (sum(guichet_mails_envoyes_total) or vector(0)) / (sum(guichet_paiements_total) > 0))'),
      instant('100 * avg(up{job="guichet-services"})'),
      instant(MENSUEL),
      instant(`${TOT} * 60`),
      range(DISPO),
      range('100 * (1 - avg by (node)(rate(node_cpu_seconds_total{mode="idle"}[1m])))', true),
      range('100 * (1 - sum by (node)(node_memory_MemAvailable_bytes) / sum by (node)(node_memory_MemTotal_bytes))', true),
      range('sum by (name)(rate(container_cpu_usage_seconds_total{name=~"guichet-.*"}[1m])) * 100', true),
      range('sum by (name)(container_memory_working_set_bytes{name=~"guichet-.*"}) / 1048576', true),
      range(`sum by (app)(rate(http_server_requests_seconds_count{${A}}[1m]))`, true),
      range(`sum by (app)(rate(http_server_requests_seconds_count{status=~"5..",${A}}[1m]))`, true),
      range(`histogram_quantile(0.95, sum by (le, app)(rate(http_server_requests_seconds_bucket{${A}}[5m]))) * 1000`, true),
      instantParLabel('sum by (resultat)(guichet_paiements_total)', 'resultat'),
      etatService(`${PAI()}/api/paiement/etat`),
      etatService(`${RES()}/api/reservation/etat`),
      fetch(`${RES()}/api/reservation/stats`, { cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]);

    const noms = [...new Set([...cpuNode, ...memNode].map(s => s.nom))];
    const serveurs = noms.map(n => {
      const c = cpuNode.find(s => s.nom === n), m = memNode.find(s => s.nom === n);
      return { nom: n, cpu: dernier(c?.points), mem: dernier(m?.points), cpuSerie: c?.points || [], memSerie: m?.points || [] };
    });

    return Response.json({
      maj: Date.now(),
      sli: { disponibilite, latenceP95, mails, servicesUp, mensuel },
      requetes, courbeDispo,
      serveurs,
      services: { cpu: cpuSvc, mem: memSvc, reqs, erreurs, latence },
      paiements: { reussi: paiements.reussi || 0, echoue: paiements.echoue || 0 },
      etats: { paiement: etatPaiement, billetterie: etatBillet },
      stats,
    });
  } catch {
    return Response.json({ erreur: 'Prometheus indisponible (présent en test local et sur le cluster)' }, { status: 503 });
  }
}

// Actions admin : couper / rétablir un service (relayées vers le service concerné)
export async function POST(req) {
  const u = new URL(req.url);
  const email = (u.searchParams.get('email') || '').trim().toLowerCase();
  const mdp = u.searchParams.get('mdp') || '';
  if (email !== (process.env.ADMIN_EMAIL || '').trim().toLowerCase()) return Response.json({ erreur: 'Non autorisé' }, { status: 403 });
  if (mdp !== (process.env.ADMIN_PASSWORD || 'admin')) return Response.json({ erreur: 'Mot de passe incorrect' }, { status: 401 });
  const service = u.searchParams.get('service'); // paiement | billetterie
  const action = u.searchParams.get('action');   // panne | ok
  const cible = service === 'paiement' ? `${PAI()}/api/paiement/${action}` : `${RES()}/api/reservation/${action}`;
  try {
    const r = await fetch(cible, { method: 'POST', signal: AbortSignal.timeout(4000) });
    return Response.json(await r.json(), { status: r.status });
  } catch {
    return Response.json({ erreur: 'Service injoignable' }, { status: 503 });
  }
}
