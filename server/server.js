const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db/database');
const gamesRouter = require('./routes/games');
const analyticsRouter = require('./routes/analytics');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Serve static frontend files
app.use(express.static(path.join(__dirname, '..')));

// API routes
app.use('/api/games', gamesRouter);
app.use('/api/analytics', analyticsRouter);

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Graceful shutdown
process.on('SIGINT', () => {
    db.close();
    process.exit(0);
});

process.on('SIGTERM', () => {
    db.close();
    process.exit(0);
});

// Initialize DB then start server
db.initDb().then(() => {
    app.listen(PORT, () => {
        console.log(`\n🎮 Gomoku AI Server running at http://localhost:${PORT}`);
        console.log(`📊 API available at http://localhost:${PORT}/api`);
        console.log(`🌐 Game at http://localhost:${PORT}\n`);
    });
}).catch(err => {
    console.error('Failed to init database:', err);
    process.exit(1);
});
