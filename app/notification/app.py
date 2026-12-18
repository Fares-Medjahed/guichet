"""Consomme payment.succeeded / payment.failed et envoie le mail correspondant via Mailpit (SMTP)."""
import json
import os
import smtplib
import threading
import time
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import psycopg
from kafka import KafkaConsumer
from prometheus_client import CONTENT_TYPE_LATEST, Counter, generate_latest

env = os.environ.get
DSN = dict(host=env("DB_HOST", "localhost"), port=env("DB_PORT", "5432"), dbname=env("DB_NAME", "notification"),
           user=env("DB_USER", "guichet"), password=env("DB_PASSWORD"))
MAILS = Counter("guichet_mails_envoyes_total", "Mails envoyés", ["type"])
MIGRATION = """CREATE TABLE IF NOT EXISTS envoi (
  reservation_id uuid NOT NULL, type text NOT NULL, envoye_le timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reservation_id, type))"""
ready = False


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/metrics":
            code, ctype, body = 200, CONTENT_TYPE_LATEST, generate_latest()
        elif self.path == "/health":
            code, ctype = (200 if ready else 503), "application/json"
            body = json.dumps({"status": "UP" if ready else "STARTING"}).encode()
        else:
            code, ctype, body = 404, "text/plain", b"not found"
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def build(topic, evt):
    msg = EmailMessage()
    msg["From"] = env("MAIL_FROM", "billetterie@guichet.local")
    msg["To"] = evt["email"]
    if topic == "payment.succeeded":
        msg["Subject"] = f"Vos places pour {evt['titre']}"
        total = f"{evt['montantCentimes'] / 100:.2f}".replace(".", ",")
        msg.set_content(f"Bonjour,\n\nVotre paiement de {total} € est accepté.\n"
                        f"Événement : {evt['titre']}\nPlaces : {evt['places']}\nRéférence : {evt['reservationId']}\n\nÀ bientôt,\nGuichet")
    else:
        msg["Subject"] = f"Paiement refusé pour {evt['titre']}"
        msg.set_content(f"Bonjour,\n\nLe paiement n'a pas abouti. Les places {evt['places']} ont été remises en vente.\n"
                        f"Référence : {evt['reservationId']}\n\nGuichet")
    return msg


def handle(conn, topic, evt):
    key = (evt["reservationId"], topic)
    with conn.transaction():
        cur = conn.execute("INSERT INTO envoi VALUES (%s, %s) ON CONFLICT DO NOTHING", key)
        if cur.rowcount == 0:
            return  # déjà envoyé
        with smtplib.SMTP(env("SMTP_HOST", "localhost"), int(env("SMTP_PORT", "1025")), timeout=10) as smtp:
            smtp.send_message(build(topic, evt))
    MAILS.labels(topic).inc()
    print(f"mail envoyé : {topic} {evt['reservationId']}")


def main():
    global ready
    server = ThreadingHTTPServer(("0.0.0.0", int(env("PORT", "8000"))), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    while True:
        consumer = conn = None
        try:
            conn = psycopg.connect(**DSN, autocommit=True)
            conn.execute(MIGRATION)
            consumer = KafkaConsumer("payment.succeeded", "payment.failed", group_id="notification",
                                     bootstrap_servers=env("KAFKA_BROKERS", "localhost:9092").split(","),
                                     auto_offset_reset="earliest", enable_auto_commit=False)
            ready = True
            print("notification prête")
            for record in consumer:
                try:
                    evt = json.loads(record.value)
                except ValueError:
                    print("message illisible ignoré")
                else:
                    handle(conn, record.topic, evt)
                consumer.commit()
        except Exception as e:  # base, Kafka ou SMTP indisponible : on repart du dernier offset validé
            ready = False
            print(f"erreur, nouvel essai dans 5 s : {e!r}")
            time.sleep(5)
        finally:
            for c in (consumer, conn):
                if c is not None:
                    try:
                        c.close()
                    except Exception:
                        pass


if __name__ == "__main__":
    main()
