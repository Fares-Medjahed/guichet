package fr.guichet.reservation;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.sql.Timestamp;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReservationService {
    // Coupure manuelle de la billetterie (démo tableau de bord)
    public static volatile boolean PANNE = false;

    private static final Logger log = LoggerFactory.getLogger(ReservationService.class);

    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final KafkaTemplate<String, String> kafka;
    private final ObjectMapper json;
    private final RestClient catalogue;
    private final int holdMinutes;

    public ReservationService(JdbcTemplate db, PlatformTransactionManager tm, KafkaTemplate<String, String> kafka,
                              ObjectMapper json, @Value("${guichet.catalogue-url}") String url,
                              @Value("${guichet.hold-minutes}") int holdMinutes) {
        this.db = db;
        this.tx = new TransactionTemplate(tm);
        this.kafka = kafka;
        this.json = json;
        var http = new SimpleClientHttpRequestFactory();
        http.setConnectTimeout(3000);
        http.setReadTimeout(5000);
        this.catalogue = RestClient.builder().baseUrl(url).requestFactory(http).build();
        this.holdMinutes = holdMinutes;
    }

    /** Catégorie (0 = la plus chère) de la rangée d'indice ri. Même formule côté front. */
    static int categorie(int ri, int rangees, int nbCategories) {
        return Math.min(nbCategories - 1, ri * nbCategories / rangees);
    }

    private Map<?, ?> salle(int seanceId) {
        try {
            return catalogue.get().uri("/api/catalogue/seances/{s}/salle", seanceId).retrieve().body(Map.class);
        } catch (HttpClientErrorException.NotFound e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Séance introuvable");
        } catch (RestClientException e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Catalogue indisponible, réessayez");
        }
    }

    /** Toutes les places (libellés) d'une catégorie, dans l'ordre. */
    private List<String> placesCategorie(int ci, int rangees, int parRangee, int nbCat) {
        var out = new ArrayList<String>();
        for (int ri = 0; ri < rangees; ri++) {
            if (categorie(ri, rangees, nbCat) != ci) continue;
            char r = (char) ('A' + ri);
            for (int c = 1; c <= parRangee; c++) out.add("" + r + c);
        }
        return out;
    }

    /** Places restantes par catégorie, pour l'affichage. */
    public Map<String, Object> disponibilites(int seanceId) {
        var salle = salle(seanceId);
        int R = ((Number) salle.get("rangees")).intValue(), S = ((Number) salle.get("placesParRangee")).intValue();
        @SuppressWarnings("unchecked")
        var cats = (List<Map<String, Object>>) salle.get("categories");
        var occ = new HashSet<>(occupees(seanceId));
        var restantes = new ArrayList<Integer>();
        for (int i = 0; i < cats.size(); i++) {
            int libres = 0;
            for (String p : placesCategorie(i, R, S, cats.size())) if (!occ.contains(p)) libres++;
            restantes.add(libres);
        }
        return Map.of("titre", salle.get("titre"), "categories", cats, "restantes", restantes);
    }

    public UUID creer(ReservationController.Demande d) {
        if (PANNE) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Billetterie en maintenance");
        var salle = salle(d.seanceId());
        int R = ((Number) salle.get("rangees")).intValue(), S = ((Number) salle.get("placesParRangee")).intValue();
        @SuppressWarnings("unchecked")
        var cats = (List<Map<String, Object>>) salle.get("categories");
        String titre = String.valueOf(salle.get("titre"));
        int N = cats.size();

        int demande = d.lignes().stream().mapToInt(l -> l.quantite() == null ? 0 : l.quantite()).sum();
        if (demande == 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisissez au moins un billet");
        if (demande > 10) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "10 billets maximum par réservation");

        UUID id = UUID.randomUUID();
        Instant expire = Instant.now().plus(holdMinutes, ChronoUnit.MINUTES);
        var attribuees = new ArrayList<String>();
        var cout = new int[]{0};
        try {
            tx.executeWithoutResult(s -> {
                var occ = new HashSet<>(occupees(d.seanceId()));
                attribuees.clear(); cout[0] = 0;
                for (var ligne : d.lignes()) {
                    int ci = ligne.categorie(), q = ligne.quantite() == null ? 0 : ligne.quantite();
                    if (q == 0) continue;
                    if (ci < 0 || ci >= N) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Catégorie inconnue");
                    int prix = ((Number) cats.get(ci).get("prixCentimes")).intValue();
                    int pris = 0;
                    for (String p : placesCategorie(ci, R, S, N)) {
                        if (pris == q) break;
                        if (occ.contains(p)) continue;
                        occ.add(p); attribuees.add(p); cout[0] += prix; pris++;
                    }
                    if (pris < q) throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Plus assez de places en " + cats.get(ci).get("libelle"));
                }
                Collections.sort(attribuees);
                db.update("INSERT INTO reservation VALUES (?,?,?,?,?,?,'EN_ATTENTE',?)",
                    id, d.seanceId(), d.email(), titre, cout[0], String.join(", ", attribuees), Timestamp.from(expire));
                for (String p : attribuees)
                    db.update("INSERT INTO place_occupee VALUES (?,?,?)", d.seanceId(), p, id);
                var evt = new LinkedHashMap<String, Object>();
                evt.put("reservationId", id.toString());
                evt.put("email", d.email());
                evt.put("titre", titre);
                evt.put("places", String.join(", ", attribuees));
                evt.put("montantCentimes", cout[0]);
                evt.put("carte", d.carte());
                evt.put("expireLe", expire.toString());
                try {
                    db.update("INSERT INTO outbox (topic, cle, payload) VALUES ('reservation.created', ?, ?)",
                        id.toString(), json.writeValueAsString(evt));
                } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
                    throw new IllegalStateException(e);
                }
            });
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Des places viennent d'être prises, réessayez");
        }
        return id;
    }

    public Map<String, Object> lire(UUID id) {
        var rows = db.queryForList("""
            SELECT id, seance_id AS "seanceId", titre, places, montant_centimes AS "montantCentimes", statut
            FROM reservation WHERE id = ?""", id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Réservation introuvable");
        return rows.get(0);
    }

    public List<Map<String, Object>> parEmail(String email) {
        return db.queryForList("""
            SELECT id, seance_id AS "seanceId", titre, places, montant_centimes AS "montantCentimes", statut, cree_le AS "creeLe"
            FROM reservation WHERE lower(email) = lower(?) ORDER BY cree_le DESC LIMIT 50""", email.trim());
    }

    public Map<String, Object> stats() {
        var out = new LinkedHashMap<String, Object>();
        out.put("confirmees", compte("CONFIRMEE"));
        out.put("enAttente", compte("EN_ATTENTE"));
        out.put("echouees", compte("ECHOUEE") + compte("EXPIREE"));
        out.put("recetteCentimes", db.queryForObject(
            "SELECT coalesce(sum(montant_centimes),0) FROM reservation WHERE statut = 'CONFIRMEE'", Long.class));
        out.put("billetsVendus", db.queryForObject(
            "SELECT count(*) FROM place_occupee po JOIN reservation r ON r.id = po.reservation_id WHERE r.statut = 'CONFIRMEE'",
            Long.class));
        // clients qui ont acheté (plusieurs commandes = clients fidèles)
        out.put("clients", db.queryForList("""
            SELECT email, count(*) AS commandes, coalesce(sum(montant_centimes),0) AS "totalCentimes"
            FROM reservation WHERE statut = 'CONFIRMEE'
            GROUP BY email ORDER BY commandes DESC, "totalCentimes" DESC LIMIT 8"""));
        out.put("recentes", db.queryForList("""
            SELECT left(id::text, 8) AS ref, email, titre, montant_centimes AS "montantCentimes", statut, cree_le AS "creeLe"
            FROM reservation ORDER BY cree_le DESC LIMIT 10"""));
        return out;
    }

    private long compte(String statut) {
        return db.queryForObject("SELECT count(*) FROM reservation WHERE statut = ?", Long.class, statut);
    }

    public Map<String, Object> billet(String ref) {
        var rows = db.queryForList("""
            SELECT left(id::text, 8) AS ref, seance_id AS "seanceId", titre, places,
                   montant_centimes AS "montantCentimes", statut, email, valide_le AS "valideLe"
            FROM reservation WHERE id::text LIKE ? LIMIT 1""", ref.trim().toLowerCase() + "%");
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Billet introuvable");
        return rows.get(0);
    }

    public Map<String, Object> valider(String ref) {
        var b = billet(ref);
        if (!"CONFIRMEE".equals(b.get("statut")))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Billet non payé (statut " + b.get("statut") + ")");
        if (b.get("valideLe") != null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Billet déjà validé");
        db.update("UPDATE reservation SET valide_le = now() WHERE left(id::text, 8) = ?", b.get("ref"));
        var out = new LinkedHashMap<String, Object>(b);
        out.put("valideLe", "validé à l'instant");
        return out;
    }

    public List<String> occupees(int seanceId) {
        return db.queryForList("SELECT place FROM place_occupee WHERE seance_id = ?", String.class, seanceId);
    }

    @Scheduled(fixedDelay = 1000)
    public void publierOutbox() {
        for (var row : db.queryForList("SELECT id, topic, cle, payload FROM outbox ORDER BY id LIMIT 50")) {
            try {
                kafka.send((String) row.get("topic"), (String) row.get("cle"), (String) row.get("payload")).get(10, TimeUnit.SECONDS);
            } catch (Exception e) {
                log.warn("Kafka indisponible, nouvel essai : {}", e.toString());
                return;
            }
            db.update("DELETE FROM outbox WHERE id = ?", row.get("id"));
        }
    }

    @Scheduled(fixedDelay = 15000)
    public void expirer() {
        tx.executeWithoutResult(s -> {
            var ids = db.queryForList(
                "UPDATE reservation SET statut = 'EXPIREE' WHERE statut = 'EN_ATTENTE' AND expire_le < now() RETURNING id", UUID.class);
            for (UUID id : ids) db.update("DELETE FROM place_occupee WHERE reservation_id = ?", id);
        });
    }

    @KafkaListener(topics = "payment.succeeded")
    public void paiementReussi(String message) throws Exception {
        UUID id = UUID.fromString(json.readTree(message).path("reservationId").asText());
        int n = db.update("UPDATE reservation SET statut = 'CONFIRMEE' WHERE id = ? AND statut = 'EN_ATTENTE'", id);
        log.info("payment.succeeded {} -> {} ligne(s) confirmée(s)", id, n);
    }

    @KafkaListener(topics = "payment.failed")
    public void paiementEchoue(String message) throws Exception {
        UUID id = UUID.fromString(json.readTree(message).path("reservationId").asText());
        tx.executeWithoutResult(s -> {
            int n = db.update("UPDATE reservation SET statut = 'ECHOUEE' WHERE id = ? AND statut = 'EN_ATTENTE'", id);
            if (n == 1) db.update("DELETE FROM place_occupee WHERE reservation_id = ?", id);
        });
    }
}
