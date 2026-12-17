package com.hearth.admin;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration @Profile("prod | render")
class ProductionBootstrap {
  @Bean CommandLineRunner bootstrapAdmin(AdminUserRepository users,PasswordEncoder encoder,
      @Value("${ADMIN_BOOTSTRAP_NAME:Production Admin}") String name,
      @Value("${ADMIN_BOOTSTRAP_EMAIL:}") String email,
      @Value("${ADMIN_BOOTSTRAP_PASSWORD:}") String password) {
    return args -> {
      // The demo account admin@example.com / Admin123! must never work on a live site.
      // With ADMIN_BOOTSTRAP_* set it is migrated below; without them it is switched off.
      boolean bootstrapGiven=email!=null && !email.isBlank() && password!=null && !password.isBlank();
      if(!bootstrapGiven && users.findAll().stream().noneMatch(u->u.active)){
        throw new IllegalStateException("No administrator exists yet. Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD (12+ characters) to create the first one.");
      }
      if(!bootstrapGiven){
        users.findAll().stream().filter(u->u.active && encoder.matches("Admin123!",u.passwordHash)).forEach(u->{
          if(users.findAll().stream().anyMatch(o->o.active && !java.util.Objects.equals(o.id,u.id) && !encoder.matches("Admin123!",o.passwordHash))){
            u.active=false;users.save(u);
            org.slf4j.LoggerFactory.getLogger(ProductionBootstrap.class).warn("Disabled admin {} because it still used the demo password",u.email);
          } else {
            throw new IllegalStateException("The only active admin still uses the demo password Admin123!. Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD (12+ characters) so it can be replaced.");
          }
        });
        return;
      }
      // Existing installations already have an administrator in their
      // persistent database. Bootstrap credentials are only required when an
      // operator explicitly wants to create or migrate that first account.
      if(email==null || email.isBlank() || password==null || password.isBlank())return;
      if(password.length()<12)throw new IllegalStateException("ADMIN_BOOTSTRAP_PASSWORD must contain at least 12 characters");
      var configured=users.findByEmailIgnoreCase(email);
      if(configured.isPresent()){
        users.findAll().stream().filter(u->u.active && !u.email.equalsIgnoreCase(email) && encoder.matches("Admin123!",u.passwordHash))
            .forEach(u->{u.active=false;users.save(u);});
        return;
      }
      var insecureDefault=users.findByEmailIgnoreCase("admin@example.com")
          .filter(user -> encoder.matches("Admin123!", user.passwordHash));
      if(insecureDefault.isPresent()){
        var user=insecureDefault.get();user.name=name;user.email=email;user.passwordHash=encoder.encode(password);user.role="ADMIN";user.active=true;users.save(user);return;
      }
      if(users.count()!=0)return;
      var user=new AdminUser();user.name=name;user.email=email;user.passwordHash=encoder.encode(password);user.role="ADMIN";users.save(user);
    };
  }
}
