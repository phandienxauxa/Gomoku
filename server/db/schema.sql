-- Gomoku AI Analytics Database Schema

CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    winner TEXT CHECK(winner IN ('X', 'O', 'draw')),
    difficulty TEXT CHECK(difficulty IN ('easy', 'medium', 'hard', 'expert')),
    game_mode TEXT CHECK(game_mode IN ('ai', '2player')) DEFAULT 'ai',
    total_moves INTEGER DEFAULT 0,
    duration_seconds INTEGER DEFAULT 0,
    player_style TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS moves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    player TEXT NOT NULL CHECK(player IN ('X', 'O')),
    row INTEGER NOT NULL,
    col INTEGER NOT NULL,
    move_number INTEGER NOT NULL,
    move_time_ms INTEGER DEFAULT 0,
    is_offensive INTEGER DEFAULT 0,
    is_blocking INTEGER DEFAULT 0,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS player_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL UNIQUE,
    games_played INTEGER DEFAULT 0,
    games_won INTEGER DEFAULT 0,
    avg_aggression REAL DEFAULT 0.5,
    avg_center_control REAL DEFAULT 0.5,
    avg_extension_rate REAL DEFAULT 0.5,
    avg_blocking_rate REAL DEFAULT 0.5,
    dominant_style TEXT DEFAULT 'flexible',
    last_updated DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS patterns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pattern_type TEXT NOT NULL,
    sequence TEXT NOT NULL,
    frequency INTEGER DEFAULT 1,
    win_rate REAL DEFAULT 0.0,
    last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(pattern_type, sequence)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_games_session ON games(session_id);
CREATE INDEX IF NOT EXISTS idx_moves_game ON moves(game_id);
CREATE INDEX IF NOT EXISTS idx_patterns_type ON patterns(pattern_type);
CREATE INDEX IF NOT EXISTS idx_profiles_session ON player_profiles(session_id);
