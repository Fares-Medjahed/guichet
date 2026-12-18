// Proxy vers les microservices : les URLs sont lues au runtime (compose ou Kubernetes).
export const dynamic = 'force-dynamic';

const cibles = {
  catalogue: () => process.env.CATALOGUE_URL || 'http://localhost:8081',
  reservation: () => process.env.RESERVATION_URL || 'http://localhost:8082',
  paiement: () => process.env.PAIEMENT_URL || 'http://localhost:8083',
};

async function proxy(req, { params }) {
  const { chemin } = await params;
  const cible = cibles[chemin[0]];
  if (!cible || chemin.some(s => s === '..' || s.includes('/'))) return Response.json({ erreur: 'Route inconnue' }, { status: 404 });
  try {
    const r = await fetch(`${cible()}/api/${chemin.map(encodeURIComponent).join('/')}${new URL(req.url).search}`, {
      method: req.method,
      headers: { 'content-type': 'application/json' },
      body: req.method === 'POST' ? await req.text() : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json' } });
  } catch {
    return Response.json({ erreur: 'Service indisponible, réessayez dans un instant' }, { status: 503 });
  }
}

export { proxy as GET, proxy as POST };
