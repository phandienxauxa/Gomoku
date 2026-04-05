/* ═══════════════════════════════════════════════════
   API Client — Backend Communication
   Graceful fallback when server is unavailable
   ═══════════════════════════════════════════════════ */

const ApiClient = (() => {
    const BASE_URL = '';  // Same origin when served by our Express server
    let serverAvailable = false;
    let sessionId = null;

    // Initialize session
    function init() {
        sessionId = localStorage.getItem('gomoku_session_id');
        if (!sessionId) {
            sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('gomoku_session_id', sessionId);
        }
        checkHealth();
    }

    async function checkHealth() {
        try {
            const res = await fetch(`${BASE_URL}/api/health`, { signal: AbortSignal.timeout(2000) });
            serverAvailable = res.ok;
        } catch {
            serverAvailable = false;
        }
        return serverAvailable;
    }

    function isAvailable() { return serverAvailable; }
    function getSessionId() { return sessionId; }

    // ─── Games ──────────────────────────────────────

    async function saveGame(gameData) {
        if (!serverAvailable) return null;
        try {
            const res = await fetch(`${BASE_URL}/api/games`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sessionId,
                    ...gameData
                })
            });
            return await res.json();
        } catch (err) {
            console.warn('Failed to save game:', err);
            return null;
        }
    }

    async function getStats() {
        if (!serverAvailable) return null;
        try {
            const res = await fetch(`${BASE_URL}/api/games/stats?sessionId=${sessionId}`);
            return await res.json();
        } catch (err) {
            console.warn('Failed to get stats:', err);
            return null;
        }
    }

    // ─── Analytics ──────────────────────────────────

    async function updateProfile(metrics) {
        if (!serverAvailable) return null;
        try {
            const res = await fetch(`${BASE_URL}/api/analytics/profile`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sessionId, metrics })
            });
            return await res.json();
        } catch (err) {
            console.warn('Failed to update profile:', err);
            return null;
        }
    }

    async function getProfile() {
        if (!serverAvailable) return null;
        try {
            const res = await fetch(`${BASE_URL}/api/analytics/profile/${sessionId}`);
            return await res.json();
        } catch (err) {
            console.warn('Failed to get profile:', err);
            return null;
        }
    }

    async function getPatterns() {
        if (!serverAvailable) return null;
        try {
            const res = await fetch(`${BASE_URL}/api/analytics/patterns`);
            return await res.json();
        } catch (err) {
            console.warn('Failed to get patterns:', err);
            return null;
        }
    }

    async function getCounterStrategies(style) {
        if (!serverAvailable) return null;
        try {
            const res = await fetch(`${BASE_URL}/api/analytics/counter-strategies?style=${style}`);
            return await res.json();
        } catch (err) {
            console.warn('Failed to get strategies:', err);
            return null;
        }
    }

    async function getGlobalStats() {
        if (!serverAvailable) return null;
        try {
            const res = await fetch(`${BASE_URL}/api/analytics/global-stats`);
            return await res.json();
        } catch (err) {
            console.warn('Failed to get global stats:', err);
            return null;
        }
    }

    return {
        init, isAvailable, getSessionId, checkHealth,
        saveGame, getStats,
        updateProfile, getProfile, getPatterns,
        getCounterStrategies, getGlobalStats
    };
})();
