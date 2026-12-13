import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

// Base SQLite locale : un seul fichier, aucun service externe.
// Emplacement configurable avec DATA_DIR (par defaut ./data).

const SCHEMA = `
create table if not exists users (
  id text primary key,
  email text not null unique collate nocase,
  password_hash text not null,
  display_name text not null,
  country text,
  chesscom_username text,
  lichess_username text,
  chesscom_rapid integer,
  chesscom_blitz integer,
  chesscom_bullet integer,
  chesscom_updated_at text,
  role text not null default 'user' check (role in ('user', 'admin')),
  elo integer not null default 1200,
  matches_played integer not null default 0,
  banned_until text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at text not null
);

create table if not exists tournaments (
  id text primary key,
  name text not null,
  platform text not null default 'chesscom' check (platform in ('chesscom', 'lichess')),
  format text not null check (format in ('swiss', 'round_robin')),
  rounds integer not null,
  legs integer not null default 1,
  playoffs integer not null default 0,
  phase text not null default 'groups',
  time_control text not null,
  start_at text not null,
  status text not null default 'registration' check (status in ('registration', 'running', 'finished')),
  current_round integer not null default 0,
  created_by text references users(id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists registrations (
  tournament_id text not null references tournaments(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (tournament_id, user_id)
);

create table if not exists matches (
  id text primary key,
  tournament_id text not null references tournaments(id) on delete cascade,
  round_no integer not null,
  board integer not null,
  leg integer not null default 1,
  stage text not null default 'groups',
  player1_id text not null references users(id),
  player2_id text references users(id),
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'draw', 'forfeit')),
  winner_id text references users(id),
  game_url text,
  external_game_id text,
  result_source text check (result_source in ('manual', 'auto', 'bye')),
  elo_applied integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists idx_matches_tournament on matches (tournament_id, round_no);

create table if not exists elo_history (
  id integer primary key autoincrement,
  user_id text not null references users(id) on delete cascade,
  tournament_id text references tournaments(id) on delete set null,
  match_id text references matches(id) on delete set null,
  before_elo integer not null,
  after_elo integer not null,
  delta integer not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists audit_logs (
  id integer primary key autoincrement,
  admin_id text references users(id),
  action text not null,
  target text,
  details text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists rate_limits (
  key text primary key,
  window_start integer not null,
  count integer not null
);
`;

const globalForDb = globalThis as unknown as { __tournoiDb?: Database.Database };

export function getDb(): Database.Database {
  if (globalForDb.__tournoiDb) return globalForDb.__tournoiDb;

  const dir = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
  fs.mkdirSync(dir, { recursive: true });
  const db = new Database(path.join(dir, 'tournoi.db'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec(SCHEMA);
  migrate(db);

  globalForDb.__tournoiDb = db;
  return db;
}

/** Ajoute les colonnes apparues apres la premiere version (SQLite n'a pas "add column if not exists"). */
function migrate(db: Database.Database) {
  const columns = new Set((db.prepare('pragma table_info(users)').all() as { name: string }[]).map((c) => c.name));
  for (const [name, type] of [
    ['chesscom_rapid', 'integer'],
    ['chesscom_blitz', 'integer'],
    ['chesscom_bullet', 'integer'],
    ['chesscom_updated_at', 'text']
  ]) {
    if (!columns.has(name)) db.exec(`alter table users add column ${name} ${type}`);
  }
  // Championnat aller-retour : nombre de phases (1 = aller simple, 2 = aller-retour).
  const tournamentColumns = new Set((db.prepare('pragma table_info(tournaments)').all() as { name: string }[]).map((c) => c.name));
  if (!tournamentColumns.has('legs')) db.exec('alter table tournaments add column legs integer not null default 1');
  // Suisse aller-retour + playoffs : phase 'groups' (classement) puis 'playoffs'.
  if (!tournamentColumns.has('playoffs')) db.exec('alter table tournaments add column playoffs integer not null default 0');
  if (!tournamentColumns.has('phase')) db.exec("alter table tournaments add column phase text not null default 'groups'");
  const matchColumns = new Set((db.prepare('pragma table_info(matches)').all() as { name: string }[]).map((c) => c.name));
  // leg : 1 aller, 2 retour, 3 belle. stage : 'groups' ou 'playoffs' (board = numero de la confrontation).
  if (!matchColumns.has('leg')) db.exec('alter table matches add column leg integer not null default 1');
  if (!matchColumns.has('stage')) db.exec("alter table matches add column stage text not null default 'groups'");
}

export function newId() {
  return crypto.randomUUID();
}

export function nowIso() {
  return new Date().toISOString();
}

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  country: string | null;
  chesscom_username: string | null;
  lichess_username: string | null;
  chesscom_rapid: number | null;
  chesscom_blitz: number | null;
  chesscom_bullet: number | null;
  chesscom_updated_at: string | null;
  role: 'user' | 'admin';
  elo: number;
  matches_played: number;
  banned_until: string | null;
  created_at: string;
};

export type PublicUser = Omit<UserRow, 'password_hash'>;

export type Platform = 'chesscom' | 'lichess';

export type TournamentRow = {
  id: string;
  name: string;
  platform: Platform;
  format: 'swiss' | 'round_robin';
  rounds: number;
  legs: number;
  /** 1 = suisse aller-retour + playoffs */
  playoffs: number;
  phase: 'groups' | 'playoffs';
  time_control: string;
  start_at: string;
  status: 'registration' | 'running' | 'finished';
  current_round: number;
  created_by: string | null;
  created_at: string;
};

export type MatchStatus = 'scheduled' | 'completed' | 'draw' | 'forfeit';

export type MatchRow = {
  id: string;
  tournament_id: string;
  round_no: number;
  board: number;
  leg: number;
  stage: 'groups' | 'playoffs';
  player1_id: string;
  player2_id: string | null;
  status: MatchStatus;
  winner_id: string | null;
  game_url: string | null;
  external_game_id: string | null;
  result_source: 'manual' | 'auto' | 'bye' | null;
  elo_applied: number;
  created_at: string;
  updated_at: string;
};

export function logAdminAction(adminId: string | null, action: string, target: string | null, details: unknown = {}) {
  getDb()
    .prepare('insert into audit_logs (admin_id, action, target, details) values (?, ?, ?, ?)')
    .run(adminId, action, target, JSON.stringify(details));
}
