package com.hearth.admin;

import java.util.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Spreadsheet columns that fill the storefront product page (technicalDataJson, version 2).
 *
 * The same column names and rules are used by the CSV import in the admin UI
 * (see importColumnsToTechnical in admin/frontend/src/main.ts). Only columns that have a
 * value in the row change the product; everything else already saved is kept.
 *
 * List cells use "|" between items:
 *   features      "Fast heat-up: High output fins|Quiet: No ticking"
 *   specs         "Material: Steel|Finish: Gloss white"
 *   badges        "shield: {warranty} year guarantee|truck: Free UK delivery"
 *   documents     "Installation guide=https://...|Spec sheet=https://..."
 *   template      radiator, towel, bathroom, valve, or none (no template rows or badges)
 *   pipecentres   "offset:90", "hidden", or fixed text such as "910 mm"
 *   hideonstorefront / showonstorefront  comma list of: ean, colour, availability, leadTime,
 *                 buyingGuide, badges, valveBundle, outputRows, installationRows, documents,
 *                 relatedTab, specs
 */
final class ProductContentColumns {
  private ProductContentColumns() {}

  static final List<String> COLUMNS = List.of("template", "overview", "includeditems", "features", "specs", "sectiontitle",
      "badges", "galleryimages", "documents", "relatedskus", "deliverydetails", "guaranteedetails", "pipecentres",
      "schematicurl", "hideonstorefront", "showonstorefront");

  static final Set<String> DISPLAY_KEYS = new LinkedHashSet<>(List.of("ean", "colour", "availability", "leadTime", "buyingGuide",
      "badges", "valveBundle", "outputRows", "installationRows", "documents", "relatedTab"));
  private static final Set<String> ICONS = Set.of("shield", "gear", "en442", "clock", "truck", "check", "leaf", "star");

  private static final String[][] LEGACY_SPECS = {
    {"Maximum working pressure", "10.0 Bar (145 psi)"}, {"Factory test pressure", "13.0 Bar (188 psi)"},
    {"Maximum operating water temp", "95°C"}, {"Material specification", "Premium Grade Cold-Rolled Carbon Steel (BS EN 10130)"},
    {"Surface finish", "RAL 9016 Traffic White Electrostatically Powder Coated"},
    {"Tapping connections", "4 × 1/2\" BSP Female Threaded Connections (Air Vent / Drain / Flow / Return)"},
    {"System compatibility", "Central heating systems: Combi, System Boilers, Heat Pumps, Open/Closed circuits"},
    {"Manufacturer guarantee", "10-Year Full Replacement Guarantee"}};
  private static final String[][] LEGACY_BADGES = {
    {"shield", "Industry-leading {warranty} year guarantee"}, {"gear", "Superior 1.5mm steel"},
    {"en442", "EN442 Certified for peace of mind"}, {"clock", "Quality assured - Tested to 10 bar"}};

  private static final ObjectMapper MAPPER = new ObjectMapper();

  /** True when the row has a value in at least one page-content column. */
  static boolean hasContent(Map<String, String> cells) {
    return COLUMNS.stream().anyMatch(c -> !cells.getOrDefault(c, "").isBlank());
  }

  /** Applies the row's page-content cells to the product's technicalDataJson. */
  static void apply(Product product, Map<String, String> cells) {
    if (!hasContent(cells)) return;
    String template = cells.getOrDefault("template", "").trim().toLowerCase(Locale.ROOT);
    ObjectNode td = load(product);
    // A new product starts from the Radiator template like the admin editor, unless the sheet names one,
    // or "none" (used by supplier imports so the page only shows facts from the sheet).
    if (product.id == null && template.isBlank()) template = "radiator";
    if (!template.isBlank() && !template.equals("none")) applyTemplate(td, template);

    text(td, "overview", cells.get("overview"));
    text(td, "sectionTitle", cells.get("sectiontitle"));
    text(td, "deliveryDetails", cells.get("deliverydetails"));
    text(td, "guaranteeDetails", cells.get("guaranteedetails"));
    if (has(cells, "includeditems")) { ArrayNode a = td.putArray("includedItems"); split(cells.get("includeditems")).forEach(a::add); }
    if (has(cells, "features")) {
      ArrayNode a = td.putArray("features");
      for (String item : split(cells.get("features"))) { String[] kv = pair(item, ':'); a.addObject().put("title", kv[0]).put("description", kv[1]); }
    }
    if (has(cells, "specs")) {
      ArrayNode a = td.putArray("specs");
      for (String item : split(cells.get("specs"))) { String[] kv = pair(item, ':'); a.addObject().put("label", kv[0]).put("value", kv[1]); }
      td.put("enabled", true);
    }
    if (has(cells, "badges")) {
      ArrayNode a = td.putArray("badges");
      for (String item : split(cells.get("badges"))) {
        String[] kv = pair(item, ':');
        String icon = kv[0].toLowerCase(Locale.ROOT).replace(" ", "");
        if (ICONS.contains(icon) && !kv[1].isBlank()) a.addObject().put("icon", icon).put("text", kv[1]);
        else a.addObject().put("icon", "check").put("text", item.trim());
        if (a.size() == 4) break;
      }
    }
    if (has(cells, "galleryimages")) { ArrayNode a = td.putArray("gallery"); split(cells.get("galleryimages")).forEach(a::add); td.put("autoGallery", false); }
    if (has(cells, "relatedskus")) td.put("relatedSkus", String.join(", ", split(cells.get("relatedskus").replace(',', '|'))));
    if (has(cells, "schematicurl")) ((ObjectNode) td.get("schematic")).put("imageUrl", cells.get("schematicurl").trim());
    if (has(cells, "pipecentres")) {
      String v = cells.get("pipecentres").trim(); ObjectNode pc = td.putObject("pipeCentres");
      String lower = v.toLowerCase(Locale.ROOT);
      if (lower.equals("hidden") || lower.equals("none") || lower.equals("no")) pc.put("mode", "hidden").put("offsetMm", 90).put("text", "");
      else if (lower.startsWith("offset") || lower.matches("\\d+")) pc.put("mode", "offset").put("offsetMm", parseInt(lower.replaceAll("[^0-9]", ""), 90)).put("text", "");
      else pc.put("mode", "fixed").put("offsetMm", 90).put("text", v);
    }
    ObjectNode display = (ObjectNode) td.get("display");
    for (String key : split(cells.getOrDefault("showonstorefront", "").replace(',', '|'))) setDisplay(td, display, key, true);
    for (String key : split(cells.getOrDefault("hideonstorefront", "").replace(',', '|'))) setDisplay(td, display, key, false);
    td.put("version", 2);
    product.technicalDataJson = MAPPER.writeValueAsString(td);
  }

  /** "Title=URL|Title=URL" into the documentsJson format used by the admin editor. */
  static String documentsJson(String cell) {
    ArrayNode a = MAPPER.createArrayNode();
    for (String item : split(cell)) { String[] kv = pair(item, '='); if (kv[1].isBlank()) { kv[1] = kv[0]; kv[0] = "Download"; } a.addObject().put("title", kv[0]).put("url", kv[1]); }
    return MAPPER.writeValueAsString(a);
  }

  private static void setDisplay(ObjectNode td, ObjectNode display, String rawKey, boolean value) {
    String key = rawKey.trim();
    if (key.equalsIgnoreCase("specs")) { td.put("enabled", value); return; }
    for (String k : DISPLAY_KEYS) if (k.equalsIgnoreCase(key)) display.put(k, value);
  }

  /** Existing content, converted from the older format the same way the admin editor does. */
  private static ObjectNode load(Product p) {
    JsonNode parsed = null;
    try { if (p.technicalDataJson != null && !p.technicalDataJson.isBlank()) parsed = MAPPER.readTree(p.technicalDataJson); } catch (RuntimeException ignored) { parsed = null; }
    ObjectNode td = base();
    if (parsed != null && parsed.isObject() && parsed.path("version").asInt(0) >= 2) {
      td.setAll((ObjectNode) parsed);
      ObjectNode display = base().withObject("display"); if (parsed.has("display") && parsed.get("display").isObject()) display.setAll((ObjectNode) parsed.get("display"));
      td.set("display", display);
      if (!td.path("schematic").isObject()) td.set("schematic", base().get("schematic"));
      return td;
    }
    if (p.id == null) return td;
    // Older product: keep everything the storefront currently shows for it.
    ObjectNode old = parsed != null && parsed.isObject() ? (ObjectNode) parsed : MAPPER.createObjectNode();
    for (String k : List.of("template", "sectionTitle", "overview", "deliveryDetails", "guaranteeDetails", "relatedSkus", "includedItems", "features", "schematic", "showGeneratedSchematic"))
      if (old.has(k) && !old.get(k).isNull()) td.set(k, old.get(k));
    boolean enabled = old.path("enabled").asBoolean(false);
    ArrayNode specs = td.putArray("specs");
    if (enabled && old.path("specs").isArray()) old.get("specs").forEach(s -> specs.addObject().put("label", s.path("label").asText("")).put("value", s.path("value").asText("")));
    else for (String[] r : LEGACY_SPECS) specs.addObject().put("label", r[0]).put("value", r[1]);
    String pipe = old.path("dimensions").path("pipeCentres").asText("");
    ObjectNode pc = td.putObject("pipeCentres");
    if (!pipe.isBlank()) pc.put("mode", "fixed").put("offsetMm", 90).put("text", pipe); else pc.put("mode", "offset").put("offsetMm", 90).put("text", "");
    ArrayNode badges = td.putArray("badges"); for (String[] b : LEGACY_BADGES) badges.addObject().put("icon", b[0]).put("text", b[1]);
    String cat = Optional.ofNullable(p.category).orElse("");
    ObjectNode display = (ObjectNode) td.get("display");
    display.put("valveBundle", cat.contains("Radiator") || cat.contains("Heating") || cat.contains("Towel"));
    display.put("installationRows", !enabled);
    td.put("enabled", true).put("autoGallery", true);
    return td;
  }

  private static ObjectNode base() {
    ObjectNode td = MAPPER.createObjectNode();
    td.put("version", 2);
    ObjectNode d = td.putObject("display");
    d.put("ean", true).put("colour", true).put("availability", true).put("leadTime", true).put("buyingGuide", true).put("badges", true)
        .put("valveBundle", false).put("outputRows", true).put("installationRows", false).put("documents", true).put("relatedTab", true);
    td.putArray("badges"); td.putArray("gallery");
    td.putObject("pipeCentres").put("mode", "hidden").put("offsetMm", 90).put("text", "");
    td.put("enabled", true).put("template", "custom").put("sectionTitle", "Technical specifications").put("overview", "")
        .put("deliveryDetails", "").put("guaranteeDetails", "").put("relatedSkus", "");
    td.putArray("includedItems"); td.putArray("features"); td.putArray("specs");
    td.putObject("dimensions").put("height", "").put("width", "").put("depth", "").put("pipeCentres", "");
    td.putObject("schematic").put("imageUrl", "").put("displayWidth", 900).put("displayHeight", 600).put("alt", "Product dimensional drawing").put("caption", "");
    return td;
  }

  /** Same defaults as the templates in the admin product editor. */
  private static void applyTemplate(ObjectNode td, String id) {
    String[][] specs; String[][] badges; String pipeMode; int offset; boolean valve, outputs, install, related;
    switch (id) {
      case "radiator" -> { specs = LEGACY_SPECS; badges = LEGACY_BADGES; pipeMode = "offset"; offset = 90; valve = true; outputs = true; install = true; related = true; }
      case "towel" -> { specs = new String[][]{{"Material", "Steel"}, {"Finish", "Powder coated"}, {"Connections", "½″ BSP"}, {"Fuel type", "Central heating"}, {"Maximum working pressure", "10 bar"}, {"Guarantee", "5 years"}};
        badges = new String[][]{{"shield", "{warranty} year guarantee"}, {"check", "Fast, even towel drying"}, {"clock", "Pressure tested before dispatch"}}; pipeMode = "offset"; offset = 50; valve = true; outputs = true; install = false; related = true; }
      case "bathroom" -> { specs = new String[][]{{"Material", ""}, {"Finish", ""}, {"Installation type", ""}, {"Waste included", ""}, {"Guarantee", ""}};
        badges = new String[][]{{"shield", "{warranty} year guarantee"}, {"truck", "Tracked UK delivery"}}; pipeMode = "hidden"; offset = 90; valve = false; outputs = false; install = false; related = false; }
      case "valve" -> { specs = new String[][]{{"Material", "Brass"}, {"Finish", ""}, {"Connection size", "½″ BSP"}, {"Valve type", ""}, {"Guarantee", ""}};
        badges = new String[][]{{"shield", "{warranty} year guarantee"}, {"check", "Fits standard 15mm pipework"}}; pipeMode = "hidden"; offset = 90; valve = false; outputs = false; install = false; related = false; }
      default -> { return; }
    }
    td.put("template", id);
    ArrayNode s = td.putArray("specs"); for (String[] r : specs) s.addObject().put("label", r[0]).put("value", r[1]);
    ArrayNode b = td.putArray("badges"); for (String[] r : badges) b.addObject().put("icon", r[0]).put("text", r[1]);
    td.putObject("pipeCentres").put("mode", pipeMode).put("offsetMm", offset).put("text", "");
    ObjectNode d = td.withObject("display");
    d.put("valveBundle", valve).put("outputRows", outputs).put("installationRows", install).put("relatedTab", related);
  }

  private static boolean has(Map<String, String> cells, String key) { return !cells.getOrDefault(key, "").isBlank(); }
  private static void text(ObjectNode td, String field, String value) { if (value != null && !value.isBlank()) td.put(field, value.trim()); }
  static List<String> split(String cell) {
    if (cell == null) return List.of();
    return Arrays.stream(cell.split("\\|")).map(String::trim).filter(x -> !x.isEmpty()).toList();
  }
  private static String[] pair(String item, char sep) {
    int i = item.indexOf(sep);
    return i < 0 ? new String[]{item.trim(), ""} : new String[]{item.substring(0, i).trim(), item.substring(i + 1).trim()};
  }
  private static int parseInt(String s, int fallback) { try { return Integer.parseInt(s); } catch (Exception e) { return fallback; } }
}
