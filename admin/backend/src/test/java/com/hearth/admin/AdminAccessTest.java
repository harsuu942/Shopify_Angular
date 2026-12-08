package com.hearth.admin;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AdminAccessTest {
  @Test
  void existingTokenUsesCurrentRoleAndCannotAuthenticateAfterDeactivation() throws Exception {
    var users = mock(AdminUserRepository.class);
    var roles = mock(AdminRoleRepository.class);
    var jwt = new JwtService("a-long-test-only-signing-secret-used-by-this-test", 10);
    var user = new AdminUser();
    user.email = "staff@example.test";
    when(users.findByEmailIgnoreCase(user.email)).thenReturn(Optional.of(user));
    var role = new AdminRole();
    role.code = "CUSTOM_STAFF";
    role.modules = "products";
    when(roles.findByCode(role.code)).thenReturn(Optional.of(role));

    var token = jwt.create(user);
    user.role = role.code;
    var filter = new JwtFilter(jwt, users, new AdminAccess(roles));
    try {
      filter.doFilter(request(token), new MockHttpServletResponse(), (request, response) -> {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertEquals(java.util.List.of("MODULE_products"),
            authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).toList());
      });
      SecurityContextHolder.clearContext();
      role.modules = "inventory";
      filter.doFilter(request(token), new MockHttpServletResponse(), (request, response) -> {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertEquals(java.util.List.of("MODULE_inventory"),
            authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).toList());
      });
      SecurityContextHolder.clearContext();
      role.disabled = true;
      filter.doFilter(request(token), new MockHttpServletResponse(), (request, response) ->
          assertTrue(SecurityContextHolder.getContext().getAuthentication().getAuthorities().isEmpty()));
      SecurityContextHolder.clearContext();

      role.disabled = false;
      filter.doFilter(request(token), new MockHttpServletResponse(), (request, response) ->
          assertEquals(1, SecurityContextHolder.getContext().getAuthentication().getAuthorities().size()));
      SecurityContextHolder.clearContext();

      when(roles.findByCode(role.code)).thenReturn(Optional.empty());
      filter.doFilter(request(token), new MockHttpServletResponse(), (request, response) ->
          assertTrue(SecurityContextHolder.getContext().getAuthentication().getAuthorities().isEmpty()));
      SecurityContextHolder.clearContext();
      user.active = false;
      filter.doFilter(request(token), new MockHttpServletResponse(), (request, response) ->
          assertNull(SecurityContextHolder.getContext().getAuthentication()));
    } finally {
      SecurityContextHolder.clearContext();
    }
  }

  private MockHttpServletRequest request(String token) {
    var request = new MockHttpServletRequest("GET", "/api/products");
    request.addHeader("Authorization", "Bearer " + token);
    return request;
  }
}
