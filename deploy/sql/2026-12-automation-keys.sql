-- Automation keys for the daily product-list run (admin database, MySQL 8).
-- Needed where the admin backend runs with DDL_MODE=validate (Hostinger production).
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS automation_tokens (
  id            BIGINT NOT NULL AUTO_INCREMENT,
  created_at    DATETIME(6),
  updated_at    DATETIME(6),
  name          VARCHAR(120),
  token_hash    VARCHAR(64),
  created_by    VARCHAR(120),
  expires_at    DATETIME(6),
  last_used_at  DATETIME(6),
  revoked       BIT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY idx_automation_token_hash (token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
