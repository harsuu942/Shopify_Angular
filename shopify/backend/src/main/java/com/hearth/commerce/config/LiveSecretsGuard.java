package com.hearth.commerce.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * On a live server (render or prod profile) refuse to start while the signing
 * and sync secrets are still the example values that are visible in the repo.
 * Anyone who knows those values could sign their own login tokens or call the
 * internal sync endpoints.
 */
@Configuration @Profile("render | prod")
class LiveSecretsGuard {
  LiveSecretsGuard(@Value("${app.jwt.secret:}") String jwtSecret,
                   @Value("${app.catalogue-sync-secret:}") String syncSecret) {
    check("JWT_SECRET", jwtSecret, 32);
    check("CATALOGUE_SYNC_SECRET", syncSecret, 24);
  }

  private static void check(String name, String value, int minLength) {
    String v = value == null ? "" : value.trim();
    String lower = v.toLowerCase();
    if (v.length() < minLength || lower.startsWith("local-") || lower.contains("change-before-production")
        || lower.contains("change-now") || lower.contains("changeme") || lower.contains("example")) {
      throw new IllegalStateException(name + " is missing or still the example value from the repo. "
          + "Set a long random value (at least " + minLength + " characters) in the server environment before starting.");
    }
  }
}
