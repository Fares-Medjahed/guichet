-- Marque de validation du billet à l'entrée (NULL = pas encore validé)
ALTER TABLE reservation ADD COLUMN IF NOT EXISTS valide_le timestamptz;
