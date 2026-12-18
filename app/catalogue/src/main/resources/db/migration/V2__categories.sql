ALTER TABLE tarif ADD COLUMN couleur text NOT NULL DEFAULT '#8b8b8b';
DELETE FROM tarif;
-- 4 categories par evenement, de la plus chere (proche scene) a la moins chere
INSERT INTO tarif (evenement_id, libelle, prix_centimes, couleur) VALUES
  (1,'Catégorie Or',14900,'#e0b64d'),(1,'Catégorie 1',11900,'#a855f7'),(1,'Catégorie 2',8900,'#3b82f6'),(1,'Catégorie 3',6900,'#22c55e'),
  (2,'Catégorie Or',6900,'#e0b64d'),(2,'Catégorie 1',5500,'#a855f7'),(2,'Catégorie 2',4200,'#3b82f6'),(2,'Catégorie 3',3000,'#22c55e'),
  (3,'Catégorie Or',5900,'#e0b64d'),(3,'Catégorie 1',4500,'#a855f7'),(3,'Catégorie 2',3500,'#3b82f6'),(3,'Catégorie 3',2500,'#22c55e'),
  (4,'Catégorie Or',4500,'#e0b64d'),(4,'Catégorie 1',3500,'#a855f7'),(4,'Catégorie 2',2800,'#3b82f6'),(4,'Catégorie 3',2000,'#22c55e');
