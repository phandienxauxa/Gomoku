/* ═══════════════════════════════════════════════════
   Game Engine — State, Rules, Move Management
   ═══════════════════════════════════════════════════ */

const GomokuGame = (() => {
    const BOARD_SIZE = 30;
    const WIN_LENGTH = 5;

    let board = [];
    let currentPlayer = 'X';
    let gameOver = false;
    let gameMode = 'ai';
    let difficulty = 'medium';
    let moveCount = 0;
    let moveHistory = [];
    let gameStartTime = 0;
    let lastMoveTime = 0;
    let gameId = null;

    // Event listeners
    const listeners = {};

    function on(event, cb) {
        if (!listeners[event]) listeners[event] = [];
        listeners[event].push(cb);
    }

    function emit(event, data) {
        if (listeners[event]) {
            listeners[event].forEach(cb => cb(data));
        }
    }

    function init() {
        board = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(null));
        currentPlayer = 'X';
        gameOver = false;
        moveCount = 0;
        moveHistory = [];
        gameStartTime = Date.now();
        lastMoveTime = Date.now();
        gameId = null;
        emit('init', { boardSize: BOARD_SIZE });
    }

    function makeMove(row, col) {
        if (gameOver || board[row][col] || row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
            return false;
        }

        const now = Date.now();
        const moveTimeMs = now - lastMoveTime;
        lastMoveTime = now;

        board[row][col] = currentPlayer;
        moveCount++;

        // Determine move type for style analysis
        const moveInfo = analyzeMoveType(row, col, currentPlayer);

        moveHistory.push({
            player: currentPlayer,
            row, col,
            moveNumber: moveCount,
            moveTimeMs,
            isOffensive: moveInfo.isOffensive,
            isBlocking: moveInfo.isBlocking
        });

        emit('moveMade', {
            row, col,
            player: currentPlayer,
            moveCount,
            moveInfo
        });

        // Check winner
        const winLine = checkWinner(row, col);
        if (winLine) {
            gameOver = true;
            emit('gameOver', {
                winner: currentPlayer,
                winLine,
                totalMoves: moveCount,
                duration: Math.floor((Date.now() - gameStartTime) / 1000)
            });
            return true;
        }

        // Check draw
        if (moveCount === BOARD_SIZE * BOARD_SIZE) {
            gameOver = true;
            emit('gameOver', {
                winner: 'draw',
                winLine: null,
                totalMoves: moveCount,
                duration: Math.floor((Date.now() - gameStartTime) / 1000)
            });
            return true;
        }

        // Switch player
        currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
        emit('turnChanged', { currentPlayer });

        return true;
    }

    function analyzeMoveType(row, col, player) {
        const opponent = player === 'X' ? 'O' : 'X';
        let isOffensive = false;
        let isBlocking = false;

        // Check if this move extends own line
        const directions = [[0,1],[1,0],[1,1],[1,-1]];
        for (const [dr, dc] of directions) {
            let ownCount = 0;
            let oppCount = 0;

            for (let d = -1; d <= 1; d += 2) {
                for (let i = 1; i <= 4; i++) {
                    const r = row + dr * i * d;
                    const c = col + dc * i * d;
                    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
                        if (board[r][c] === player) ownCount++;
                        else if (board[r][c] === opponent) oppCount++;
                        else break;
                    }
                }
            }

            if (ownCount >= 1) isOffensive = true;
            if (oppCount >= 2) isBlocking = true;
        }

        return { isOffensive, isBlocking };
    }

    function checkWinner(row, col) {
        const directions = [[0,1], [1,0], [1,1], [1,-1]];
        const player = board[row][col];

        for (const [dr, dc] of directions) {
            let positions = [[row, col]];

            for (let i = 1; i < WIN_LENGTH; i++) {
                const r = row + dr * i;
                const c = col + dc * i;
                if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === player) {
                    positions.push([r, c]);
                } else break;
            }

            for (let i = 1; i < WIN_LENGTH; i++) {
                const r = row - dr * i;
                const c = col - dc * i;
                if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === player) {
                    positions.unshift([r, c]);
                } else break;
            }

            if (positions.length >= WIN_LENGTH) {
                return positions.slice(0, WIN_LENGTH);
            }
        }
        return null;
    }

    function getBoard() { return board; }
    function getBoardSize() { return BOARD_SIZE; }
    function getCurrentPlayer() { return currentPlayer; }
    function isGameOver() { return gameOver; }
    function getGameMode() { return gameMode; }
    function getDifficulty() { return difficulty; }
    function getMoveCount() { return moveCount; }
    function getMoveHistory() { return moveHistory; }
    function getGameStartTime() { return gameStartTime; }

    function setGameMode(mode) { gameMode = mode; }
    function setDifficulty(d) { difficulty = d; }
    function setGameId(id) { gameId = id; }
    function getGameId() { return gameId; }

    // Serialize board for worker
    function getBoardState() {
        return board.map(row => [...row]);
    }

    return {
        init, makeMove, on, emit,
        getBoard, getBoardSize, getCurrentPlayer,
        isGameOver, getGameMode, getDifficulty,
        getMoveCount, getMoveHistory, getBoardState,
        getGameStartTime, setGameMode, setDifficulty,
        setGameId, getGameId, checkWinner,
        BOARD_SIZE, WIN_LENGTH
    };
})();
