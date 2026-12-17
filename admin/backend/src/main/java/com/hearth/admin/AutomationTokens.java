package com.hearth.admin;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/*
 * Automation keys: let a scheduled job (the daily Google Drive product-list run) change products without a
 * person signing in. A key only grants the Products module, expires, can be revoked, and is stored as a
 * SHA-256 hash; the key itself is shown once, to the browser that created it. Sent as
 * "Authorization: Bearer thpauto_…". Every change made with a key is in the audit log as "automation:<name>".
 */
@Entity
@Table(name = "automation_tokens", indexes = @Index(name = "idx_automation_token_hash", columnList = "tokenHash", unique = true))
class AutomationToken extends BaseEntity {
  @Column(length = 120) public String name;
  @Column(length = 64) public String tokenHash;
  @Column(length = 120) public String createdBy;
  public Instant expiresAt;
  public Instant lastUsedAt;
  public boolean revoked;
}

interface AutomationTokenRepository extends JpaRepository<AutomationToken, Long> {
  Optional<AutomationToken> findByTokenHash(String tokenHash);
  List<AutomationToken> findAllByOrderByIdDesc();
}

@Service
class AutomationTokenService {
  static final String PREFIX = "thpauto_";
  /** What an automation key may do. Products only: no orders, customers, settings or users. */
  static final List<String> MODULES = List.of("products");
  private final AutomationTokenRepository repo;
  private final SecureRandom random = new SecureRandom();
  AutomationTokenService(AutomationTokenRepository repo) { this.repo = repo; }

  record Created(AutomationToken token, String rawKey) {}

  Created create(String name, int days, String createdBy) {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String raw = PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    var t = new AutomationToken();
    t.name = name;
    t.tokenHash = hash(raw);
    t.createdBy = createdBy;
    t.expiresAt = Instant.now().plus(Duration.ofDays(days));
    return new Created(repo.save(t), raw);
  }

  /** The signed-in identity for a valid key, or empty. */
  Optional<Authentication> authenticate(String raw) {
    if (raw == null || !raw.startsWith(PREFIX) || raw.length() > 100) return Optional.empty();
    return repo.findByTokenHash(hash(raw))
        .filter(t -> !t.revoked && t.expiresAt != null && t.expiresAt.isAfter(Instant.now()))
        .map(t -> {
          if (t.lastUsedAt == null || t.lastUsedAt.isBefore(Instant.now().minus(Duration.ofMinutes(10)))) {
            t.lastUsedAt = Instant.now();
            repo.save(t);
          }
          var authorities = MODULES.stream().map(m -> new SimpleGrantedAuthority("MODULE_" + m)).toList();
          return new UsernamePasswordAuthenticationToken("automation:" + t.name, null, authorities);
        });
  }

  static String hash(String raw) {
    try {
      byte[] d = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(d);
    } catch (Exception e) { throw new IllegalStateException(e); }
  }
}

@RestController
@RequestMapping("/api/automation/tokens")
@PreAuthorize("hasAuthority('MODULE_companySettings')")
class AutomationTokenController {
  private final AutomationTokenRepository repo;
  private final AutomationTokenService service;
  private final AuditService audit;
  AutomationTokenController(AutomationTokenRepository repo, AutomationTokenService service, AuditService audit) {
    this.repo = repo; this.service = service; this.audit = audit;
  }

  record CreateRequest(String name, Integer days) {}

  @GetMapping
  List<Map<String, Object>> list() {
    return repo.findAllByOrderByIdDesc().stream().map(AutomationTokenController::view).toList();
  }

  @PostMapping
  Map<String, Object> create(@RequestBody CreateRequest body, Authentication a, HttpServletRequest req) {
    if (a != null && a.getName().startsWith("automation:")) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "An automation key cannot create keys");
    String name = Optional.ofNullable(body.name()).orElse("").trim();
    if (name.isBlank() || name.length() > 120) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Give the key a name of up to 120 characters");
    int days = Optional.ofNullable(body.days()).orElse(180);
    if (days < 1 || days > 365) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A key can last 1 to 365 days");
    var created = service.create(name, days, a == null ? "system" : a.getName());
    audit.log(a, "CREATE", "AUTOMATION_KEY", created.token().id, "Automation key \"" + name + "\" (products only, " + days + " days)", req);
    var out = new LinkedHashMap<>(view(created.token()));
    out.put("key", created.rawKey());       // returned once; only its hash is stored
    return out;
  }

  @DeleteMapping("/{id}")
  Map<String, Object> revoke(@PathVariable("id") Long id, Authentication a, HttpServletRequest req) {
    var t = repo.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    t.revoked = true;
    repo.save(t);
    audit.log(a, "REVOKE", "AUTOMATION_KEY", id, "Revoked automation key \"" + t.name + "\"", req);
    return view(t);
  }

  static Map<String, Object> view(AutomationToken t) {
    var m = new LinkedHashMap<String, Object>();
    m.put("id", t.id);
    m.put("name", t.name);
    m.put("createdBy", t.createdBy);
    m.put("createdAt", t.createdAt);
    m.put("expiresAt", t.expiresAt);
    m.put("lastUsedAt", t.lastUsedAt);
    m.put("revoked", t.revoked);
    m.put("active", !t.revoked && t.expiresAt != null && t.expiresAt.isAfter(Instant.now()));
    m.put("scope", "Products only");
    return m;
  }
}
