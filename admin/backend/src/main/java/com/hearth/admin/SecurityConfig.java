package com.hearth.admin;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.stereotype.Component;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.OncePerRequestFilter;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Configuration @EnableMethodSecurity
class SecurityConfig {
  @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }
  @Bean SecurityFilterChain chain(HttpSecurity http, JwtFilter jwt, CorsConfigurationSource cors) throws Exception {
    return http.csrf(c->c.disable()).cors(c->c.configurationSource(cors))
      .sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
      .authorizeHttpRequests(a->a.requestMatchers("/api/auth/login","/actuator/health","/api/internal/**").permitAll().requestMatchers(HttpMethod.GET,"/api/settings/shipping","/api/product-images/**","/api/products/import-workbook/sample").permitAll().anyRequest().authenticated())
      .exceptionHandling(e -> e.authenticationEntryPoint((request, response, failure) -> response.setStatus(401)))
      .addFilterBefore(jwt, UsernamePasswordAuthenticationFilter.class)
      .headers(h->h.frameOptions(f->f.deny()).contentTypeOptions(c->{})
        .contentSecurityPolicy(c->c.policyDirectives("default-src 'none'; frame-ancestors 'none'; base-uri 'none'"))
        .addHeaderWriter(new StaticHeadersWriter("Referrer-Policy","no-referrer"))
        .addHeaderWriter(new StaticHeadersWriter("Permissions-Policy","camera=(), microphone=(), geolocation=()")))
      .build();
  }
  @Bean @org.springframework.context.annotation.Primary CorsConfigurationSource cors(@Value("${app.cors-origin}") String origins) {
    var allowed=java.util.Arrays.stream(origins.split(",")).map(String::trim).filter(s->!s.isBlank()).toList();
    var c=new CorsConfiguration(); c.setAllowedOrigins(allowed); c.setAllowedMethods(List.of("GET","POST","PUT","DELETE","OPTIONS")); c.setAllowedHeaders(List.of("Authorization","Content-Type","Idempotency-Key"));c.setExposedHeaders(List.of("X-RateLimit-Limit","X-RateLimit-Remaining","Retry-After"));c.setAllowCredentials(false);c.setMaxAge(3600L);
    var source=new UrlBasedCorsConfigurationSource(); source.registerCorsConfiguration("/**",c); return source;
  }
}

@Component
class JwtService {
  private final SecretKey key; private final long minutes;
  JwtService(@Value("${app.jwt.secret}") String secret,@Value("${app.jwt.expiration-minutes}") long minutes) { this.key=Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8)); this.minutes=minutes; }
  String create(AdminUser u) { var now=Instant.now(); return Jwts.builder().subject(u.email).claim("name",u.name).claim("role",u.role).issuedAt(java.util.Date.from(now)).expiration(java.util.Date.from(now.plus(minutes,ChronoUnit.MINUTES))).signWith(key).compact(); }
  io.jsonwebtoken.Claims parse(String token) { return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload(); }
}

@Component
class JwtFilter extends OncePerRequestFilter {
  private final JwtService jwt;
  private final AdminUserRepository users;
  private final AdminAccess access;
  private final AutomationTokenService automation;
  JwtFilter(JwtService jwt, AdminUserRepository users, AdminAccess access, AutomationTokenService automation) {
    this.jwt = jwt;
    this.users = users;
    this.access = access;
    this.automation = automation;
  }
  protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain) throws java.io.IOException,jakarta.servlet.ServletException {
    var h=req.getHeader(HttpHeaders.AUTHORIZATION);
    if(h!=null && !h.isBlank()) {
      String rawToken = null;
      if (h.startsWith("Bearer ") || h.startsWith("bearer ")) rawToken = h.substring(7).trim();
      else if (h.startsWith("Basic ") || h.startsWith("basic ")) rawToken = h.substring(6).trim();
      else if (h.contains(".")) rawToken = h.trim();
      if (rawToken != null && rawToken.startsWith(AutomationTokenService.PREFIX)) {
        // Automation key (daily product-list run): products module only.
        automation.authenticate(rawToken).ifPresent(auth -> org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(auth));
        rawToken = null;
      }
      if (rawToken != null && !rawToken.isBlank()) {
        String email = null;
        try {
          email = jwt.parse(rawToken).getSubject();
        } catch (io.jsonwebtoken.JwtException | IllegalArgumentException ignored) {}
        if (email != null) {
          users.findByEmailIgnoreCase(email).filter(user -> user.active).ifPresent(user -> {
            var authorities = new java.util.ArrayList<SimpleGrantedAuthority>();
            for (String module : access.modules(user)) {
              authorities.add(new SimpleGrantedAuthority("MODULE_" + module));
            }
            if (access.isSuperAdmin(user)) authorities.add(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"));
            var auth = new UsernamePasswordAuthenticationToken(user.email, null, authorities);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(auth);
          });
        }
      }
    }
    chain.doFilter(req,res);
  }
}
