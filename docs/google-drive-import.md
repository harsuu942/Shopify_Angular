# Daily Google Drive product import

Every morning at **10:00 UK time** the admin backend checks one Google Drive folder. Any spreadsheet it has
not imported before is read, its products are created in Admin, and published products are synced to the
storefront. Results are shown in **Admin → Products → ☁ Google Drive import**, which also has a
**Run now** button for testing.

It runs inside the admin backend, so it works the same on Render (staging) and on Hostinger (production).
Nothing happens until the folder and key below are set.

## What it imports

| | |
|---|---|
| File types | `.xlsx`, `.xls` and Google Sheets, directly inside the folder (not sub-folders) |
| Layouts | **THP import template** (same columns as Admin's Excel import, one row per variant, rows grouped by SKU) and **supplier price lists** with a `Product Type` column of `Master` / `Variant` rows (for example the Ultraheat list) |
| Each file | is imported once. To import a file again, upload it as a new file |
| Existing products | a product whose SKU is already in Admin is **skipped** (never changed) |
| Supplier rows marked *Removed* | skipped |
| Supplier *Made to Order* rows | imported with availability "Made to order" |

### Saved as Draft

A product is still created, but as **Draft** (not on the storefront), when:

- the SKU, product name or category is missing (the category must match one already in the catalogue)
- the price is missing, not a number, or £0; the same for any variant
- a variant SKU is missing or already used by another product (it is saved under a new SKU and listed)
- an EAN is not 8, 12, 13 or 14 digits, or is already used (the EAN is left empty)
- a size, output, stock or discount value is not a number
- a supplier variant has no Master row

Every reason is listed per product in the import panel. Fix the product in Admin and set it to Published.
A row without any SKU cannot be created and is listed as skipped.

### How supplier price lists are read

| Sheet column | Saved as |
|---|---|
| Master row: Variant Code / Product Name | product SKU / product name |
| Variant rows: Variant Code | variant SKU (Primary ID kept as the config code) |
| Retail Price | variant price (inc. VAT, as shown on the storefront); product price = lowest variant price |
| Heating Height / Length / Depth (mm) | height / width / depth |
| Heat Output (W) / (BTU) ΔT 50 | watts / BTU |
| Colour, Type, Paint Finish | colour, panel type, paint type |
| Heating Net Product Weight (kg) | shipping weight |
| Material, Finish, Fuel type, Max pressure / temperature, System, Inlet/Outlet | specification rows, when every variant has the same value |
| Section heading row (e.g. "COMPACT SF / VSF (SINGLE) RADIATORS") | used to pick the catalogue category |
| File name (first word, e.g. `ULTRAHEAT-…`) | brand, unless the sheet has a Brand column |

Supplier products get no badges, no calculated pipe centres and no template text: only facts from the sheet.
Supplier lists have no stock figures, so their variants are set to **unlimited stock** (orderable). Set
`DRIVE_IMPORT_UNLIMITED_STOCK_WHEN_MISSING=false` to import them with stock 0 instead.

## One-time setup

### 1. Create a Google service account (about 5 minutes)

1. Open <https://console.cloud.google.com/>, create a project (e.g. *THP product import*).
2. **APIs & Services → Library**: search for **Google Drive API** and click **Enable**.
3. **IAM & Admin → Service Accounts → Create service account**. Name it e.g. `thp-import`. No roles are needed.
4. Open the new account → **Keys → Add key → Create new key → JSON**. A `.json` file downloads.
   Keep it private: it is a password.
5. Note the account's email, e.g. `thp-import@your-project.iam.gserviceaccount.com`.

### 2. Share the Drive folder

1. In Google Drive create a folder, e.g. *THP product imports*.
2. **Share** it with the service account email as **Viewer**.
3. Open the folder. Its id is the last part of the address:
   `https://drive.google.com/drive/folders/`**`1AbCdEfGhIjKlMnOp`**

### 3a. Staging (Render)

Render dashboard → *the-heating-and-plumbing-api* → **Environment** → add:

| Key | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | the whole contents of the JSON key file |
| `DRIVE_IMPORT_FOLDER_ID` | the folder id |

Save; Render redeploys. In Admin open **Products → ☁ Google Drive import**: it should say **Connected**.
Upload a sheet to the folder and click **Run now** to test.

### 3b. Production (Hostinger)

1. The import keeps its log in two tables, `drive_import_runs` and `drive_import_files`.
   - **New production database:** nothing to do. The first start with `DDL_MODE=update` (see PRODUCTION.md) creates them.
   - **Database that already runs with `DDL_MODE=validate`:** create them once before starting the new version:
     `mysql -u hearth_admin -p hearth_admin < deploy/sql/2026-12-drive-import.sql`
2. Copy the JSON key to the server, e.g. `/etc/hearth/google-drive-key.json`, readable only by the service user
   (`chmod 600`).
3. Add to the admin environment file (`deploy/env/admin.env`):
   ```
   DRIVE_IMPORT_FOLDER_ID=1AbCdEfGhIjKlMnOp
   GOOGLE_SERVICE_ACCOUNT_FILE=/etc/hearth/google-drive-key.json
   ```
4. Restart the admin service.

Use a separate Drive folder for production if staging and production should not import the same files.

## Settings

| Variable | Default | |
|---|---|---|
| `DRIVE_IMPORT_FOLDER_ID` | — | folder to watch (required) |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | — | key JSON, raw or base64 (this or the next one is required) |
| `GOOGLE_SERVICE_ACCOUNT_FILE` | — | path to the key JSON file |
| `DRIVE_IMPORT_TIME` | `10:00` | daily time |
| `DRIVE_IMPORT_ZONE` | `Europe/London` | time zone of that time (follows UK clock changes) |
| `DRIVE_IMPORT_ENABLED` | `true` | `false` switches the daily run and Run now off |
| `DRIVE_IMPORT_UNLIMITED_STOCK_WHEN_MISSING` | `true` | see *supplier price lists* above |

If the server is restarting or asleep at 10:00, the import runs at its next check after 10:00 the same day.
It runs at most once a day on schedule; **Run now** can be used any time.

## Troubleshooting

| Message in the import panel | Fix |
|---|---|
| *Not set up yet* | set the two variables above and restart |
| *Google Drive returned 404* | the folder id is wrong, or the folder is not shared with the service account email |
| *Google sign-in for the service account failed* | the JSON key is incomplete or was deleted in Google Cloud; create a new key |
| *Google Drive request failed (403)* | the Google Drive API is not enabled in the Google Cloud project |
| A file shows **Failed** | it is retried at the next run; replace the file if it cannot be opened in Excel |
