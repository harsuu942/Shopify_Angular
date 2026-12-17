package com.hearth.commerce.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
class RateLimitFilter extends OncePerRequestFilter {
  private record Window(long startedAt,AtomicInteger count) {}
  private final ConcurrentHashMap<String,Window> windows=new ConcurrentHashMap<>();
  private final int apiLimit; private final int authLimit;
  private final int directLimit;
  private static volatile byte[] EDGE_SECRET_BYTES;

  /**
   * The visitor's IP for rate limiting and login lockout.
   * With EDGE_SECRET set (same value in the Cloudflare workers and on the server), only the
   * workers can say who the visitor is: they send X-Edge-Secret plus X-Client-IP. Anything that
   * reaches the server directly cannot pick its own IP any more and returns "direct", which shares
   * one bucket. Server-to-server sync calls carry X-Catalogue-Sync-Secret and are checked by their
   * own endpoints. Without EDGE_SECRET the old behaviour stays (first X-Forwarded-For address).
   */
  static String clientIp(HttpServletRequest req){
    byte[] expected=EDGE_SECRET_BYTES;
    if(expected==null)return req.getRemoteAddr();
    String given=req.getHeader("X-Edge-Secret");
    if(given!=null&&java.security.MessageDigest.isEqual(expected,given.getBytes(java.nio.charset.StandardCharsets.UTF_8))){
      String ip=req.getHeader("X-Client-IP");
      if(ip!=null&&ip.matches("[0-9A-Fa-f:.]{2,45}"))return ip;
    }
    return "direct";
  }

  RateLimitFilter(@Value("${app.rate-limit.requests-per-minute:300}") int apiLimit,@Value("${app.rate-limit.auth-per-minute:20}") int authLimit,
      @Value("${EDGE_SECRET:}") String edgeSecret,@Value("${app.rate-limit.direct-per-minute:600}") int directLimit){this.apiLimit=apiLimit;this.authLimit=authLimit;this.directLimit=directLimit;
    EDGE_SECRET_BYTES=edgeSecret==null||edgeSecret.isBlank()?null:edgeSecret.trim().getBytes(java.nio.charset.StandardCharsets.UTF_8);}

  @Override protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain) throws IOException,jakarta.servlet.ServletException {
    // Product and banner images are static files: a single category page asks for dozens of them,
    // so they must not use up the visitor's API allowance.
    if(!req.getRequestURI().startsWith("/api/")||(req.getMethod().equals("GET")&&req.getRequestURI().startsWith("/api/product-images/"))){chain.doFilter(req,res);return;}
    var now=Instant.now().getEpochSecond();var auth=req.getRequestURI().equals("/api/me")||req.getRequestURI().startsWith("/api/auth/");int limit=auth?authLimit:apiLimit;var ip=clientIp(req);var syncCall=req.getHeader("X-Catalogue-Sync-Secret")!=null;
    if("direct".equals(ip)&&!syncCall&&!auth)limit=directLimit;
    var key=(syncCall&&"direct".equals(ip)?"sync":ip)+":"+(auth?"auth":"api");
    var window=windows.compute(key,(k,current)->current==null||now-current.startedAt()>=60?new Window(now,new AtomicInteger(1)):(current.count().incrementAndGet()>0?current:null));
    if(windows.size()>10000)windows.entrySet().removeIf(e->now-e.getValue().startedAt()>=60);
    res.setHeader("X-RateLimit-Limit",String.valueOf(limit));res.setHeader("X-RateLimit-Remaining",String.valueOf(Math.max(0,limit-window.count().get())));
    if(window.count().get()>limit){res.setStatus(429);res.setHeader("Retry-After","60");res.setContentType("application/json");res.getWriter().write("{\"message\":\"Too many requests. Try again shortly.\"}");return;}
    chain.doFilter(req,res);
  }
}
