/* ═══════════════════════════════════════════════════
   App Controller — Orchestrates all modules
   ═══════════════════════════════════════════════════ */

const App = (() => {
    let worker = null;
    let thinking = false;
    let statsOpen = false;
    let learnedPatterns = [];

    function init() {
        // Restore saved theme
        const savedTheme = localStorage.getItem('gomoku_theme');
        if (savedTheme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            document.getElementById('themeIcon').textContent = 'Light';
        }

        // Init API client
        ApiClient.init();

        // Init game
        GomokuGame.init();

        // Init board
        const container = document.getElementById('gameContainer');
        const wrapper = document.getElementById('boardWrapper');
        const boardEl = document.getElementById('board');
        GomokuBoard.init(container, wrapper, boardEl, handleCellClick);

        // Init worker
        initWorker();

        // Bind events
        GomokuGame.on('init', onGameInit);
        GomokuGame.on('moveMade', onMoveMade);
        GomokuGame.on('turnChanged', onTurnChanged);
        GomokuGame.on('gameOver', onGameOver);

        // Render board
        GomokuBoard.render(GomokuGame.getBoardSize());

        // Update UI
        updateStatus();
        updateDifficultyUI();
        updateStyleDisplay();

        // Load patterns from server
        loadPatterns();

        // Window resize
        window.addEventListener('resize', () => {
            GomokuBoard.centerBoard();
        });

        console.log('🎮 Gomoku AI initialized');
        console.log(`📡 Server: ${ApiClient.isAvailable() ? 'Connected' : 'Offline mode'}`);
    }

    function initWorker() {
        if (worker) worker.terminate();
        worker = new Worker('js/ai-worker.js');
        worker.onmessage = handleWorkerMessage;
        worker.onerror = (err) => {
            console.error('Worker error:', err);
            thinking = false;
            hideThinking();
        };
    }

    // ─── Event Handlers ─────────────────────────────

    function handleCellClick(row, col) {
        if (thinking) return;
        GomokuGame.makeMove(row, col);
    }

    function onGameInit() {
        StyleAnalyzer.reset();
        updateStatus();
        updateMoveCount();
        updateStyleDisplay();
    }

    function onMoveMade(data) {
        const { row, col, player, moveCount, moveInfo } = data;
        GomokuBoard.placeSymbol(row, col, player);
        updateMoveCount();

        // Track style
        StyleAnalyzer.trackMove({
            row, col, player, moveInfo,
            moveTimeMs: data.moveTimeMs
        }, GomokuGame.getBoard());

        updateStyleDisplay();
    }

    function onTurnChanged({ currentPlayer }) {
        updateStatus();

        // Trigger AI if it's AI's turn
        if (GomokuGame.getGameMode() === 'ai' && currentPlayer === 'O' && !GomokuGame.isGameOver()) {
            requestAIMove();
        }
    }

    async function onGameOver({ winner, winLine, totalMoves, duration }) {
        const mode = GomokuGame.getGameMode();

        if (winLine) {
            GomokuBoard.highlightWin(winLine);
        }

        // Update status
        let statusText, winnerName;
        if (winner === 'draw') {
            statusText = 'Hòa!';
            winnerName = 'Hòa';
        } else if (mode === 'ai') {
            winnerName = winner === 'X' ? 'Bạn' : 'Thiên';
            statusText = `${winnerName} thắng!`;
        } else {
            winnerName = winner === 'X' ? 'P1' : 'P2';
            statusText = `${winnerName} thắng!`;
        }

        const statusEl = document.getElementById('status');
        statusEl.textContent = statusText;
        statusEl.className = 'status-text game-over';

        setTimeout(() => showHint(`${winnerName} chiến thắng!`), 200);

        // Save to backend
        if (mode === 'ai') {
            const styleProfile = StyleAnalyzer.getMetricsForBackend();
            const gameData = {
                difficulty: GomokuGame.getDifficulty(),
                gameMode: mode,
                winner,
                totalMoves,
                durationSeconds: duration,
                playerStyle: StyleAnalyzer.getCurrentStyle(),
                moves: GomokuGame.getMoveHistory()
            };

            const result = await ApiClient.saveGame(gameData);
            if (result) {
                GomokuGame.setGameId(result.gameId);
            }

            // Update player profile
            await ApiClient.updateProfile({
                ...styleProfile,
                won: winner === 'X'
            });

            // Refresh stats panel
            refreshStats();

            // Reload patterns for next game
            loadPatterns();
        }
    }

    // ─── AI Control ─────────────────────────────────

    function requestAIMove() {
        thinking = true;
        showThinking();

        const config = AIStrategy.buildWorkerConfig(
            GomokuGame.getDifficulty(),
            StyleAnalyzer.getCurrentStyle(),
            learnedPatterns
        );

        worker.postMessage({
            type: 'findMove',
            board: GomokuGame.getBoardState(),
            config
        });
    }

    function handleWorkerMessage(e) {
        const { type, move, score, heatmapData, reasoning, thinkTime } = e.data;

        if (type === 'moveResult') {
            thinking = false;
            hideThinking();

            // Show AI reasoning
            const difficulty = GomokuGame.getDifficulty();
            const style = StyleAnalyzer.getCurrentStyle();
            const reasoningText = AIStrategy.getReasoningText(difficulty, style, score);
            showReasoning(reasoningText, Math.round(thinkTime));

            // Make the move
            if (move) {
                GomokuGame.makeMove(move[0], move[1]);
            }
        }
    }

    // ─── UI Controls ────────────────────────────────

    function setMode(mode, event) {
        GomokuGame.setGameMode(mode);

        document.querySelectorAll('.controls-group .btn').forEach(btn => btn.classList.remove('active'));
        event.target.classList.add('active');

        if (mode === 'ai') {
            document.getElementById('mode-display').textContent = 'Thiên';
            document.getElementById('player1').textContent = 'Bạn';
            document.getElementById('player2').textContent = 'Thiên';
            document.getElementById('difficultyGroup').style.display = 'flex';
        } else {
            document.getElementById('mode-display').textContent = '2P';
            document.getElementById('player1').textContent = 'P1';
            document.getElementById('player2').textContent = 'P2';
            document.getElementById('difficultyGroup').style.display = 'none';
        }

        resetGame();
    }

    function setDifficulty(level, event) {
        GomokuGame.setDifficulty(level);
        document.querySelectorAll('.difficulty-btn').forEach(btn => btn.classList.remove('active'));
        event.target.classList.add('active');
        resetGame();
    }

    function resetGame() {
        thinking = false;
        hideThinking();
        if (worker) initWorker();
        GomokuGame.init();
        GomokuBoard.render(GomokuGame.getBoardSize());
        StyleAnalyzer.reset();
        updateStatus();
        updateMoveCount();
        updateDifficultyUI();
        updateStyleDisplay();
    }

    function toggleTheme() {
        const html = document.documentElement;
        const isDark = html.getAttribute('data-theme') === 'dark';
        const newTheme = isDark ? 'light' : 'dark';
        html.setAttribute('data-theme', newTheme);
        localStorage.setItem('gomoku_theme', newTheme);
        document.getElementById('themeIcon').textContent = isDark ? 'Night' : 'Light';
    }

    function toggleStats(event) {
        statsOpen = !statsOpen;
        document.getElementById('statsPanel').classList.toggle('open', statsOpen);
        event.currentTarget.classList.toggle('active', statsOpen);
        if (statsOpen) refreshStats();
    }

    // ─── UI Updates ─────────────────────────────────

    function updateStatus() {
        const statusEl = document.getElementById('status');
        const mode = GomokuGame.getGameMode();
        const player = GomokuGame.getCurrentPlayer();

        if (mode === 'ai') {
            statusEl.textContent = player === 'X' ? 'Lượt của bạn' : 'Lượt của Thiên';
            statusEl.className = 'status-text ' + (player === 'X' ? 'player-turn' : 'ai-turn');
        } else {
            statusEl.textContent = player === 'X' ? 'Lượt P1' : 'Lượt P2';
            statusEl.className = 'status-text player-turn';
        }
    }

    function updateMoveCount() {
        document.getElementById('moves').textContent = GomokuGame.getMoveCount();
    }

    function updateDifficultyUI() {
        const diff = GomokuGame.getDifficulty();
        document.querySelectorAll('.difficulty-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.level === diff);
        });
    }

    function updateStyleDisplay() {
        const style = StyleAnalyzer.getCurrentStyle();
        const info = StyleAnalyzer.getStyleInfo(style);
        const el = document.getElementById('styleIndicator');
        if (el) {
            el.querySelector('.style-icon').textContent = info.icon;
            el.querySelector('.style-label').textContent = info.name;
        }
    }

    function showThinking() {
        document.getElementById('thinking').classList.add('active');
    }

    function hideThinking() {
        document.getElementById('thinking').classList.remove('active');
    }

    function showHint(message) {
        const hint = document.createElement('div');
        hint.className = 'hint';
        hint.textContent = message;
        document.body.appendChild(hint);
        setTimeout(() => hint.remove(), 3500);
    }

    function showReasoning(text, timeMs) {
        // Remove old reasoning
        document.querySelectorAll('.ai-reasoning').forEach(el => el.remove());

        const el = document.createElement('div');
        el.className = 'ai-reasoning';
        // Strip HTML tags for clean text display
        const cleanText = text.replace(/<[^>]*>/g, '');
        el.textContent = `${cleanText} (${timeMs}ms)`;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 3500);
    }

    // ─── Stats Panel ────────────────────────────────

    async function refreshStats() {
        const content = document.getElementById('statsContent');
        if (!content) return;

        // Local style data
        const profile = StyleAnalyzer.getProfile();
        const styleInfo = StyleAnalyzer.getStyleInfo(profile.style);

        let html = `
            <div class="stat-card">
                <h3>Phong cách chơi</h3>
                <div style="text-align: center; margin: 12px 0;">
                    <span class="style-badge ${profile.style}">
                        ${styleInfo.icon} ${styleInfo.name}
                    </span>
                    <div style="font-size: 11px; color: var(--text-muted); margin-top: 6px;">
                        ${styleInfo.description}
                    </div>
                </div>
                <div class="style-breakdown">
                    <div class="style-metric">
                        <div class="style-metric-value">${Math.round(profile.aggression * 100)}%</div>
                        <div class="style-metric-label">Tấn công</div>
                    </div>
                    <div class="style-metric">
                        <div class="style-metric-value">${Math.round(profile.centerControl * 100)}%</div>
                        <div class="style-metric-label">Trung tâm</div>
                    </div>
                    <div class="style-metric">
                        <div class="style-metric-value">${Math.round(profile.extensionRate * 100)}%</div>
                        <div class="style-metric-label">Mở rộng</div>
                    </div>
                    <div class="style-metric">
                        <div class="style-metric-value">${Math.round(profile.blockingRate * 100)}%</div>
                        <div class="style-metric-label">Phòng thủ</div>
                    </div>
                </div>
            </div>
        `;

        // Server stats
        const stats = await ApiClient.getStats();
        if (stats && stats.totalGames > 0) {
            html += `
                <div class="stat-card">
                    <h3>Thống kê</h3>
                    <div class="stat-row">
                        <span class="stat-label">Tổng ván</span>
                        <span class="stat-value">${stats.totalGames}</span>
                    </div>
                    <div class="stat-row">
                        <span class="stat-label">Thắng</span>
                        <span class="stat-value positive">${stats.wins}</span>
                    </div>
                    <div class="stat-row">
                        <span class="stat-label">Thua</span>
                        <span class="stat-value negative">${stats.losses}</span>
                    </div>
                    <div class="stat-row">
                        <span class="stat-label">Tỷ lệ thắng</span>
                        <span class="stat-value">${stats.winRate}%</span>
                    </div>
                    <div class="stat-row">
                        <span class="stat-label">TB nước/ván</span>
                        <span class="stat-value">${stats.avgMoves}</span>
                    </div>
                </div>
            `;
        }

        // AI counter-strategy info
        const counterInfo = AIStrategy.getCounterInfo(profile.style);
        const config = AIStrategy.getConfig(GomokuGame.getDifficulty());
        html += `
            <div class="stat-card">
                <h3>AI</h3>
                <div class="stat-row">
                    <span class="stat-label">Độ khó</span>
                    <span class="stat-value">${config.label}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-label">Độ sâu tìm kiếm</span>
                    <span class="stat-value">${config.depth}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-label">Nước ứng viên</span>
                    <span class="stat-value">${config.maxCandidates}</span>
                </div>
                ${config.useAdaptation ? `
                <div class="stat-row">
                    <span class="stat-label">Chiến thuật</span>
                    <span class="stat-value">${counterInfo.name}</span>
                </div>
                <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">
                    ${counterInfo.description}
                </div>
                ` : `
                <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">
                    Chế độ cố định (không thích ứng)
                </div>
                `}
            </div>
        `;

        // Server connection status
        html += `
            <div class="stat-card" style="opacity: 0.7">
                <div class="stat-row">
                    <span class="stat-label">Server</span>
                    <span class="stat-value" style="color: ${ApiClient.isAvailable() ? 'var(--accent-info)' : 'var(--win-color)'}">
                        ${ApiClient.isAvailable() ? 'Online' : 'Offline'}
                    </span>
                </div>
            </div>
        `;

        content.innerHTML = html;
    }

    // ─── Data Loading ───────────────────────────────

    async function loadPatterns() {
        const patterns = await ApiClient.getPatterns();
        if (patterns) {
            learnedPatterns = patterns;
        }
    }

    // ─── Expose to global scope for HTML onclick ────

    window.setMode = setMode;
    window.setDifficulty = setDifficulty;
    window.resetGame = resetGame;
    window.toggleTheme = toggleTheme;
    window.toggleStats = toggleStats;

    return { init, resetGame };
})();

// Auto-init when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
