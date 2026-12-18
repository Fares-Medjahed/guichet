// Métriques Prometheus minimales du front (processus Node).
export const dynamic = 'force-dynamic';
export function GET() {
  const m = process.memoryUsage();
  const corps = [
    '# HELP guichet_front_up Le front répond',
    '# TYPE guichet_front_up gauge', 'guichet_front_up 1',
    '# HELP process_uptime_seconds Durée de vie du processus',
    '# TYPE process_uptime_seconds gauge', `process_uptime_seconds ${process.uptime().toFixed(0)}`,
    '# HELP process_resident_memory_bytes Mémoire résidente',
    '# TYPE process_resident_memory_bytes gauge', `process_resident_memory_bytes ${m.rss}`,
    '# HELP nodejs_heap_used_bytes Tas Node utilisé',
    '# TYPE nodejs_heap_used_bytes gauge', `nodejs_heap_used_bytes ${m.heapUsed}`, '',
  ].join('\n');
  return new Response(corps, { headers: { 'content-type': 'text/plain; version=0.0.4' } });
}
