package fr.guichet.catalogue;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/catalogue")
public class CatalogueController {
    private final JdbcTemplate db;

    public CatalogueController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping("/evenements")
    public List<Map<String, Object>> evenements() {
        return db.queryForList("""
            SELECT e.id, e.titre, e.categorie, e.description, s.nom AS salle, s.ville,
                   (SELECT min(prix_centimes) FROM tarif t WHERE t.evenement_id = e.id) AS "prixMin",
                   (SELECT min(se.id) FROM seance se WHERE se.evenement_id = e.id) AS "seanceId",
                   s.rangees * s.places_par_rangee AS capacite
            FROM evenement e JOIN salle s ON s.id = e.salle_id ORDER BY e.id""");
    }

    @GetMapping("/evenements/{id}")
    public Map<String, Object> evenement(@PathVariable int id) {
        var rows = db.queryForList("""
            SELECT e.id, e.titre, e.categorie, e.description, s.nom AS salle, s.ville,
                   s.rangees, s.places_par_rangee AS "placesParRangee"
            FROM evenement e JOIN salle s ON s.id = e.salle_id WHERE e.id = ?""", id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Événement introuvable");
        var out = new HashMap<>(rows.get(0));
        out.put("seances", db.query("SELECT id, debut FROM seance WHERE evenement_id = ? ORDER BY debut",
            (rs, i) -> Map.of("id", rs.getInt("id"), "debut", rs.getTimestamp("debut").toInstant().toString()), id));
        // tarifs = categories, de la plus chere (proche scene) a la moins chere
        out.put("categories", db.queryForList(
            "SELECT id, libelle, couleur, prix_centimes AS \"prixCentimes\" FROM tarif WHERE evenement_id = ? ORDER BY prix_centimes DESC", id));
        return out;
    }

    /** Appelé par le service reservation : plan de salle + catégories ordonnées pour calculer le prix par place. */
    @GetMapping("/seances/{seanceId}/salle")
    public Map<String, Object> salle(@PathVariable int seanceId) {
        var rows = db.queryForList("""
            SELECT e.id AS "evenementId", e.titre, s.rangees, s.places_par_rangee AS "placesParRangee"
            FROM seance se JOIN evenement e ON e.id = se.evenement_id JOIN salle s ON s.id = e.salle_id
            WHERE se.id = ?""", seanceId);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Séance introuvable");
        var out = new HashMap<>(rows.get(0));
        out.put("categories", db.queryForList(
            "SELECT libelle, couleur, prix_centimes AS \"prixCentimes\" FROM tarif WHERE evenement_id = ? ORDER BY prix_centimes DESC",
            out.get("evenementId")));
        return out;
    }
}
