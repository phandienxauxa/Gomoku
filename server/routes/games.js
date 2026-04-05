const express = require('express');
const router = express.Router();
const db = require('../db/database');

// POST /api/games — Save a completed game
router.post('/', (req, res) => {
    try {
        const { sessionId, difficulty, gameMode, winner, totalMoves, durationSeconds, playerStyle, moves } = req.body;

        // Create game record
        const gameId = db.createGame({ sessionId, difficulty, gameMode });

        // Finish game with results
        db.finishGame(gameId, { winner, totalMoves, durationSeconds, playerStyle });

        // Save moves
        if (moves && moves.length > 0) {
            db.saveMoves(gameId, moves);
        }

        // Extract and record patterns
        if (moves && moves.length >= 4) {
            recordGamePatterns(moves, winner);
        }

        res.status(201).json({ success: true, gameId });
    } catch (err) {
        console.error('Error saving game:', err);
        res.status(500).json({ error: 'Failed to save game' });
    }
});

// GET /api/games/stats?sessionId=xxx — Get player stats
router.get('/stats', (req, res) => {
    try {
        const { sessionId } = req.query;
        if (!sessionId) {
            return res.status(400).json({ error: 'sessionId required' });
        }
        const stats = db.getGameStats(sessionId);
        res.json(stats);
    } catch (err) {
        console.error('Error getting stats:', err);
        res.status(500).json({ error: 'Failed to get stats' });
    }
});

// GET /api/games/:id — Get game details
router.get('/:id', (req, res) => {
    try {
        const game = db.getGame(parseInt(req.params.id));
        if (!game) {
            return res.status(404).json({ error: 'Game not found' });
        }
        const moves = db.getGameMoves(game.id);
        res.json({ ...game, moves });
    } catch (err) {
        console.error('Error getting game:', err);
        res.status(500).json({ error: 'Failed to get game' });
    }
});

// Helper: Extract patterns from game moves
function recordGamePatterns(moves, winner) {
    const won = winner === 'X'; // From player perspective

    // Opening pattern (first 6 moves)
    if (moves.length >= 6) {
        const opening = moves.slice(0, 6)
            .filter(m => m.player === 'X')
            .map(m => `${m.row},${m.col}`)
            .join('|');
        db.recordPattern('opening', opening, won);
    }

    // Midgame patterns (moves 7-20, sliding window of 4 player moves)
    const playerMoves = moves.filter(m => m.player === 'X');
    for (let i = 3; i < Math.min(playerMoves.length, 10); i++) {
        const seq = playerMoves.slice(i - 3, i + 1)
            .map(m => {
                // Normalize to relative positions
                const refRow = playerMoves[i - 3].row;
                const refCol = playerMoves[i - 3].col;
                return `${m.row - refRow},${m.col - refCol}`;
            })
            .join('|');
        db.recordPattern('midgame', seq, won);
    }
}

module.exports = router;
