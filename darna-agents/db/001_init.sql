-- DARNA CAPITAL AI Agents — schéma initial (PostgreSQL 15+)
-- NON TESTÉ : aucun serveur Postgres n'était disponible dans l'environnement de rédaction.
-- À appliquer d'abord sur une base vide de test.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ===== Utilisateurs et rôles =====
CREATE TYPE user_role AS ENUM ('admin', 'editor', 'viewer');

CREATE TABLE admin_users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,              -- argon2id/bcrypt, jamais en clair
  role          user_role NOT NULL DEFAULT 'viewer',
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ===== Agents =====
CREATE TYPE agent_kind AS ENUM
  ('content','community','marketing','support','qa','analytics');
CREATE TYPE agent_status AS ENUM ('stopped','running','paused','error');

CREATE TABLE agents (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       agent_kind NOT NULL UNIQUE,
  status     agent_status NOT NULL DEFAULT 'stopped',
  config     jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO agents(kind) SELECT unnest(enum_range(NULL::agent_kind));

-- ===== Contenu et approbation humaine =====
CREATE TYPE content_status AS ENUM
  ('draft','pending_approval','approved','rejected','scheduled','published','failed');

CREATE TABLE content_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id        uuid REFERENCES agents(id),
  body            text NOT NULL,
  topic           text,
  status          content_status NOT NULL DEFAULT 'pending_approval',
  scheduled_for   timestamptz,
  approved_by     uuid REFERENCES admin_users(id),
  approved_at     timestamptz,
  fb_post_id      text,
  ai_generated    boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  -- une publication exige une approbation humaine
  CONSTRAINT publish_needs_approval CHECK
    (status NOT IN ('scheduled','published') OR approved_by IS NOT NULL)
);
CREATE INDEX ON content_items (status, scheduled_for);

-- ===== Intégration Facebook (tokens chiffrés côté application) =====
CREATE TABLE fb_connections (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id           text NOT NULL UNIQUE,
  page_name         text,
  token_ciphertext  bytea NOT NULL,         -- chiffré par l'appli (AES-GCM, clé en variable d'env)
  scopes            text[] NOT NULL DEFAULT '{}',
  expires_at        timestamptz,
  connected_by      uuid REFERENCES admin_users(id),
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ===== Commentaires / messages entrants =====
CREATE TYPE inbox_kind AS ENUM ('comment','message');
CREATE TYPE inbox_status AS ENUM ('new','answered','escalated','ignored');

CREATE TABLE inbox_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        inbox_kind NOT NULL,
  fb_id       text NOT NULL UNIQUE,
  body        text NOT NULL,
  category    text,                         -- faq, complaint, request, other
  status      inbox_status NOT NULL DEFAULT 'new',
  draft_reply text,
  reply_sent_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ===== Analytics, QA, coûts =====
CREATE TABLE page_metrics (
  id          bigserial PRIMARY KEY,
  day         date NOT NULL,
  metric      text NOT NULL,
  value       numeric NOT NULL,
  UNIQUE (day, metric)
);

CREATE TABLE qa_runs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_url text NOT NULL,
  passed     int NOT NULL,
  total      int NOT NULL,
  report     jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai_usage (
  id            bigserial PRIMARY KEY,
  agent_kind    agent_kind NOT NULL,
  model         text NOT NULL,
  input_tokens  int NOT NULL,
  output_tokens int NOT NULL,
  cost_usd      numeric(10,6),             -- NULL si les prix du modèle ne sont pas configurés
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ===== Journal d'audit (append-only) =====
CREATE TABLE audit_log (
  id         bigserial PRIMARY KEY,
  actor_user uuid REFERENCES admin_users(id),
  actor_agent agent_kind,
  action     text NOT NULL,
  target     text,
  details    jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION audit_no_change() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'audit_log is append-only'; END $$;
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_no_change();

-- ===== Simulation (isolée, jamais liée à Facebook) =====
CREATE TABLE sim_personas (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seed       bigint NOT NULL UNIQUE,        -- profil régénérable à partir de la graine
  profile    jsonb NOT NULL,                -- intérêts, style, objectifs
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sim_memories (
  id         bigserial PRIMARY KEY,
  persona_id uuid NOT NULL REFERENCES sim_personas(id) ON DELETE CASCADE,
  content    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sim_relationships (
  a uuid NOT NULL REFERENCES sim_personas(id) ON DELETE CASCADE,
  b uuid NOT NULL REFERENCES sim_personas(id) ON DELETE CASCADE,
  strength real NOT NULL DEFAULT 0,
  PRIMARY KEY (a, b), CHECK (a <> b)
);
