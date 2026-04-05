const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'gomoku.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let db = null;
let SQL = null;

async function initDb() {
    if (db) return db;
    SQL = await initSqlJs();

    // Load existing database or create new one
    if (fs.existsSync(DB_PATH)) {
        const buffer = fs.readFileSync(DB_PATH);
        db = new SQL.Database(buffer);
    } else {
        db = new SQL.Database();
    }

    // Initialize schema
    const schema = fs.readFileSync(SCHEMA_PATH, 'utf-8');
    db.run(schema);
    saveDb();
    return db;
}

function saveDb() {
    if (!db) return;
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
}

function getDb() {
    if (!db) throw new Error('Database not initialized. Call initDb() first.');
    return db;
}

// ─── Games ──────────────────────────────────────────

function createGame({ sessionId, difficulty, gameMode }) {
    const d = getDb();
    d.run(
        'INSERT INTO games (session_id, difficulty, game_mode) VALUES (?, ?, ?)',
        [sessionId, difficulty, gameMode]
    );
    const result = d.exec('SELECT last_insert_rowid() as id');
    saveDb();
    return result[0].values[0][0];
}

function finishGame(gameId, { winner, totalMoves, durationSeconds, playerStyle }) {
    const d = getDb();
    d.run(
        'UPDATE games SET winner = ?, total_moves = ?, duration_seconds = ?, player_style = ? WHERE id = ?',
        [winner, totalMoves, durationSeconds, playerStyle, gameId]
    );
    saveDb();
}

function getGame(gameId) {
    const d = getDb();
    const result = d.exec('SELECT * FROM games WHERE id = ?', [gameId]);
    if (result.length === 0 || result[0].values.length === 0) return null;
    return rowToObj(result[0]);
}

function getGameStats(sessionId) {
    const d = getDb();

    const total = scalarQuery(d, 'SELECT COUNT(*) FROM games WHERE session_id = ?', [sessionId]);
    const wins = scalarQuery(d, "SELECT COUNT(*) FROM games WHERE session_id = ? AND winner = 'X'", [sessionId]);
    const losses = scalarQuery(d, "SELECT COUNT(*) FROM games WHERE session_id = ? AND winner = 'O'", [sessionId]);
    const draws = scalarQuery(d, "SELECT COUNT(*) FROM games WHERE session_id = ? AND winner = 'draw'", [sessionId]);
    const avgMoves = scalarQuery(d, 'SELECT AVG(total_moves) FROM games WHERE session_id = ?', [sessionId]);

    const byDiffResult = d.exec(
        `SELECT difficulty, COUNT(*) as total,
                SUM(CASE WHEN winner = 'X' THEN 1 ELSE 0 END) as wins
         FROM games WHERE session_id = ? GROUP BY difficulty`,
        [sessionId]
    );

    const byDifficulty = byDiffResult.length > 0 ? rowsToArray(byDiffResult[0]) : [];

    return {
        totalGames: total,
        wins,
        losses,
        draws,
        winRate: total > 0 ? (wins / total * 100).toFixed(1) : 0,
        avgMoves: avgMoves ? Math.round(avgMoves) : 0,
        byDifficulty
    };
}

// ─── Moves ──────────────────────────────────────────

function saveMoves(gameId, moves) {
    const d = getDb();
    for (const m of moves) {
        d.run(
            'INSERT INTO moves (game_id, player, row, col, move_number, move_time_ms, is_offensive, is_blocking) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [gameId, m.player, m.row, m.col, m.moveNumber, m.moveTimeMs || 0, m.isOffensive ? 1 : 0, m.isBlocking ? 1 : 0]
        );
    }
    saveDb();
}

function getGameMoves(gameId) {
    const d = getDb();
    const result = d.exec('SELECT * FROM moves WHERE game_id = ? ORDER BY move_number', [gameId]);
    return result.length > 0 ? rowsToArray(result[0]) : [];
}

// ─── Player Profiles ────────────────────────────────

function upsertProfile(sessionId, metrics) {
    const d = getDb();
    const existingResult = d.exec('SELECT * FROM player_profiles WHERE session_id = ?', [sessionId]);
    const existing = existingResult.length > 0 && existingResult[0].values.length > 0 ? rowToObj(existingResult[0]) : null;

    if (existing) {
        const n = existing.games_played;
        d.run(
            `UPDATE player_profiles SET
                games_played = games_played + 1,
                games_won = games_won + ?,
                avg_aggression = (avg_aggression * ? + ?) / (? + 1),
                avg_center_control = (avg_center_control * ? + ?) / (? + 1),
                avg_extension_rate = (avg_extension_rate * ? + ?) / (? + 1),
                avg_blocking_rate = (avg_blocking_rate * ? + ?) / (? + 1),
                dominant_style = ?,
                last_updated = datetime('now')
            WHERE session_id = ?`,
            [
                metrics.won ? 1 : 0,
                n, metrics.aggression, n,
                n, metrics.centerControl, n,
                n, metrics.extensionRate, n,
                n, metrics.blockingRate, n,
                metrics.dominantStyle,
                sessionId
            ]
        );
    } else {
        d.run(
            `INSERT INTO player_profiles (session_id, games_played, games_won, avg_aggression, avg_center_control, avg_extension_rate, avg_blocking_rate, dominant_style)
             VALUES (?, 1, ?, ?, ?, ?, ?, ?)`,
            [sessionId, metrics.won ? 1 : 0, metrics.aggression, metrics.centerControl, metrics.extensionRate, metrics.blockingRate, metrics.dominantStyle]
        );
    }
    saveDb();
}

function getProfile(sessionId) {
    const d = getDb();
    const result = d.exec('SELECT * FROM player_profiles WHERE session_id = ?', [sessionId]);
    if (result.length === 0 || result[0].values.length === 0) return null;
    return rowToObj(result[0]);
}

// ─── Patterns ───────────────────────────────────────

function recordPattern(patternType, sequence, won) {
    const d = getDb();
    const existingResult = d.exec('SELECT * FROM patterns WHERE pattern_type = ? AND sequence = ?', [patternType, sequence]);
    const existing = existingResult.length > 0 && existingResult[0].values.length > 0 ? rowToObj(existingResult[0]) : null;

    if (existing) {
        const newFreq = existing.frequency + 1;
        const newWinRate = (existing.win_rate * existing.frequency + (won ? 1 : 0)) / newFreq;
        d.run(
            "UPDATE patterns SET frequency = ?, win_rate = ?, last_seen = datetime('now') WHERE id = ?",
            [newFreq, newWinRate, existing.id]
        );
    } else {
        d.run(
            'INSERT INTO patterns (pattern_type, sequence, frequency, win_rate) VALUES (?, ?, 1, ?)',
            [patternType, sequence, won ? 1.0 : 0.0]
        );
    }
    saveDb();
}

function getTopPatterns(patternType, limit = 20) {
    const d = getDb();
    const result = d.exec(
        'SELECT * FROM patterns WHERE pattern_type = ? AND frequency >= 3 ORDER BY win_rate DESC, frequency DESC LIMIT ?',
        [patternType, limit]
    );
    return result.length > 0 ? rowsToArray(result[0]) : [];
}

function getAllPatterns() {
    return {
        openings: getTopPatterns('opening', 10),
        midgame: getTopPatterns('midgame', 10),
        endgame: getTopPatterns('endgame', 10)
    };
}

// ─── Helpers ────────────────────────────────────────

function scalarQuery(d, sql, params) {
    const result = d.exec(sql, params);
    if (result.length === 0 || result[0].values.length === 0) return 0;
    return result[0].values[0][0] || 0;
}

function rowToObj(resultSet) {
    if (!resultSet || resultSet.values.length === 0) return null;
    const obj = {};
    resultSet.columns.forEach((col, i) => {
        obj[col] = resultSet.values[0][i];
    });
    return obj;
}

function rowsToArray(resultSet) {
    if (!resultSet || resultSet.values.length === 0) return [];
    return resultSet.values.map(row => {
        const obj = {};
        resultSet.columns.forEach((col, i) => {
            obj[col] = row[i];
        });
        return obj;
    });
}

function close() {
    if (db) {
        saveDb();
        db.close();
        db = null;
    }
}

module.exports = {
    initDb, getDb,
    createGame, finishGame, getGame, getGameStats,
    saveMoves, getGameMoves,
    upsertProfile, getProfile,
    recordPattern, getTopPatterns, getAllPatterns,
    close
};
