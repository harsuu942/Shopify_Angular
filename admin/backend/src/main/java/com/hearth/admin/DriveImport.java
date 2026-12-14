package com.hearth.admin;

import jakarta.persistence.*;
import org.apache.poi.ss.usermodel.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.EventListener;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

/*
 * Daily Google Drive import.
 *
 * Every day at app.drive-import.daily-time (default 10:00, Europe/London) the admin backend looks in one
 * Google Drive folder for spreadsheets it has not imported yet (.xlsx, .xls or Google Sheets), creates the
 * products they contain and syncs them to the storefront. Products whose SKU already exists are skipped.
 * A product with a missing or badly formatted required value is still created, but as DRAFT, and the
 * reasons are kept in the import report shown in Admin > Products > Google Drive import.
 *
 * Configuration (environment variables):
 *   DRIVE_IMPORT_FOLDER_ID            Drive folder to watch (the id at the end of the folder's URL)
 *   GOOGLE_SERVICE_ACCOUNT_JSON       the service account key JSON (raw or base64), or
 *   GOOGLE_SERVICE_ACCOUNT_FILE       path to that JSON file
 *   DRIVE_IMPORT_TIME / _ZONE         default 10:00 / Europe/London
 *   DRIVE_IMPORT_ENABLED              default true (needs the folder and key to do anything)
 *   DRIVE_IMPORT_UNLIMITED_STOCK_WHEN_MISSING  default true: sheets without a stock column are sold as
 *                                     available to order instead of out of stock
 * See docs/google-drive-import.md.
 */

@Configuration
@EnableScheduling
class DriveImportSchedulingConfig {}

// ---------------------------------------------------------------------------------------------- storage

@Entity @jakarta.persistence.Table(name = "drive_import_runs")
class DriveImportRun extends BaseEntity {
  public String triggerType;            // SCHEDULED, MANUAL
  public String status = "RUNNING";     // RUNNING, DONE, FAILED, NOT_CONFIGURED
  public Instant finishedAt;
  public int filesFound;
  public int filesImported;
  public int productsCreated;
  public int productsDraft;
  public int productsSkipped;
  @Column(length = 2000) public String message;
}

@Entity @jakarta.persistence.Table(name = "drive_import_files", indexes = @Index(name = "idx_drive_file_id", columnList = "fileId"))
class DriveImportFile extends BaseEntity {
  public String fileId;
  @Column(length = 500) public String fileName;
  public String mimeType;
  public String modifiedTime;
  public Long runId;
  public String status;                 // IMPORTED, NO_PRODUCTS, FAILED
  public int productsCreated;
  public int productsDraft;
  public int productsSkipped;
  public int rowsSkipped;
  @Column(length = 2000) public String message;
  @Lob public String reportJson;
}

interface DriveImportRunRepository extends JpaRepository<DriveImportRun, Long> {
  List<DriveImportRun> findTop15ByOrderByIdDesc();
  Optional<DriveImportRun> findTopByTriggerTypeOrderByIdDesc(String triggerType);
}

interface DriveImportFileRepository extends JpaRepository<DriveImportFile, Long> {
  List<DriveImportFile> findTop30ByOrderByIdDesc();
  boolean existsByFileIdAndStatusIn(String fileId, Collection<String> statuses);
}

// ---------------------------------------------------------------------------------------------- Google Drive

/** Minimal Google Drive v3 client using a service account (JDK only, read-only scope). */
class GoogleDriveClient {
  record DriveFile(String id, String name, String mimeType, String modifiedTime) {}
  static final String SHEET = "application/vnd.google-apps.spreadsheet";
  static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  static final String XLS = "application/vnd.ms-excel";

  private final ObjectMapper mapper = new ObjectMapper();
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).followRedirects(HttpClient.Redirect.NORMAL).build();
  private final String apiBase;
  private final String clientEmail;
  private final String tokenUri;
  private final PrivateKey key;
  private String token;
  private Instant tokenExpiry = Instant.EPOCH;

  GoogleDriveClient(String serviceAccountJson, String apiBase) {
    JsonNode sa = mapper.readTree(serviceAccountJson);
    this.clientEmail = sa.path("client_email").asText("");
    this.tokenUri = sa.path("token_uri").asText("https://oauth2.googleapis.com/token");
    String pem = sa.path("private_key").asText("");
    if (clientEmail.isBlank() || pem.isBlank()) throw new IllegalArgumentException("The service account JSON has no client_email or private_key");
    try {
      byte[] der = Base64.getMimeDecoder().decode(pem.replaceAll("-----[A-Z ]+-----", "").replaceAll("\\s", ""));
      this.key = KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(der));
    } catch (Exception e) { throw new IllegalArgumentException("The service account private_key could not be read", e); }
    this.apiBase = apiBase.replaceAll("/+$", "");
  }

  String clientEmail() { return clientEmail; }

  private synchronized String accessToken() throws Exception {
    if (token != null && Instant.now().isBefore(tokenExpiry)) return token;
    long now = Instant.now().getEpochSecond();
    var enc = Base64.getUrlEncoder().withoutPadding();
    String header = enc.encodeToString("{\"alg\":\"RS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
    String claims = enc.encodeToString(mapper.writeValueAsBytes(Map.of("iss", clientEmail,
        "scope", "https://www.googleapis.com/auth/drive.readonly", "aud", tokenUri, "iat", now, "exp", now + 3600)));
    Signature sig = Signature.getInstance("SHA256withRSA");
    sig.initSign(key);
    sig.update((header + "." + claims).getBytes(StandardCharsets.UTF_8));
    String jwt = header + "." + claims + "." + enc.encodeToString(sig.sign());
    String form = "grant_type=" + URLEncoder.encode("urn:ietf:params:oauth:grant-type:jwt-bearer", StandardCharsets.UTF_8) + "&assertion=" + jwt;
    var res = http.send(HttpRequest.newBuilder(URI.create(tokenUri)).timeout(Duration.ofSeconds(30))
        .header("Content-Type", "application/x-www-form-urlencoded").POST(HttpRequest.BodyPublishers.ofString(form)).build(), HttpResponse.BodyHandlers.ofString());
    if (res.statusCode() != 200) throw new IllegalStateException("Google sign-in for the service account failed (" + res.statusCode() + "): " + abbreviate(res.body()));
    JsonNode body = mapper.readTree(res.body());
    token = body.path("access_token").asText();
    tokenExpiry = Instant.now().plusSeconds(Math.max(60, body.path("expires_in").asLong(3600) - 120));
    return token;
  }

  /** Spreadsheets directly inside the folder, oldest first. */
  List<DriveFile> listSpreadsheets(String folderId) throws Exception {
    String q = "'" + folderId.replace("'", "\\'") + "' in parents and trashed = false and (mimeType = '" + SHEET + "' or mimeType = '" + XLSX + "' or mimeType = '" + XLS + "')";
    var files = new ArrayList<DriveFile>();
    String page = null;
    do {
      String url = apiBase + "/drive/v3/files?q=" + URLEncoder.encode(q, StandardCharsets.UTF_8)
          + "&fields=" + URLEncoder.encode("nextPageToken,files(id,name,mimeType,modifiedTime)", StandardCharsets.UTF_8)
          + "&orderBy=createdTime&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true"
          + (page == null ? "" : "&pageToken=" + URLEncoder.encode(page, StandardCharsets.UTF_8));
      JsonNode body = mapper.readTree(get(url, HttpResponse.BodyHandlers.ofString()));
      for (JsonNode f : body.path("files"))
        files.add(new DriveFile(f.path("id").asText(), f.path("name").asText(), f.path("mimeType").asText(), f.path("modifiedTime").asText("")));
      page = body.path("nextPageToken").asText(null);
      if (page != null && page.isBlank()) page = null;
    } while (page != null);
    return files;
  }

  /** The file's bytes as an Excel workbook (Google Sheets are exported as .xlsx). */
  byte[] download(DriveFile f) throws Exception {
    String id = URLEncoder.encode(f.id(), StandardCharsets.UTF_8);
    String url = SHEET.equals(f.mimeType())
        ? apiBase + "/drive/v3/files/" + id + "/export?mimeType=" + URLEncoder.encode(XLSX, StandardCharsets.UTF_8)
        : apiBase + "/drive/v3/files/" + id + "?alt=media&supportsAllDrives=true";
    return get(url, HttpResponse.BodyHandlers.ofByteArray());
  }

  private <T> T get(String url, HttpResponse.BodyHandler<T> handler) throws Exception {
    var res = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMinutes(3))
        .header("Authorization", "Bearer " + accessToken()).GET().build(), handler);
    if (res.statusCode() == 404) throw new IllegalStateException("Google Drive returned 404. Check DRIVE_IMPORT_FOLDER_ID and that the folder is shared with " + clientEmail);
    if (res.statusCode() / 100 != 2) {
      Object b = res.body();
      String text = b instanceof byte[] bytes ? new String(bytes, StandardCharsets.UTF_8) : String.valueOf(b);
      throw new IllegalStateException("Google Drive request failed (" + res.statusCode() + "): " + abbreviate(text));
    }
    return res.body();
  }

  static String abbreviate(String s) { return s == null ? "" : s.length() > 300 ? s.substring(0, 300) + "…" : s; }
}

// ---------------------------------------------------------------------------------------------- sheet importer

/**
 * Reads one workbook and creates its products. Two layouts are recognised on every sheet:
 *  - THP import template: one row per variant, rows grouped by SKU (same column names as Admin's Excel import)
 *  - Supplier price list (e.g. Ultraheat): "Product Type" column with Master / Variant rows, section heading
 *    rows, supplier column names. Rows marked Removed are skipped.
 */
@Service
class SheetProductImporter {
  static final List<String> REQUIRED = List.of("SKU", "product name", "category", "price above £0", "variant SKU", "variant price");
  private static final Pattern EAN = Pattern.compile("\\d{8}|\\d{12,14}");

  record Item(String sku, String name, String status, int variants, List<String> reasons) {}
  record Report(int created, int drafts, int skippedExisting, int skippedRows, List<Item> items, List<String> notes) {}

  private final ProductRepository products;
  private final ProductVariantRepository variants;
  private final CatalogueSyncService sync;
  private final boolean unlimitedWhenNoStock;

  SheetProductImporter(ProductRepository products, ProductVariantRepository variants, CatalogueSyncService sync,
                       @Value("${app.drive-import.unlimited-stock-when-missing:true}") boolean unlimitedWhenNoStock) {
    this.products = products; this.variants = variants; this.sync = sync; this.unlimitedWhenNoStock = unlimitedWhenNoStock;
  }

  /** A product being built from sheet rows, with the reasons it has to be saved as a draft. */
  static final class Candidate {
    final Product product = new Product();
    final List<ProductVariant> vars = new ArrayList<>();
    final List<String> reasons = new ArrayList<>();
    final Map<String, String> content = new HashMap<>();
    String documents = "";
    String sheet; int row;
    void reason(String r) { if (!reasons.contains(r)) reasons.add(r); }
  }

  Report importWorkbook(InputStream input, String fileName) throws Exception {
    var notes = new ArrayList<String>();
    var candidates = new ArrayList<Candidate>();
    int[] skippedRows = {0};
    List<String> categories = products.findDistinctCategories();
    List<String> brands = products.findDistinctBrands();
    try (Workbook wb = WorkbookFactory.create(input)) {
      var fmt = new DataFormatter(Locale.UK);
      var eval = wb.getCreationHelper().createFormulaEvaluator();
      for (Sheet sheet : wb) {
        var reader = new Rows(sheet, fmt, eval);
        int header = reader.findHeader();
        if (header < 0) { notes.add("Sheet \"" + sheet.getSheetName() + "\": no product header row found, skipped"); continue; }
        var cols = reader.columns(header);
        if (cols.containsKey("producttype") && (has(cols, "variantcode") || has(cols, "primaryid")) && reader.hasMasterVariantRows(header, cols.get("producttype")))
          readSupplier(reader, header, cols, fileName, categories, brands, candidates, skippedRows);
        else if (find(cols, TermaWorkbookImporter.ALIASES.get("sku")) >= 0 && find(cols, TermaWorkbookImporter.ALIASES.get("name")) >= 0)
          readTemplate(reader, header, cols, candidates, skippedRows);
        else notes.add("Sheet \"" + sheet.getSheetName() + "\": columns not recognised, skipped");
      }
    }
    return save(candidates, skippedRows[0], notes);
  }

  // ---- THP import template -------------------------------------------------------------------------
  private void readTemplate(Rows r, int header, Map<String, Integer> cols, List<Candidate> out, int[] skippedRows) {
    Map<String, Integer> c = new HashMap<>();
    TermaWorkbookImporter.ALIASES.forEach((k, aliases) -> { int i = find(cols, aliases); if (i >= 0) c.put(k, i); });
    for (String k : ProductContentColumns.COLUMNS) { Integer i = cols.get(k); if (i != null) c.putIfAbsent(k, i); }
    for (String k : List.of("documents", "relatedskus", "galleryimages")) { Integer i = cols.get(k); if (i != null) c.putIfAbsent(k, i); }
    var groups = new LinkedHashMap<String, List<Integer>>();
    for (int i = header + 1; i <= r.last(); i++) {
      if (r.blank(i)) continue;
      String sku = r.text(i, c.get("sku"));
      if (sku.isBlank()) { skippedRows[0]++; continue; }
      groups.computeIfAbsent(sku.trim(), x -> new ArrayList<>()).add(i);
    }
    for (var g : groups.entrySet()) {
      var cand = new Candidate(); cand.sheet = r.sheet.getSheetName(); cand.row = g.getValue().get(0) + 1;
      int first = g.getValue().get(0);
      Product p = cand.product;
      p.sku = g.getKey();
      p.name = r.text(first, c.get("name"));
      p.brand = r.text(first, c.get("brand"));
      p.category = r.text(first, c.get("category"));
      p.description = firstNonBlank(r.text(first, c.get("description")), r.text(first, c.get("shortdescription")));
      p.imageUrl = blankToNull(r.text(first, c.get("imageurl")));
      p.priceMinor = money(null, r.text(first, c.get("price")), "Price");   // reported per variant, or below for products without variants
      p.costMinor = Math.max(0, money(null, r.text(first, c.get("cost")), "Cost"));
      Integer disc = integer(cand, r.text(first, c.get("discount")), "Discount", null);
      if (disc != null) { if (disc >= 0 && disc <= 90) p.discountPercent = disc; else cand.reason("Discount " + disc + "% is outside 0–90"); }
      p.leadTime = blankToNull(r.text(first, c.get("leadtime")));
      cand.documents = r.text(first, c.get("documents"));
      for (String k : ProductContentColumns.COLUMNS) cand.content.put(k, r.text(first, c.get(k)));
      boolean hasStockCol = c.containsKey("stock");
      boolean onlyProductRow = g.getValue().size() == 1 && r.text(first, c.get("variantsku")).isBlank() && r.text(first, c.get("height")).isBlank() && r.text(first, c.get("width")).isBlank();
      if (onlyProductRow) {
        // a product without variants
        money(cand, r.text(first, c.get("price")), "Price");
        Integer stock = integer(cand, r.text(first, c.get("stock")), "Stock", null);
        if (stock != null) p.stock = Math.max(0, stock); else if (!hasStockCol && unlimitedWhenNoStock) p.unlimitedStock = true;
        String ean = r.text(first, c.get("ean"));
        if (!ean.isBlank()) cand.reason("EAN on a product without variants is ignored (add a Variant SKU to keep it)");
      } else {
        int n = 0;
        for (int row : g.getValue()) {
          n++;
          var v = new ProductVariant();
          v.variantSku = r.text(row, c.get("variantsku"));
          if (v.variantSku.isBlank()) v.variantSku = g.getValue().size() == 1 ? p.sku : "";
          v.ean = r.text(row, c.get("ean"));
          v.configCode = blankToNull(r.text(row, c.get("configcode")));
          v.colour = r.text(row, c.get("colour"));
          v.baseColour = r.text(row, c.get("basecolour"));
          v.colourCode = r.text(row, c.get("colourcode"));
          v.paintType = r.text(row, c.get("painttype"));
          v.panel = r.text(row, c.get("panel"));
          String where = " (row " + (row + 1) + ")";
          v.heightMm = integer(cand, r.text(row, c.get("height")), "Height", where);
          v.widthMm = integer(cand, r.text(row, c.get("width")), "Width", where);
          v.depthMm = integer(cand, r.text(row, c.get("depth")), "Depth", where);
          v.watts = integer(cand, r.text(row, c.get("watts")), "Watts", where);
          v.btu = integer(cand, r.text(row, c.get("btu")), "BTU", where);
          String warranty = r.text(row, c.get("warranty"));
          if (!warranty.isBlank()) { String d = warranty.replaceAll("[^0-9]", ""); if (d.isBlank()) cand.reason("Warranty \"" + warranty + "\" has no number of years" + where); else v.warrantyYears = Integer.parseInt(d.length() > 3 ? d.substring(0, 3) : d); }
          String priceText = r.text(row, c.get("price"));
          v.priceMinor = priceText.isBlank() ? p.priceMinor : money(cand, priceText, "Price" + where);
          long cost = money(null, r.text(row, c.get("cost")), "Cost");
          v.costMinor = cost > 0 ? cost : p.costMinor;
          Integer rowDisc = integer(cand, r.text(row, c.get("discount")), "Discount", where);
          if (rowDisc != null && rowDisc >= 0 && rowDisc <= 90) v.discountPercent = rowDisc;
          String stockText = r.text(row, c.get("stock"));
          Integer stock = integer(null, stockText, "Stock", where);
          if (stock != null) v.stock = Math.max(0, stock);
          else if (!stockText.isBlank()) { v.stock = 0; v.availability = stockText; }
          else { v.stock = 0; v.unlimitedStock = !hasStockCol && unlimitedWhenNoStock; }
          if (v.availability == null) v.availability = "IN_STOCK";
          v.leadTime = r.text(row, c.get("leadtime"));
          v.productionTime = r.text(row, c.get("productiontime"));
          String img = r.text(row, c.get("imageurl"));
          v.imageUrl = img.isBlank() ? p.imageUrl : img;
          String extra = r.text(row, c.get("variantimages"));
          if (!extra.isBlank()) v.imageUrlsJson = String.join(", ", ProductContentColumns.split(extra.replace(',', '|')));
          cand.vars.add(v);
        }
      }
      out.add(cand);
    }
  }

  // ---- supplier price list (Master / Variant rows) -------------------------------------------------
  private static final class Group { Integer master; final List<Integer> rows = new ArrayList<>(); String section = ""; }

  private void readSupplier(Rows r, int header, Map<String, Integer> cols, String fileName, List<String> categories, List<String> brands,
                            List<Candidate> out, int[] skippedRows) {
    int type = cols.get("producttype");
    int primary = col(cols, "primaryid"), code = col(cols, "variantcode"), name = col(cols, "productname", "name"),
        price = col(cols, "retailprice", "rrp", "price", "sellingprice"), mto = col(cols, "madetoorder"),
        removed = col(cols, "removed"), stockCol = col(cols, "stock", "qty", "quantity", "freestock"),
        ean = col(cols, "ean", "barcode", "gtin"), image = col(cols, "imageurl", "image"), brandCol = col(cols, "brand", "manufacturer"),
        lead = col(cols, "leadtime"), colour = col(cols, "colour", "color"), panel = col(cols, "type"),
        paint = col(cols, "paintfinish"), height = col(cols, "heatingheightmm", "heightmm", "height"),
        width = col(cols, "heatinglengthmm", "lengthmm", "widthmm", "width", "length"), depth = col(cols, "heatingdepthmm", "depthmm", "depth"),
        watts = col(cols, "heatoutputwdt50", "heatoutputwt50", "heatoutputw", "outputwatts", "watts"),
        btu = col(cols, "heatoutputbtudt50", "heatoutputbtut50", "heatoutputbtu", "outputbtu", "btu"),
        weight = col(cols, "heatingnetproductweightkg", "netproductweightkg", "weightkg", "weight"),
        warranty = col(cols, "warranty", "guarantee", "warrantyyears"), desc = col(cols, "description", "longdescription");
    // constant per-product specification rows, kept only when every variant has the same value
    // (Type is shown as the panel type from each variant, so it is not repeated here)
    String[][] specCols = {{"heatingmaterial", "Material"}, {"productfinish", "Finish"}, {"paintfinish", "Paint finish"},
        {"fueltypeavailable", "Fuel type"}, {"maximumworkingpressurebar", "Maximum working pressure"}, {"maximumworkingtemperature", "Maximum working temperature"},
        {"system", "System"}, {"inletoutlet", "Connections"}, {"pipessections", "Pipes / sections"}, {"towelgaps", "Towel gaps"}};

    var groups = new LinkedHashMap<String, Group>();
    String section = "";
    for (int i = header + 1; i <= r.last(); i++) {
      if (r.blank(i)) continue;
      String t = r.text(i, type);
      if (!t.equalsIgnoreCase("Master") && !t.equalsIgnoreCase("Variant")) {
        if (!t.isBlank() && r.text(i, code).isBlank() && r.text(i, primary).isBlank()) section = t;   // section heading row
        continue;
      }
      String id = firstNonBlank(r.text(i, primary), r.text(i, code));
      if (id.isBlank()) { skippedRows[0]++; continue; }
      String key = t.equalsIgnoreCase("Master") ? id : id.replaceFirst("-\\d+$", "");
      Group g = groups.computeIfAbsent(key, k -> new Group());
      if (g.section.isBlank()) g.section = section;
      if (t.equalsIgnoreCase("Master")) g.master = i;
      else if (yes(r.text(i, removed))) skippedRows[0]++;            // permanently unavailable
      else g.rows.add(i);
    }
    String fileBrand = brandFromFileName(fileName, brands);
    for (var e : groups.entrySet()) {
      Group g = e.getValue();
      if (g.rows.isEmpty()) { if (g.master != null) skippedRows[0]++; continue; }   // nothing sellable left
      var cand = new Candidate(); cand.sheet = r.sheet.getSheetName();
      int first = g.rows.get(0);
      cand.row = (g.master != null ? g.master : first) + 1;
      Product p = cand.product;
      p.sku = g.master != null ? firstNonBlank(r.text(g.master, code), e.getKey()) : e.getKey();
      p.name = g.master != null ? r.text(g.master, name) : r.text(first, name).replaceFirst(":.*$", "").trim();
      if (g.master == null) cand.reason("No Master row for " + e.getKey() + "; the product name was taken from its first variant");
      p.brand = firstNonBlank(r.text(g.master != null ? g.master : first, brandCol), fileBrand);
      p.category = matchCategory(g.section + " " + p.name, categories);
      p.description = r.text(g.master != null ? g.master : first, desc);
      p.imageUrl = blankToNull(r.text(g.master != null ? g.master : first, image));
      int n = 0;
      for (int row : g.rows) {
        n++;
        String where = " (" + firstNonBlank(r.text(row, code), "row " + (row + 1)) + ")";
        var v = new ProductVariant();
        v.variantSku = firstNonBlank(r.text(row, code), r.text(row, primary));
        v.configCode = blankToNull(r.text(row, primary));
        v.ean = r.text(row, ean);
        v.colour = r.text(row, colour);
        v.panel = r.text(row, panel);
        v.paintType = r.text(row, paint);
        v.heightMm = integer(cand, r.text(row, height), "Height", where);
        v.widthMm = integer(cand, r.text(row, width), "Width", where);
        v.depthMm = integer(cand, r.text(row, depth), "Depth", where);
        v.watts = integer(cand, r.text(row, watts), "Watts", where);
        v.btu = integer(cand, r.text(row, btu), "BTU", where);
        String w = r.text(row, weight);
        if (!w.isBlank()) { try { v.shippingWeightKg = new BigDecimal(w.replace(",", "")).setScale(3, RoundingMode.HALF_UP); } catch (NumberFormatException x) { cand.reason("Weight \"" + w + "\" is not a number" + where); } }
        String wy = r.text(row, warranty);
        if (!wy.isBlank() && !wy.replaceAll("[^0-9]", "").isBlank()) v.warrantyYears = Integer.parseInt(wy.replaceAll("[^0-9]", "").substring(0, Math.min(3, wy.replaceAll("[^0-9]", "").length())));
        v.priceMinor = money(cand, r.text(row, price), "Price" + where);
        v.costMinor = 0L;
        boolean madeToOrder = yes(r.text(row, mto));
        v.availability = madeToOrder ? "MADE_TO_ORDER" : "IN_STOCK";
        v.leadTime = r.text(row, lead);
        Integer stock = integer(cand, r.text(row, stockCol), "Stock", where);
        if (stock != null) v.stock = Math.max(0, stock);
        else { v.stock = 0; v.unlimitedStock = stockCol < 0 && unlimitedWhenNoStock; }
        v.imageUrl = blankToNull(firstNonBlank(r.text(row, image), p.imageUrl == null ? "" : p.imageUrl));
        cand.vars.add(v);
      }
      long min = cand.vars.stream().mapToLong(v -> v.priceMinor == null ? 0 : v.priceMinor).filter(x -> x > 0).min().orElse(0);
      p.priceMinor = min;
      // product page content: only facts from the sheet (no template claims, no calculated pipe centres)
      var specs = new ArrayList<String>();
      for (String[] s : specCols) {
        int ci = col(cols, s[0]);
        if (ci < 0) continue;
        var values = new LinkedHashSet<String>();
        for (int row : g.rows) values.add(r.text(row, ci));
        if (values.size() != 1) continue;
        String val = values.iterator().next();
        if (val.isBlank() || val.equalsIgnoreCase("N/A")) continue;
        if (s[0].startsWith("maximumworkingpressure") && val.matches("[0-9.]+")) val += " bar";
        if (s[0].startsWith("maximumworkingtemperature") && val.matches("[0-9.]+")) val += "°C";
        specs.add(s[1] + ": " + val.replace("|", "/"));
      }
      if (!specs.isEmpty()) cand.content.put("specs", String.join("|", specs));
      cand.content.put("template", "none");
      cand.content.put("pipecentres", "hidden");
      cand.content.put("hideonstorefront", "installationRows");
      out.add(cand);
    }
  }

  // ---- validation and saving -----------------------------------------------------------------------
  private Report save(List<Candidate> candidates, int skippedRows, List<String> notes) {
    int created = 0, drafts = 0, existing = 0;
    var items = new ArrayList<Item>();
    var usedSkus = new HashSet<String>(); var usedVariantSkus = new HashSet<String>(); var usedEans = new HashSet<String>();
    for (Candidate cand : candidates) {
      Product p = cand.product;
      p.sku = p.sku == null ? "" : p.sku.trim();
      if (p.sku.isBlank()) { items.add(new Item("", p.name, "SKIPPED", 0, List.of("No SKU (" + cand.sheet + " row " + cand.row + ")"))); continue; }
      if (products.findBySku(p.sku).isPresent() || !usedSkus.add(p.sku.toLowerCase(Locale.ROOT))) {
        existing++; items.add(new Item(p.sku, p.name, "SKIPPED_EXISTING", cand.vars.size(), List.of("A product with this SKU already exists"))); continue;
      }
      try {
        validate(cand, usedVariantSkus, usedEans);
        p.status = cand.reasons.isEmpty() ? "PUBLISHED" : "DRAFT";
        p.archived = false;
        if (!cand.documents.isBlank()) p.documentsJson = ProductContentColumns.documentsJson(cand.documents);
        p.replaceVariants(cand.vars);
        if (p.variants.isEmpty() && p.unlimitedStock) p.stock = 0;
        // always store page content in the current format (same default as a new product in the admin editor)
        if (!ProductContentColumns.hasContent(cand.content)) cand.content.put("template", "radiator");
        ProductContentColumns.apply(p, cand.content);
        Product saved = products.save(p);
        sync.sync(saved);
        if ("DRAFT".equals(p.status)) drafts++; else created++;
        items.add(new Item(p.sku, p.name, p.status, p.variants.size(), List.copyOf(cand.reasons)));
      } catch (Exception ex) {
        items.add(new Item(p.sku, p.name, "FAILED", cand.vars.size(), List.of("Could not be saved: " + GoogleDriveClient.abbreviate(rootMessage(ex)))));
      }
    }
    return new Report(created, drafts, existing, skippedRows, items, notes);
  }

  private void validate(Candidate cand, Set<String> usedVariantSkus, Set<String> usedEans) {
    Product p = cand.product;
    if (p.name == null || p.name.isBlank()) { p.name = p.sku; cand.reason("Product name is missing (the SKU is used for now)"); }
    if (p.name.length() > 500) { p.name = p.name.substring(0, 500); cand.reason("Product name was longer than 500 characters and was shortened"); }
    if (p.category == null || p.category.isBlank()) { p.category = null; cand.reason("Category is missing or does not match a catalogue category"); }
    if (p.brand == null || p.brand.isBlank()) p.brand = null;
    if (p.description != null && p.description.length() > 4000) { p.description = p.description.substring(0, 4000); cand.reason("Description was longer than 4,000 characters and was shortened"); }
    if (cand.vars.isEmpty()) {
      if (p.priceMinor <= 0) cand.reason("Price is missing or not above £0");
      return;
    }
    if (p.priceMinor <= 0) {
      long min = cand.vars.stream().mapToLong(v -> v.priceMinor == null ? 0 : v.priceMinor).filter(x -> x > 0).min().orElse(0);
      if (min > 0) p.priceMinor = min; else cand.reason("Price is missing or not above £0");
    }
    int n = 0;
    var inProduct = new HashSet<String>();
    for (ProductVariant v : cand.vars) {
      n++;
      String label = v.variantSku == null || v.variantSku.isBlank() ? "variant " + n : v.variantSku;
      if (v.variantSku == null || v.variantSku.isBlank()) { v.variantSku = p.sku + "-" + n; cand.reason("Variant SKU missing on " + label + " (set to " + v.variantSku + ")"); }
      v.variantSku = v.variantSku.trim();
      String base = v.variantSku;
      int k = 1;
      while (!inProduct.add(v.variantSku.toLowerCase(Locale.ROOT)) || usedVariantSkus.contains(v.variantSku.toLowerCase(Locale.ROOT)) || variants.existsByVariantSkuIgnoreCase(v.variantSku)) {
        inProduct.remove(v.variantSku.toLowerCase(Locale.ROOT));
        v.variantSku = (k == 1 && !base.toLowerCase(Locale.ROOT).startsWith(p.sku.toLowerCase(Locale.ROOT)) ? p.sku + "-" + base : base + "-" + k);
        k++;
        if (k > 50) throw new IllegalStateException("No free variant SKU for " + base);
      }
      if (!v.variantSku.equals(base)) cand.reason("Variant SKU " + base + " is already used, saved as " + v.variantSku);
      usedVariantSkus.add(v.variantSku.toLowerCase(Locale.ROOT));
      if (v.priceMinor == null || v.priceMinor <= 0) cand.reason("Variant price missing or not above £0 (" + v.variantSku + ")");
      if (v.ean != null) {
        String e = v.ean.replaceAll("\\.0$", "").replaceAll("\\s", "");
        if (e.isBlank()) v.ean = null;
        else if (!EAN.matcher(e).matches()) { cand.reason("EAN \"" + v.ean + "\" is not 8, 12, 13 or 14 digits (" + v.variantSku + "), left empty"); v.ean = null; }
        else if (!usedEans.add(e) || variants.findByEan(e).isPresent()) { cand.reason("EAN " + e + " is already used by another variant (" + v.variantSku + "), left empty"); v.ean = null; }
        else v.ean = e;
      }
      if (v.colour != null && v.colour.length() > 255) v.colour = v.colour.substring(0, 255);
    }
  }

  // ---- helpers ---------------------------------------------------------------------------------------
  /** Wraps a sheet with forgiving cell reading. */
  static final class Rows {
    final Sheet sheet; private final DataFormatter fmt; private final FormulaEvaluator eval;
    Rows(Sheet s, DataFormatter f, FormulaEvaluator e) { sheet = s; fmt = f; eval = e; }
    int last() { return sheet.getLastRowNum(); }
    String text(int row, Integer col) {
      if (col == null || col < 0) return "";
      Row r = sheet.getRow(row); if (r == null) return "";
      Cell c = r.getCell(col, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL); if (c == null) return "";
      try {
        if (c.getCellType() == CellType.NUMERIC && !DateUtil.isCellDateFormatted(c)) return plainNumber(c.getNumericCellValue());
        if (c.getCellType() == CellType.FORMULA) {
          CellValue v = eval.evaluate(c);
          if (v != null && v.getCellType() == CellType.NUMERIC) return plainNumber(v.getNumberValue());
        }
        return fmt.formatCellValue(c, eval).trim();
      } catch (RuntimeException ex) { return fmt.formatCellValue(c).trim(); }
    }
    boolean blank(int row) { Row r = sheet.getRow(row); if (r == null) return true; for (Cell c : r) if (!fmt.formatCellValue(c).isBlank()) return false; return true; }
    Map<String, Integer> columns(int header) {
      var m = new LinkedHashMap<String, Integer>(); Row r = sheet.getRow(header);
      for (Cell c : r) { String k = norm(fmt.formatCellValue(c)); if (!k.isBlank()) m.putIfAbsent(k, c.getColumnIndex()); }
      return m;
    }
    /** First row (within the first 60) that looks like a header: product type/code + name, or SKU + name. */
    int findHeader() {
      for (int i = sheet.getFirstRowNum(); i <= Math.min(last(), sheet.getFirstRowNum() + 60); i++) {
        Row r = sheet.getRow(i); if (r == null) continue;
        var keys = new HashSet<String>(); for (Cell c : r) keys.add(norm(fmt.formatCellValue(c)));
        boolean supplier = keys.contains("producttype") && (keys.contains("variantcode") || keys.contains("primaryid"));
        boolean template = TermaWorkbookImporter.ALIASES.get("sku").stream().anyMatch(keys::contains) && TermaWorkbookImporter.ALIASES.get("name").stream().anyMatch(keys::contains);
        if (supplier || template) return i;
      }
      return -1;
    }
    boolean hasMasterVariantRows(int header, int typeCol) {
      for (int i = header + 1; i <= Math.min(last(), header + 400); i++) { String t = text(i, typeCol); if (t.equalsIgnoreCase("Master") || t.equalsIgnoreCase("Variant")) return true; }
      return false;
    }
  }

  static String plainNumber(double d) {
    if (d == Math.rint(d) && Math.abs(d) < 1e15) return String.valueOf((long) d);
    return BigDecimal.valueOf(d).stripTrailingZeros().toPlainString();
  }
  static String norm(String s) { return s == null ? "" : s.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", ""); }
  static boolean has(Map<String, Integer> cols, String key) { return cols.containsKey(key); }
  static int find(Map<String, Integer> cols, List<String> aliases) { for (String a : aliases) { Integer i = cols.get(a); if (i != null) return i; } return -1; }
  /** Exact header match first, then a header that starts with the name (e.g. "removednolongeravailable"). */
  static int col(Map<String, Integer> cols, String... names) {
    for (String n : names) { Integer i = cols.get(n); if (i != null) return i; }
    for (String n : names) for (var e : cols.entrySet()) if (e.getKey().startsWith(n) && !e.getKey().contains("group")) return e.getValue();
    return -1;
  }
  static boolean yes(String s) { return s != null && (s.trim().equalsIgnoreCase("yes") || s.trim().equalsIgnoreCase("y") || s.trim().equalsIgnoreCase("true")); }
  static String firstNonBlank(String a, String b) { return a == null || a.isBlank() ? (b == null ? "" : b) : a; }
  static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }

  /** Pounds text to pence. Bad text adds a draft reason (when a candidate is given) and returns 0. */
  static long money(Candidate cand, String text, String label) {
    if (text == null || text.isBlank()) return 0;
    String t = text.replace(",", "").replace("£", "").replace("GBP", "").trim();
    try { return new BigDecimal(t).multiply(BigDecimal.valueOf(100)).setScale(0, RoundingMode.HALF_UP).longValue(); }
    catch (NumberFormatException e) { if (cand != null) cand.reason(label + " \"" + text + "\" is not a number"); return 0; }
  }
  static Integer integer(Candidate cand, String text, String label, String where) {
    if (text == null || text.isBlank() || text.equalsIgnoreCase("N/A") || text.equals("-")) return null;
    try { return new BigDecimal(text.replace(",", "").replaceAll("(?i)\\s*(mm|kg|w|btu|%)$", "").trim()).setScale(0, RoundingMode.HALF_UP).intValueExact(); }
    catch (Exception e) { if (cand != null) cand.reason(label + " \"" + text + "\" is not a number" + (where == null ? "" : where)); return null; }
  }

  /** The catalogue category whose words appear in the section heading / product name (best match). */
  static String matchCategory(String text, List<String> categories) {
    String t = " " + text.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ") + " ";
    String best = null; int bestScore = 0;
    for (String cat : categories) {
      if (cat == null || cat.isBlank()) continue;
      String[] words = cat.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").trim().split(" ");
      int score = 0;
      for (String w : words) {
        if (w.length() < 3 || w.equals("and")) continue;
        String stem = w.endsWith("s") ? w.substring(0, w.length() - 1) : w;
        if (t.contains(" " + stem + " ") || t.contains(" " + stem + "s ")) score += 2;
      }
      if (score > bestScore || (score == bestScore && score > 0 && cat.length() < best.length())) { best = cat; bestScore = score; }
    }
    return best;
  }

  /** "ULTRAHEAT-Panel-Rads-…xlsx" gives "Ultraheat", using the catalogue's own spelling when it already exists. */
  static String brandFromFileName(String fileName, List<String> brands) {
    if (fileName == null) return "";
    String first = fileName.replaceAll("\\.[A-Za-z0-9]+$", "").split("[-_ .]+")[0].trim();
    if (first.length() < 2 || first.chars().allMatch(Character::isDigit)) return "";
    for (String b : brands) if (b != null && b.equalsIgnoreCase(first)) return b;
    return first.substring(0, 1).toUpperCase(Locale.ROOT) + first.substring(1).toLowerCase(Locale.ROOT);
  }

  static String rootMessage(Throwable t) { while (t.getCause() != null && t.getCause() != t) t = t.getCause(); return String.valueOf(t.getMessage()); }
}

// ---------------------------------------------------------------------------------------------- scheduler

@Service
class DriveImportService {
  private final SheetProductImporter importer;
  private final DriveImportRunRepository runs;
  private final DriveImportFileRepository files;
  private final AuditLogRepository audits;
  private final ObjectMapper mapper = new ObjectMapper();
  private final AtomicBoolean running = new AtomicBoolean(false);
  private final boolean enabled;
  private final String folderId;
  private final String credentialsJson;
  private final String credentialsFile;
  private final String apiBase;
  private final LocalTime dailyTime;
  private final ZoneId zone;
  private volatile LocalDate lastScheduledDate;
  private GoogleDriveClient client;

  DriveImportService(SheetProductImporter importer, DriveImportRunRepository runs, DriveImportFileRepository files, AuditLogRepository audits,
                     @Value("${app.drive-import.enabled:true}") boolean enabled,
                     @Value("${app.drive-import.folder-id:}") String folderId,
                     @Value("${app.drive-import.service-account-json:}") String credentialsJson,
                     @Value("${app.drive-import.service-account-file:}") String credentialsFile,
                     @Value("${app.drive-import.api-base:https://www.googleapis.com}") String apiBase,
                     @Value("${app.drive-import.daily-time:10:00}") String dailyTime,
                     @Value("${app.drive-import.zone:Europe/London}") String zone) {
    this.importer = importer; this.runs = runs; this.files = files; this.audits = audits;
    this.enabled = enabled; this.folderId = folderId.trim(); this.credentialsJson = credentialsJson.trim(); this.credentialsFile = credentialsFile.trim();
    this.apiBase = apiBase; this.dailyTime = LocalTime.parse(dailyTime.trim()); this.zone = ZoneId.of(zone.trim());
  }

  boolean configured() { return enabled && !folderId.isBlank() && (!credentialsJson.isBlank() || !credentialsFile.isBlank()); }
  boolean isRunning() { return running.get(); }
  LocalTime dailyTime() { return dailyTime; }
  ZoneId zone() { return zone; }
  String folderId() { return folderId; }

  synchronized GoogleDriveClient client() throws Exception {
    if (client != null) return client;
    String json = credentialsJson;
    if (json.isBlank()) json = Files.readString(Path.of(credentialsFile));
    if (!json.startsWith("{")) json = new String(Base64.getDecoder().decode(json.replaceAll("\\s", "")), StandardCharsets.UTF_8);
    client = new GoogleDriveClient(json, apiBase);
    return client;
  }

  String serviceAccountEmail() { try { return configured() ? client().clientEmail() : ""; } catch (Exception e) { return "Key could not be read: " + e.getMessage(); } }

  @EventListener(ApplicationReadyEvent.class)
  void rememberLastRun() {
    lastScheduledDate = runs.findTopByTriggerTypeOrderByIdDesc("SCHEDULED").map(r -> LocalDateTime.ofInstant(r.createdAt, zone).toLocalDate()).orElse(null);
  }

  /** Checked every minute: runs once a day at the configured time, or at the first check after it if the server was asleep or restarting. */
  @Scheduled(fixedDelay = 60_000, initialDelay = 90_000)
  void tick() {
    if (!configured()) return;
    ZonedDateTime now = ZonedDateTime.now(zone);
    if (now.toLocalTime().isBefore(dailyTime)) return;
    if (now.toLocalDate().equals(lastScheduledDate)) return;
    lastScheduledDate = now.toLocalDate();
    run("SCHEDULED");
  }

  /** Starts a run in the background. Returns false when one is already running. */
  boolean startManual() {
    if (running.get()) return false;
    Thread.ofVirtual().name("drive-import-manual").start(() -> run("MANUAL"));
    return true;
  }

  DriveImportRun run(String trigger) {
    if (!running.compareAndSet(false, true)) return null;
    var run = new DriveImportRun(); run.triggerType = trigger;
    try {
      if (!configured()) { run.status = "NOT_CONFIGURED"; run.message = "Set DRIVE_IMPORT_FOLDER_ID and GOOGLE_SERVICE_ACCOUNT_JSON (or _FILE)"; return runs.save(run); }
      run = runs.save(run);
      var drive = client();
      var found = drive.listSpreadsheets(folderId);
      run.filesFound = found.size();
      var done = List.of("IMPORTED", "NO_PRODUCTS");
      var messages = new ArrayList<String>();
      for (var f : found) {
        if (files.existsByFileIdAndStatusIn(f.id(), done)) continue;
        var rec = new DriveImportFile();
        rec.fileId = f.id(); rec.fileName = f.name(); rec.mimeType = f.mimeType(); rec.modifiedTime = f.modifiedTime(); rec.runId = run.id;
        try {
          byte[] bytes = drive.download(f);
          var report = importer.importWorkbook(new ByteArrayInputStream(bytes), f.name());
          rec.productsCreated = report.created(); rec.productsDraft = report.drafts(); rec.productsSkipped = report.skippedExisting(); rec.rowsSkipped = report.skippedRows();
          long failed = report.items().stream().filter(i -> "FAILED".equals(i.status())).count();
          rec.status = report.items().isEmpty() ? "NO_PRODUCTS" : "IMPORTED";
          rec.message = (report.items().isEmpty() ? "No products found. " : "") + String.join(" ", report.notes())
              + (failed > 0 ? " " + failed + " product(s) could not be saved." : "");
          rec.reportJson = mapper.writeValueAsString(Map.of("items", report.items(), "notes", report.notes()));
          run.filesImported++; run.productsCreated += report.created(); run.productsDraft += report.drafts(); run.productsSkipped += report.skippedExisting();
        } catch (Exception ex) {
          rec.status = "FAILED"; rec.message = GoogleDriveClient.abbreviate(SheetProductImporter.rootMessage(ex));
          messages.add(f.name() + ": " + rec.message);
        }
        if (rec.message != null && rec.message.length() > 2000) rec.message = rec.message.substring(0, 2000);
        files.save(rec);
      }
      run.status = "DONE";
      run.message = messages.isEmpty() ? null : GoogleDriveClient.abbreviate(String.join(" | ", messages));
      audit(run);
      return run;
    } catch (Exception ex) {
      run.status = "FAILED"; run.message = GoogleDriveClient.abbreviate(SheetProductImporter.rootMessage(ex));
      audit(run);
      return run;
    } finally {
      run.finishedAt = Instant.now();
      try { runs.save(run); } catch (Exception ignored) { /* status table is best effort */ }
      running.set(false);
    }
  }

  private void audit(DriveImportRun run) {
    try {
      var a = new AuditLog(); a.actor = "google-drive-import"; a.action = "IMPORT"; a.entityType = "PRODUCT"; a.entityId = "drive-run-" + run.id;
      a.detail = run.status + ": " + run.filesImported + " file(s), " + run.productsCreated + " published, " + run.productsDraft + " draft, " + run.productsSkipped + " already existed"
          + (run.message == null ? "" : ". " + run.message);
      if (a.detail.length() > 1000) a.detail = a.detail.substring(0, 1000);
      audits.save(a);
    } catch (Exception ignored) { /* auditing must not stop the import */ }
  }
}

// ---------------------------------------------------------------------------------------------- admin API

@RestController
@RequestMapping("/api/drive-import")
@PreAuthorize("hasAuthority('MODULE_products')")
class DriveImportController {
  private final DriveImportService service; private final DriveImportRunRepository runs; private final DriveImportFileRepository files;
  private final ObjectMapper mapper = new ObjectMapper();
  DriveImportController(DriveImportService s, DriveImportRunRepository r, DriveImportFileRepository f) { service = s; runs = r; files = f; }

  @GetMapping
  Map<String, Object> status() {
    var m = new LinkedHashMap<String, Object>();
    m.put("configured", service.configured());
    m.put("running", service.isRunning());
    String folder = service.folderId();
    m.put("folderId", folder.length() > 10 ? folder.substring(0, 4) + "…" + folder.substring(folder.length() - 4) : folder);
    m.put("serviceAccountEmail", service.serviceAccountEmail());
    m.put("schedule", "Every day at " + service.dailyTime() + " (" + service.zone() + ")");
    ZonedDateTime now = ZonedDateTime.now(service.zone());
    ZonedDateTime next = now.with(service.dailyTime()); if (!next.isAfter(now)) next = next.plusDays(1);
    m.put("nextRun", next.toOffsetDateTime().toString());
    m.put("nextRunLocal", next.format(java.time.format.DateTimeFormatter.ofPattern("EEE d MMM, HH:mm", Locale.UK)) + " " + (service.zone().getId().equals("Europe/London") ? "UK time" : service.zone().getId()));
    m.put("requiredFields", SheetProductImporter.REQUIRED);
    m.put("runs", runs.findTop15ByOrderByIdDesc());
    var list = new ArrayList<Map<String, Object>>();
    for (var f : files.findTop30ByOrderByIdDesc()) {
      var x = new LinkedHashMap<String, Object>();
      x.put("id", f.id); x.put("fileName", f.fileName); x.put("status", f.status); x.put("importedAt", f.createdAt); x.put("runId", f.runId);
      x.put("productsCreated", f.productsCreated); x.put("productsDraft", f.productsDraft); x.put("productsSkipped", f.productsSkipped); x.put("rowsSkipped", f.rowsSkipped);
      x.put("message", f.message);
      try { x.put("report", f.reportJson == null ? null : mapper.readTree(f.reportJson)); } catch (Exception e) { x.put("report", null); }
      list.add(x);
    }
    m.put("files", list);
    return m;
  }

  @PostMapping("/run")
  Map<String, Object> runNow(Authentication a) {
    if (!service.configured()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Google Drive import is not configured on this server yet");
    if (!service.startManual()) throw new ResponseStatusException(HttpStatus.CONFLICT, "An import is already running");
    return Map.of("started", true);
  }
}
