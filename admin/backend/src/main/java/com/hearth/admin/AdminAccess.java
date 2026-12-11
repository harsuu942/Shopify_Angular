package com.hearth.admin;

import jakarta.persistence.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Entity
@Table(name = "admin_roles")
class AdminRole extends BaseEntity {
  @Column(nullable = false, unique = true, length = 72)
  String code;
  @Column(nullable = false, length = 60)
  String name;
  @Column(nullable = false, length = 1000)
  String modules = "";

  // Rows created before status was introduced have a null value and remain active.
  Boolean disabled;

  boolean isActive() {
    return !Boolean.TRUE.equals(disabled);
  }
}

interface AdminRoleRepository extends JpaRepository<AdminRole, Long> {
  Optional<AdminRole> findByCode(String code);
}

@Service
class AdminAccess {
  static final List<String> MODULES = List.of("dashboard", "reports", "products", "customers", "quotes",
      "purchaseOrders", "orders", "promotions", "inventory", "inquiries", "reviews", "content",
      "blogs", "audit", "companies", "banners", "navigation", "companySettings", "shippingSettings");
  private static final List<String> LEGACY_CATALOGUE = List.of("products", "inventory", "inquiries",
      "reviews", "companies", "content", "banners", "navigation", "blogs");
  private final AdminRoleRepository roles;

  AdminAccess(AdminRoleRepository roles) {
    this.roles = roles;
  }

  boolean isSuperAdmin(AdminUser user) {
    return "ADMIN".equals(user.role) || "SUPER_ADMIN".equals(user.role);
  }

  List<String> modules(AdminUser user) {
    if (isSuperAdmin(user)) return MODULES;
    if ("CATALOGUE_MANAGER".equals(user.role)) return LEGACY_CATALOGUE;
    if (user.role == null) return List.of();
    return roles.findByCode(user.role).filter(AdminRole::isActive).map(this::modules).orElseGet(List::of);
  }

  List<String> modules(AdminRole role) {
    return Arrays.stream(role.modules.split(",")).filter(MODULES::contains).toList();
  }

  Profile profile(AdminUser user) {
    return new Profile(user.name, user.email, user.role, isSuperAdmin(user), modules(user));
  }

  record Profile(String name, String email, String role, boolean superAdmin, List<String> modules) {}
}

@RestController
@RequestMapping("/api/access")
@PreAuthorize("hasRole('SUPER_ADMIN')")
class AdminAccessController {
  private static final String REMOVED_STAFF = "REMOVED_STAFF";
  private final AdminRoleRepository roles;
  private final AdminUserRepository users;
  private final AdminAccess access;
  private final PasswordEncoder encoder;
  private final AuditService audit;

  AdminAccessController(AdminRoleRepository roles, AdminUserRepository users, AdminAccess access,
                        PasswordEncoder encoder, AuditService audit) {
    this.roles = roles;
    this.users = users;
    this.access = access;
    this.encoder = encoder;
    this.audit = audit;
  }

  record RoleInput(@NotBlank @Size(max = 60) String name, @NotNull @Size(max = 19) Set<@NotBlank String> modules) {}
  record RoleView(String code, String name, List<String> modules, boolean active) {}
  record RoleStatus(@NotNull Boolean active) {}
  record StaffView(Long id, String name, String email, String role, boolean active, boolean superAdmin) {}
  record StaffInput(@NotBlank @Size(max = 100) String name, @NotBlank @Email @Size(max = 254) String email,
                    @NotBlank @Size(min = 8, max = 72) String password, @NotBlank String role) {}
  record StaffUpdate(@NotBlank String role, @NotNull Boolean active) {}

  @GetMapping
  Map<String, Object> list() {
    return Map.of("modules", AdminAccess.MODULES,
        "roles", roles.findAll().stream().map(this::roleView).toList(),
        "users", users.findAll().stream().filter(user -> !REMOVED_STAFF.equals(user.role)).map(this::staffView).toList());
  }

  @PostMapping("/roles")
  RoleView createRole(@Valid @RequestBody RoleInput input, Authentication actor, HttpServletRequest request) {
    var role = new AdminRole();
    role.code = "CUSTOM_" + UUID.randomUUID();
    return saveRole(role, input, actor, request);
  }

  @PutMapping("/roles/{code}")
  RoleView updateRole(@PathVariable String code, @Valid @RequestBody RoleInput input,
                      Authentication actor, HttpServletRequest request) {
    return saveRole(findRole(code), input, actor, request);
  }

  @PutMapping("/roles/{code}/status")
  RoleView updateRoleStatus(@PathVariable("code") String code, @Valid @RequestBody RoleStatus input,
                            Authentication actor, HttpServletRequest request) {
    var role = findRole(code);
    role.disabled = !input.active();
    roles.save(role);
    audit.log(actor, "ACCESS_UPDATE", "ADMIN_ROLE", role.code,
        input.active() ? "Activated role" : "Deactivated role", request);
    return roleView(role);
  }

  @DeleteMapping("/roles/{code}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void deleteRole(@PathVariable("code") String code, Authentication actor, HttpServletRequest request) {
    var role = findRole(code);
    roles.delete(role);
    audit.log(actor, "DELETE", "ADMIN_ROLE", role.code, "Deleted role and revoked its permissions", request);
  }

  @PostMapping("/users")
  StaffView createUser(@Valid @RequestBody StaffInput input, Authentication actor, HttpServletRequest request) {
    var role = activeRole(input.role());
    var email = input.email().strip().toLowerCase(Locale.ROOT);
    if (users.findByEmailIgnoreCase(email).isPresent()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already in use");
    }
    if (input.password().codePointCount(0, input.password().length()) < 8
        || !input.password().matches("(?s).*\\p{Punct}.*")) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
          "Use at least 8 characters and include a symbol such as !, @, # or $");
    }
    if (input.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password exceeds 72 UTF-8 bytes");
    }
    var user = new AdminUser();
    user.name = input.name().strip();
    user.email = email;
    user.role = role.code;
    user.passwordHash = encoder.encode(input.password());
    users.save(user);
    audit.log(actor, "CREATE", "ADMIN_USER", user.id, "Created staff account", request);
    return staffView(user);
  }

  @PutMapping("/users/{id}")
  StaffView updateUser(@PathVariable Long id, @Valid @RequestBody StaffUpdate input,
                       Authentication actor, HttpServletRequest request) {
    var user = editableStaff(id);
    boolean roleChanged = !Objects.equals(user.role, input.role());
    if (roleChanged || (input.active() && !"CATALOGUE_MANAGER".equals(user.role))) {
      user.role = activeRole(input.role()).code;
    }
    user.active = input.active();
    users.save(user);
    audit.log(actor, "ACCESS_UPDATE", "ADMIN_USER", user.id, "Updated staff role or status", request);
    return staffView(user);
  }

  @DeleteMapping("/users/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void deleteUser(@PathVariable("id") Long id, Authentication actor, HttpServletRequest request) {
    var user = editableStaff(id);
    user.active = false;
    user.role = REMOVED_STAFF;
    users.save(user);
    audit.log(actor, "DELETE", "ADMIN_USER", user.id, "Removed staff account", request);
  }

  private AdminUser editableStaff(Long id) {
    var user = users.findById(id).filter(account -> !REMOVED_STAFF.equals(account.role))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (access.isSuperAdmin(user)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    return user;
  }

  private AdminRole activeRole(String code) {
    var role = findRole(code);
    if (!role.isActive()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select an active role");
    return role;
  }

  private AdminRole findRole(String code) {
    return roles.findByCode(code)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a custom role"));
  }

  private RoleView saveRole(AdminRole role, RoleInput input, Authentication actor, HttpServletRequest request) {
    if (!AdminAccess.MODULES.containsAll(input.modules())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown module");
    }
    role.name = input.name().strip();
    role.modules = String.join(",", AdminAccess.MODULES.stream().filter(input.modules()::contains).toList());
    roles.save(role);
    audit.log(actor, "ACCESS_UPDATE", "ADMIN_ROLE", role.code, "Saved module permissions", request);
    return roleView(role);
  }

  private RoleView roleView(AdminRole role) {
    return new RoleView(role.code, role.name, access.modules(role), role.isActive());
  }

  private StaffView staffView(AdminUser user) {
    return new StaffView(user.id, user.name, user.email, user.role, user.active, access.isSuperAdmin(user));
  }
}
