const express = require('express');
const router = express.Router();
const db = require('../db/database');

// GET /api/analytics/patterns — Common winning patterns
router.get('/patterns', (req, res) => {
    try {
        const patterns = db.getAllPatterns();
        res.json(patterns);
    } catch (err) {
        console.error('Error getting patterns:', err);
        res.status(500).json({ error: 'Failed to get patterns' });
    }
});

// POST /api/analytics/profile — Update player profile
router.post('/profile', (req, res) => {
    try {
        const { sessionId, metrics } = req.body;
        if (!sessionId || !metrics) {
            return res.status(400).json({ error: 'sessionId and metrics required' });
        }
        db.upsertProfile(sessionId, metrics);
        res.json({ success: true });
    } catch (err) {
        console.error('Error updating profile:', err);
        res.status(500).json({ error: 'Failed to update profile' });
    }
});

// GET /api/analytics/profile/:sessionId — Get player profile
router.get('/profile/:sessionId', (req, res) => {
    try {
        const profile = db.getProfile(req.params.sessionId);
        if (!profile) {
            return res.json({
                session_id: req.params.sessionId,
                games_played: 0,
                dominant_style: 'flexible',
                avg_aggression: 0.5,
                avg_center_control: 0.5,
                avg_extension_rate: 0.5,
                avg_blocking_rate: 0.5
            });
        }
        res.json(profile);
    } catch (err) {
        console.error('Error getting profile:', err);
        res.status(500).json({ error: 'Failed to get profile' });
    }
});

// GET /api/analytics/counter-strategies — Strategy recommendations
router.get('/counter-strategies', (req, res) => {
    try {
        const { style } = req.query;
        const strategies = getCounterStrategies(style || 'flexible');
        res.json(strategies);
    } catch (err) {
        console.error('Error getting strategies:', err);
        res.status(500).json({ error: 'Failed to get strategies' });
    }
});

// GET /api/analytics/global-stats — Aggregate statistics
router.get('/global-stats', (req, res) => {
    try {
        const d = db.getDb();
        const totalGames = d.prepare('SELECT COUNT(*) as c FROM games').get().c;
        const aiWins = d.prepare("SELECT COUNT(*) as c FROM games WHERE winner = 'O'").get().c;
        const playerWins = d.prepare("SELECT COUNT(*) as c FROM games WHERE winner = 'X'").get().c;
        const avgMoves = d.prepare('SELECT AVG(total_moves) as a FROM games').get().a;
        const styleDist = d.prepare(`
            SELECT player_style, COUNT(*) as count 
            FROM games WHERE player_style IS NOT NULL 
            GROUP BY player_style
        `).all();

        res.json({
            totalGames,
            aiWinRate: totalGames > 0 ? (aiWins / totalGames * 100).toFixed(1) : 0,
            playerWinRate: totalGames > 0 ? (playerWins / totalGames * 100).toFixed(1) : 0,
            avgMoves: avgMoves ? Math.round(avgMoves) : 0,
            styleDistribution: styleDist
        });
    } catch (err) {
        console.error('Error getting global stats:', err);
        res.status(500).json({ error: 'Failed to get global stats' });
    }
});

function getCounterStrategies(style) {
    const strategies = {
        rusher: {
            name: 'Anti-Rusher',
            description: 'Đối thủ chơi tấn công mạnh, thẳng tiến',
            adjustments: {
                defensiveWeight: 1.8,
                offensiveWeight: 0.8,
                blockingPriority: 1.5,
                centerBonus: 1.2,
                threatResponseDepth: 2
            }
        },
        fortress: {
            name: 'Anti-Fortress',
            description: 'Đối thủ chơi phòng thủ, chặn nhiều',
            adjustments: {
                defensiveWeight: 0.8,
                offensiveWeight: 1.6,
                multiThreatBonus: 2.0,
                spreadBonus: 1.5,
                centerBonus: 0.8
            }
        },
        flexible: {
            name: 'Balanced Counter',
            description: 'Đối thủ chơi cân bằng, khó đoán',
            adjustments: {
                defensiveWeight: 1.2,
                offensiveWeight: 1.2,
                centerBonus: 1.5,
                positionalBonus: 1.3,
                adaptiveness: 1.0
            }
        },
        sniper: {
            name: 'Anti-Sniper',
            description: 'Đối thủ tấn công từ nhiều hướng',
            adjustments: {
                defensiveWeight: 1.4,
                offensiveWeight: 1.0,
                forkDetection: 2.0,
                compactBonus: 1.5,
                blockingPriority: 1.3
            }
        }
    };

    return strategies[style] || strategies.flexible;
}

module.exports = router;
