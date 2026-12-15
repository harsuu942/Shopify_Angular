package com.hearth.admin;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.*;

/*
 * Storefront theme colours (Admin > Settings > Theme & colours) and banner media uploads (video / GIF).
 * The theme is stored as CMS content "storefront-theme" (type SETTINGS); the storefront reads it from
 * /api/internal/theme and applies it as CSS variables (--thp-accent, --thp-primary, ...).
 */
final class StorefrontTheme {
  private StorefrontTheme() {}
  record Token(String key, String defaultValue, String group, String label, String where) {}
  /** Keep in step with the :root block at the top of shopify/frontend/src/styles.css. */
  static final List<Token> TOKENS = List.of(
    new Token("accent", "#e87722", "Brand", "Accent", "Buttons, prices, links, highlights, badges"),
    new Token("accentHover", "#c9651b", "Brand", "Accent hover", "Buttons and links when hovered"),
    new Token("accentSoft", "#fff8f0", "Brand", "Accent light background", "Light orange panels, offer boxes, selected options"),
    new Token("accentBorder", "#fed7aa", "Brand", "Accent light border", "Borders of light orange panels"),
    new Token("accentOnDark", "#ffaa6b", "Brand", "Accent on dark backgrounds", "Small headings on dark campaign cards"),
    new Token("primary", "#333f48", "Brand", "Primary dark", "Menu bar, footer, dark bands, dark buttons, outlines"),
    new Token("primaryDark", "#262f36", "Brand", "Primary darker", "Top bar, footer bottom strip, darker overlays"),
    new Token("primaryMid", "#45525c", "Brand", "Primary mid", "Secondary dark surfaces and hover states"),
    new Token("text", "#333f48", "Text", "Headings and body text", "Main text colour across the site"),
    new Token("textMuted", "#4c4c4c", "Text", "Secondary text", "Descriptions, labels, small print"),
    new Token("textSoft", "#6e6e6e", "Text", "Soft text", "Hints, meta information, placeholders"),
    new Token("textFaint", "#9a9894", "Text", "Faint text", "Disabled text, struck-through Was prices"),
    new Token("onDark", "#ffffff", "Text", "Text on dark backgrounds", "Text on the menu bar, footer, dark and orange buttons"),
    new Token("page", "#ffffff", "Surfaces", "Page and card background", "Page, product cards, panels, inputs"),
    new Token("surface", "#f5f4f2", "Surfaces", "Light panels", "Header area, light boxes, table stripes"),
    new Token("surfaceAlt", "#edebe7", "Surfaces", "Alternate sections", "Section backgrounds, chips, hover backgrounds"),
    new Token("border", "#e0ddd7", "Surfaces", "Borders and dividers", "Card outlines, dividers, table lines"),
    new Token("borderStrong", "#d7d2cb", "Surfaces", "Strong borders", "Inputs, buttons, emphasised outlines"),
    new Token("success", "#21734b", "Status", "In stock / success", "In-stock text, savings, confirmations"),
    new Token("successSoft", "#f0fdf4", "Status", "Success light background", "Saving badges, success messages"),
    new Token("successBorder", "#bbf7d0", "Status", "Success light border", "Borders of saving badges and success messages"),
    new Token("danger", "#dc2626", "Status", "Sale / error", "Sale badges, out of stock, errors"),
    new Token("dangerSoft", "#fef2f2", "Status", "Error light background", "Error and warning boxes"),
    new Token("dangerBorder", "#fecaca", "Status", "Error light border", "Borders of error boxes"),
    new Token("star", "#f59e0b", "Status", "Review stars", "Star ratings and review highlights"),
    new Token("info", "#0284c7", "Status", "Information", "Information notes and links")
  );
  static final String SLUG = "storefront-theme";
  static Map<String, String> defaults() { var m = new LinkedHashMap<String, String>(); TOKENS.forEach(t -> m.put(t.key(), t.defaultValue())); return m; }
}

@RestController @RequestMapping("/api/settings/theme")
@PreAuthorize("hasAuthority('MODULE_companySettings')")
class ThemeSettingsController {
  private final CmsContentRepository repo; private final AuditService audit;
  private final tools.jackson.databind.ObjectMapper mapper = new tools.jackson.databind.ObjectMapper();
  ThemeSettingsController(CmsContentRepository repo, AuditService audit) { this.repo = repo; this.audit = audit; }

  @GetMapping
  Map<String, Object> get() {
    var saved = load(repo, mapper);
    var m = new LinkedHashMap<String, Object>();
    m.put("colors", saved.colors());
    m.put("defaults", StorefrontTheme.defaults());
    m.put("tokens", StorefrontTheme.TOKENS);
    m.put("updatedAt", saved.updatedAt());
    return m;
  }

  @PutMapping
  Map<String, Object> save(@RequestBody Map<String, Object> input, Authentication a, HttpServletRequest req) {
    Object raw = input.get("colors");
    if (!(raw instanceof Map<?, ?> given)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Send the colours to save");
    var colors = StorefrontTheme.defaults();
    for (var e : given.entrySet()) {
      String key = String.valueOf(e.getKey()), value = String.valueOf(e.getValue()).trim();
      if (!colors.containsKey(key)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown colour setting: " + key);
      if (!value.matches("#[0-9a-fA-F]{6}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use a 6-digit hex colour such as #E87722 for " + key);
      colors.put(key, value.toLowerCase(Locale.ROOT));
    }
    var content = repo.findBySlugAndStatus(StorefrontTheme.SLUG, "PUBLISHED").orElseGet(CmsContent::new);
    content.slug = StorefrontTheme.SLUG; content.title = "Storefront theme colours"; content.type = "SETTINGS"; content.status = "PUBLISHED";
    content.publishedAt = Instant.now();
    content.body = mapper.writeValueAsString(colors);
    repo.save(content);
    var changed = new ArrayList<String>();
    StorefrontTheme.defaults().forEach((k, d) -> { if (!d.equals(colors.get(k))) changed.add(k + "=" + colors.get(k)); });
    audit.log(a, "UPDATE", "SETTINGS", StorefrontTheme.SLUG, changed.isEmpty() ? "Theme reset to default colours" : "Theme colours: " + String.join(", ", changed), req);
    return get();
  }

  record Saved(Map<String, String> colors, Instant updatedAt) {}
  static Saved load(CmsContentRepository repo, tools.jackson.databind.ObjectMapper mapper) {
    var colors = StorefrontTheme.defaults();
    var saved = repo.findBySlugAndStatus(StorefrontTheme.SLUG, "PUBLISHED");
    if (saved.isEmpty()) return new Saved(colors, null);
    try {
      Map<String, String> stored = mapper.readValue(saved.get().body, new tools.jackson.core.type.TypeReference<Map<String, String>>() {});
      stored.forEach((k, v) -> { if (colors.containsKey(k) && v != null && v.matches("#[0-9a-fA-F]{6}")) colors.put(k, v); });
    } catch (RuntimeException ignored) { /* fall back to defaults */ }
    return new Saved(colors, saved.get().updatedAt);
  }
}

/** Read by the storefront (and the Cloudflare worker) on every page load; no secrets, so public like /api/internal/banners. */
@RestController
class InternalThemeController {
  private final CmsContentRepository repo;
  private final tools.jackson.databind.ObjectMapper mapper = new tools.jackson.databind.ObjectMapper();
  InternalThemeController(CmsContentRepository repo) { this.repo = repo; }
  @GetMapping("/api/internal/theme")
  Map<String, Object> theme() {
    var saved = ThemeSettingsController.load(repo, mapper);
    return Map.of("colors", saved.colors(), "version", saved.updatedAt() == null ? 0 : saved.updatedAt().toEpochMilli());
  }
}

/** Banner media that must not be cropped: animated GIFs and MP4 / WebM videos (also accepts still images). */
@RestController
class BannerMediaController {
  static final long MAX_VIDEO = 30L * 1024 * 1024, MAX_IMAGE = 15L * 1024 * 1024;
  private final Path uploadDir; private final CatalogueSyncService sync; private final AuditService audit;
  BannerMediaController(@Value("${app.upload-dir}") String uploadDir, CatalogueSyncService sync, AuditService audit) throws IOException {
    this.uploadDir = Path.of(uploadDir).toAbsolutePath().normalize(); this.sync = sync; this.audit = audit; Files.createDirectories(this.uploadDir);
  }

  @PostMapping(value = "/api/banners/media", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @PreAuthorize("hasAuthority('MODULE_banners')")
  Map<String, Object> upload(@RequestPart("file") MultipartFile file, Authentication a, HttpServletRequest req) throws IOException {
    if (file.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a video or GIF to upload");
    byte[] head;
    try (var in = file.getInputStream()) { head = in.readNBytes(16); }
    String ext = detect(head);
    if (ext == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use an MP4 or WebM video, or a GIF, JPG, PNG or WebP image");
    boolean video = ext.equals(".mp4") || ext.equals(".webm");
    long max = video ? MAX_VIDEO : MAX_IMAGE;
    if (file.getSize() > max) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, (video ? "Videos" : "Images") + " can be up to " + (max / 1024 / 1024) + " MB. This file is " + (file.getSize() / 1024 / 1024) + " MB");
    String filename = UUID.randomUUID() + ext;
    Path target = uploadDir.resolve(filename);
    file.transferTo(target);
    try { sync.syncFile(filename, Files.readAllBytes(target)); } catch (Exception ignored) { /* storefront falls back to the admin copy */ }
    audit.log(a, "UPLOAD", "BANNER_MEDIA", filename, (video ? "Video " : "Image ") + Optional.ofNullable(file.getOriginalFilename()).orElse(filename) + " (" + file.getSize() / 1024 + " KB)", req);
    return Map.of("url", "/api/product-images/" + filename, "filename", filename, "mediaType", video ? "video" : "image", "size", file.getSize());
  }

  /** File type from the first bytes, not the name or the browser's content type. */
  static String detect(byte[] b) {
    if (b.length >= 12 && b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p') return ".mp4";
    if (b.length >= 4 && (b[0] & 255) == 0x1A && (b[1] & 255) == 0x45 && (b[2] & 255) == 0xDF && (b[3] & 255) == 0xA3) return ".webm";
    if (b.length >= 6 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8' && (b[4] == '7' || b[4] == '9') && b[5] == 'a') return ".gif";
    if (b.length >= 3 && (b[0] & 255) == 0xFF && (b[1] & 255) == 0xD8 && (b[2] & 255) == 0xFF) return ".jpg";
    if (b.length >= 8 && (b[0] & 255) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return ".png";
    if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return ".webp";
    return null;
  }
}
