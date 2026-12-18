const express = require('express');
const { Kafka } = require('kafkajs');
const { Pool } = require('pg');
const prom = require('prom-client');
const Stripe = require('stripe');

const env = process.env;
const stripe = env.STRIPE_SECRET_KEY ? Stripe(env.STRIPE_SECRET_KEY) : null;
if (env.STRIPE_SECRET_KEY && !env.STRIPE_SECRET_KEY.startsWith('sk_test_')) {
  console.error('Refus de démarrer : seule une clé Stripe de test (sk_test_...) est acceptée.');
  process.exit(1);
}

const db = new Pool({
  host: env.DB_HOST || 'localhost', port: env.DB_PORT || 5432, database: env.DB_NAME || 'paiement',
  user: env.DB_USER || 'guichet', password: env.DB_PASSWORD, max: 5,
});
const kafka = new Kafka({ clientId: 'paiement', brokers: (env.KAFKA_BROKERS || 'localhost:9092').split(','), retry: { retries: 10 } });
const producer = kafka.producer();
const consumer = kafka.consumer({ groupId: 'paiement' });
prom.collectDefaultMetrics();
const compteur = new prom.Counter({ name: 'guichet_paiements_total', help: 'Paiements terminés', labelNames: ['resultat'] });
let pret = false;
let maintenance = false; // coupure manuelle depuis la page admin, pour tester le tableau de bord

const migrations = [
  `CREATE TABLE paiement (
     reservation_id uuid PRIMARY KEY,
     evenement jsonb NOT NULL,
     intent_id text,
     statut text NOT NULL CHECK (statut IN ('EN_COURS','REUSSI','ECHOUE')),
     publie boolean NOT NULL DEFAULT false,
     cree_le timestamptz NOT NULL DEFAULT now())`,
];

async function migrer() {
  const c = await db.connect();
  try {
    await c.query('SELECT pg_advisory_lock(4242)');
    await c.query('CREATE TABLE IF NOT EXISTS migration (version int PRIMARY KEY)');
    const { rows } = await c.query('SELECT coalesce(max(version), 0) AS v FROM migration');
    for (let v = rows[0].v; v < migrations.length; v++) {
      await c.query('BEGIN');
      await c.query(migrations[v]);
      await c.query('INSERT INTO migration VALUES ($1)', [v + 1]);
      await c.query('COMMIT');
    }
  } finally {
    await c.query('SELECT pg_advisory_unlock(4242)').catch(() => {});
    c.release();
  }
}

async function terminer(id, statut) {
  await db.query(`UPDATE paiement SET statut = $2 WHERE reservation_id = $1 AND statut = 'EN_COURS'`, [id, statut]);
  await publier();
}

// Publie tout résultat pas encore envoyé à Kafka (rejoué en cas de panne).
let enPublication = false;
async function publier() {
  if (enPublication) return;
  enPublication = true;
  try {
    const { rows } = await db.query(`SELECT reservation_id, evenement, statut FROM paiement WHERE statut <> 'EN_COURS' AND NOT publie`);
    for (const p of rows) {
      const ok = p.statut === 'REUSSI';
      const { carte, ...infos } = p.evenement;
      await producer.send({ topic: ok ? 'payment.succeeded' : 'payment.failed',
        messages: [{ key: p.reservation_id, value: JSON.stringify(infos) }] });
      await db.query('UPDATE paiement SET publie = true WHERE reservation_id = $1', [p.reservation_id]);
      compteur.inc({ resultat: ok ? 'reussi' : 'echoue' });
    }
  } finally { enPublication = false; }
}

async function traiter(evt) {
  const id = evt.reservationId;
  await db.query(`INSERT INTO paiement (reservation_id, evenement, statut) VALUES ($1, $2, 'EN_COURS') ON CONFLICT DO NOTHING`, [id, evt]);
  const { rows } = await db.query('SELECT statut, intent_id FROM paiement WHERE reservation_id = $1', [id]);
  if (rows[0].statut !== 'EN_COURS' || rows[0].intent_id) return;
  if (new Date(evt.expireLe) < new Date()) return terminer(id, 'ECHOUE');

  if (!stripe) { // mode simulé tant qu'aucune clé Stripe n'est fournie
    return terminer(id, evt.carte === 'pm_card_visa' ? 'REUSSI' : 'ECHOUE');
  }
  try {
    const intent = await stripe.paymentIntents.create({
      amount: evt.montantCentimes, currency: 'eur', payment_method: evt.carte, confirm: true,
      automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
      metadata: { reservationId: id },
    }, { idempotencyKey: `reservation-${id}` });
    await db.query('UPDATE paiement SET intent_id = $2 WHERE reservation_id = $1', [id, intent.id]);
    if (!env.STRIPE_WEBHOOK_SECRET && intent.status === 'succeeded') await terminer(id, 'REUSSI');
  } catch (e) {
    if (e.type === 'StripeCardError') return terminer(id, 'ECHOUE');
    throw e; // erreur réseau : Kafka rejouera le message
  }
}

// Filet de sécurité : si un webhook n'arrive pas, on interroge Stripe.
async function reconcilier() {
  await publier();
  if (!stripe) return;
  const { rows } = await db.query(`SELECT reservation_id, intent_id FROM paiement
    WHERE statut = 'EN_COURS' AND intent_id IS NOT NULL AND cree_le < now() - interval '30 seconds'`);
  for (const p of rows) {
    const i = await stripe.paymentIntents.retrieve(p.intent_id);
    if (i.status === 'succeeded') await terminer(p.reservation_id, 'REUSSI');
    else if (['canceled', 'requires_payment_method'].includes(i.status)) await terminer(p.reservation_id, 'ECHOUE');
  }
}

const app = express();
app.get('/health', async (_req, res) => {
  try { await db.query('SELECT 1'); res.status(pret ? 200 : 503).json({ status: pret ? 'UP' : 'STARTING', stripe: stripe ? 'test' : 'simule' }); }
  catch { res.status(503).json({ status: 'DOWN' }); }
});
app.get('/metrics', async (_req, res) => {
  if (maintenance) return res.status(503).end('# service coupe (maintenance)\n');
  res.type(prom.register.contentType).send(await prom.register.metrics());
});
// Coupure / rétablissement du paiement (démo tableau de bord)
app.post('/api/paiement/panne', (_req, res) => { maintenance = true; res.json({ maintenance }); });
app.post('/api/paiement/ok', (_req, res) => { maintenance = false; res.json({ maintenance }); });
app.get('/api/paiement/etat', (_req, res) => res.json({ maintenance }));
app.post('/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) return res.status(503).json({ erreur: 'Webhook non configuré' });
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET); }
  catch { return res.status(400).json({ erreur: 'Signature invalide' }); }
  const id = event.data.object?.metadata?.reservationId;
  try {
    if (id && event.type === 'payment_intent.succeeded') await terminer(id, 'REUSSI');
    if (id && event.type === 'payment_intent.payment_failed') await terminer(id, 'ECHOUE');
    res.json({ recu: true });
  } catch (e) { console.error(e); res.status(500).json({ erreur: 'Erreur interne' }); }
});

(async () => {
  app.listen(env.PORT || 3000);
  await migrer();
  const admin = kafka.admin();
  await admin.connect();
  await admin.createTopics({ waitForLeaders: true, topics: ['reservation.created', 'payment.succeeded', 'payment.failed'].map(topic => ({ topic })) }).catch(e => console.warn(e.message));
  await admin.disconnect();
  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: 'reservation.created', fromBeginning: true });
  await consumer.run({ eachMessage: async ({ message }) => {
    let evt;
    try { evt = JSON.parse(message.value.toString()); } catch { return console.error('Message illisible ignoré'); }
    if (maintenance) return; // coupé : les paiements restent en attente
    await traiter(evt);
  }});
  setInterval(() => reconcilier().catch(e => console.error('reconciliation:', e.message)), 10000);
  pret = true;
  console.log(`paiement prêt (${stripe ? 'Stripe test' : 'mode simulé'})`);
})().catch(e => { console.error(e); process.exit(1); });
