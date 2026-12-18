CREATE TABLE salle (
  id serial PRIMARY KEY, nom text NOT NULL, ville text NOT NULL,
  rangees int NOT NULL CHECK (rangees BETWEEN 1 AND 26), places_par_rangee int NOT NULL CHECK (places_par_rangee > 0)
);
CREATE TABLE evenement (
  id serial PRIMARY KEY, titre text NOT NULL, categorie text NOT NULL, description text NOT NULL,
  salle_id int NOT NULL REFERENCES salle(id)
);
CREATE TABLE seance (
  id serial PRIMARY KEY, evenement_id int NOT NULL REFERENCES evenement(id), debut timestamptz NOT NULL
);
CREATE TABLE tarif (
  id serial PRIMARY KEY, evenement_id int NOT NULL REFERENCES evenement(id),
  libelle text NOT NULL, prix_centimes int NOT NULL CHECK (prix_centimes >= 50)
);
INSERT INTO salle (nom, ville, rangees, places_par_rangee) VALUES
  ('Le Transbordeur','Villeurbanne',8,12), ('Théâtre des Célestins','Lyon',6,10), ('La Belle Électrique','Grenoble',7,10);
INSERT INTO evenement (titre, categorie, description, salle_id) VALUES
  ('Nuit Électronique','Concert','Une nuit de musique électronique, trois artistes et une scénographie lumineuse.',1),
  ('Cyrano de Bergerac','Théâtre','Le classique d''Edmond Rostand dans une mise en scène contemporaine.',2),
  ('Jazz au Sommet','Concert','Un quintette de jazz pour une soirée entre standards et compositions originales.',3),
  ('Stand-up Club','Humour','Cinq humoristes, dix minutes chacun, aucun filet.',2);
INSERT INTO seance (evenement_id, debut) VALUES
  (1,'2027-02-12 21:00+01'),(1,'2027-02-13 21:00+01'),(2,'2027-03-05 20:00+01'),(2,'2027-03-06 20:00+01'),
  (3,'2027-03-19 20:30+01'),(4,'2027-04-02 21:00+02');
INSERT INTO tarif (evenement_id, libelle, prix_centimes) VALUES
  (1,'Plein',3200),(1,'Étudiant',2200),(2,'Plein',2800),(2,'Étudiant',1500),(3,'Plein',2500),(3,'Étudiant',1800),(4,'Plein',1900),(4,'Étudiant',1200);
