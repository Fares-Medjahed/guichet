CREATE TABLE reservation (
  id uuid PRIMARY KEY, seance_id int NOT NULL, email text NOT NULL, titre text NOT NULL,
  montant_centimes int NOT NULL, places text NOT NULL,
  statut text NOT NULL CHECK (statut IN ('EN_ATTENTE','CONFIRMEE','ECHOUEE','EXPIREE')),
  expire_le timestamptz NOT NULL, cree_le timestamptz NOT NULL DEFAULT now()
);
-- la clé primaire empêche deux réservations de prendre la même place
CREATE TABLE place_occupee (
  seance_id int NOT NULL, place text NOT NULL,
  reservation_id uuid NOT NULL REFERENCES reservation(id),
  PRIMARY KEY (seance_id, place)
);
-- outbox : l'événement est écrit dans la même transaction que la réservation
CREATE TABLE outbox (
  id bigserial PRIMARY KEY, topic text NOT NULL, cle text NOT NULL, payload text NOT NULL
);
