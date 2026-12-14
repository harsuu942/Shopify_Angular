-- Daily Google Drive import: run/file log tables (admin database, MySQL 8).
-- Needed where the admin backend runs with DDL_MODE=validate (Hostinger production).
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS drive_import_runs (
  id               BIGINT NOT NULL AUTO_INCREMENT,
  created_at       DATETIME(6),
  updated_at       DATETIME(6),
  trigger_type     VARCHAR(255),
  status           VARCHAR(255),
  finished_at      DATETIME(6),
  files_found      INT NOT NULL,
  files_imported   INT NOT NULL,
  products_created INT NOT NULL,
  products_draft   INT NOT NULL,
  products_skipped INT NOT NULL,
  message          VARCHAR(2000),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS drive_import_files (
  id               BIGINT NOT NULL AUTO_INCREMENT,
  created_at       DATETIME(6),
  updated_at       DATETIME(6),
  file_id          VARCHAR(255),
  file_name        VARCHAR(500),
  mime_type        VARCHAR(255),
  modified_time    VARCHAR(255),
  run_id           BIGINT,
  status           VARCHAR(255),
  products_created INT NOT NULL,
  products_draft   INT NOT NULL,
  products_skipped INT NOT NULL,
  rows_skipped     INT NOT NULL,
  message          VARCHAR(2000),
  report_json      LONGTEXT,
  PRIMARY KEY (id),
  KEY idx_drive_file_id (file_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
