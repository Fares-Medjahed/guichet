package fr.guichet.reservation;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/reservation")
public class ReservationController {
    public record Ligne(@NotNull Integer categorie, @NotNull @Min(0) @Max(10) Integer quantite) {}
    public record Demande(
        @NotNull Integer seanceId,
        @NotBlank @Email String email,
        @NotEmpty @Size(max = 6) List<@Valid Ligne> lignes,
        @NotNull @Pattern(regexp = "pm_card_visa|pm_card_chargeDeclined") String carte) {}

    private final ReservationService service;

    public ReservationController(ReservationService service) {
        this.service = service;
    }

    @PostMapping("/reservations")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> creer(@Valid @RequestBody Demande d) {
        return service.lire(service.creer(d));
    }

    // « Compte » de démonstration : l'e-mail suffit pour retrouver ses billets (pas de mot de passe, pas de table utilisateurs)
    @GetMapping("/reservations")
    public List<Map<String, Object>> parEmail(@RequestParam String email) {
        return service.parEmail(email);
    }

    @GetMapping("/reservations/{id}")
    public Map<String, Object> lire(@PathVariable UUID id) {
        return service.lire(id);
    }

    // Tableau de bord admin : chiffres d'affaires, billets vendus, meilleurs clients
    // Coupure / rétablissement de la billetterie (démo tableau de bord)
    @PostMapping("/panne")
    public Map<String, Object> panne() { ReservationService.PANNE = true; return Map.of("maintenance", true); }

    @PostMapping("/ok")
    public Map<String, Object> retablir() { ReservationService.PANNE = false; return Map.of("maintenance", false); }

    @GetMapping("/etat")
    public Map<String, Object> etat() { return Map.of("maintenance", ReservationService.PANNE); }

    @GetMapping("/stats")
    public Map<String, Object> stats() {
        return service.stats();
    }

    // Validation d'un billet à l'entrée (par sa référence courte ou complète)
    @GetMapping("/billets/{ref}")
    public Map<String, Object> billet(@PathVariable String ref) {
        return service.billet(ref);
    }

    @PostMapping("/billets/{ref}/valider")
    public Map<String, Object> valider(@PathVariable String ref) {
        return service.valider(ref);
    }

    @GetMapping("/seances/{seanceId}/disponibilites")
    public Map<String, Object> dispo(@PathVariable int seanceId) {
        return service.disponibilites(seanceId);
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, String>> erreur(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("erreur", String.valueOf(e.getReason())));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<Map<String, String>> invalide(MethodArgumentNotValidException e) {
        var champ = e.getBindingResult().getFieldErrors().stream().findFirst().map(f -> f.getField()).orElse("requête");
        return ResponseEntity.badRequest().body(Map.of("erreur", "Champ invalide : " + champ));
    }
}
