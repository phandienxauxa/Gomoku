/* ═══════════════════════════════════════════════════
   AI Worker — Enhanced Minimax with Zobrist Hashing,
   Pattern Evaluation, and Adaptive Strategy
   Runs in a Web Worker (non-blocking)
   ═══════════════════════════════════════════════════ */

const BOARD_SIZE = 30;
const WIN_LENGTH = 5;

// ─── Zobrist Hashing ────────────────────────────────
const zobristTable = [];
let zobristInit = false;

function initZobrist() {
    if (zobristInit) return;
    for (let i = 0; i < BOARD_SIZE; i++) {
        zobristTable[i] = [];
        for (let j = 0; j < BOARD_SIZE; j++) {
            zobristTable[i][j] = {
                X: Math.floor(Math.random() * 2147483647) ^ (Math.floor(Math.random() * 2147483647) << 16),
                O: Math.floor(Math.random() * 2147483647) ^ (Math.floor(Math.random() * 2147483647) << 16)
            };
        }
    }
    zobristInit = true;
}

// ─── Transposition Table ────────────────────────────
const TT_EXACT = 0, TT_LOWER = 1, TT_UPPER = 2;
let transTable = new Map();
const TT_MAX_SIZE = 500000;

function ttLookup(hash, depth, alpha, beta) {
    const entry = transTable.get(hash);
    if (!entry || entry.depth < depth) return null;
    if (entry.flag === TT_EXACT) return entry.score;
    if (entry.flag === TT_LOWER && entry.score >= beta) return entry.score;
    if (entry.flag === TT_UPPER && entry.score <= alpha) return entry.score;
    return null;
}

function ttStore(hash, depth, score, flag) {
    if (transTable.size > TT_MAX_SIZE) {
        transTable.clear();
    }
    transTable.set(hash, { depth, score, flag });
}

// ─── Pattern Scores ─────────────────────────────────
const SCORE = {
    FIVE:           1000000,
    OPEN_FOUR:      100000,
    CLOSED_FOUR:    15000,
    DOUBLE_THREE:   80000,
    OPEN_THREE:     8000,
    CLOSED_THREE:   800,
    OPEN_TWO:       500,
    CLOSED_TWO:     50,
    CENTER_BONUS:   15,
    PROXIMITY_BONUS: 5
};

// ─── Main Message Handler ───────────────────────────
self.onmessage = function(e) {
    const { type, board, config } = e.data;
    initZobrist();

    if (type === 'findMove') {
        transTable.clear();
        const result = findBestMove(board, config);
        self.postMessage({ type: 'moveResult', ...result });
    }
};

// ─── Find Best Move ─────────────────────────────────
function findBestMove(board, config) {
    const startTime = performance.now();
    const { depth, maxCandidates, randomMistakeRate, weights, playerStyle } = config;

    // Immediate win check
    const winMove = findWinningMove(board, 'O');
    if (winMove) {
        const heatmap = generateHeatmap(board, weights);
        return {
            move: winMove,
            score: SCORE.FIVE,
            heatmapData: heatmap,
            reasoning: 'win',
            thinkTime: performance.now() - startTime
        };
    }

    // Immediate block check
    const blockMove = findWinningMove(board, 'X');
    if (blockMove) {
        const heatmap = generateHeatmap(board, weights);
        return {
            move: blockMove,
            score: -SCORE.FIVE,
            heatmapData: heatmap,
            reasoning: 'block',
            thinkTime: performance.now() - startTime
        };
    }

    // Check for double-threat creation or blocking
    const doubleThreatMove = findDoubleThreatMove(board, 'O', weights);
    if (doubleThreatMove) {
        const heatmap = generateHeatmap(board, weights);
        return {
            move: doubleThreatMove,
            score: SCORE.DOUBLE_THREE,
            heatmapData: heatmap,
            reasoning: 'double_threat',
            thinkTime: performance.now() - startTime
        };
    }

    const blockDoubleThreat = findDoubleThreatMove(board, 'X', weights);
    if (blockDoubleThreat) {
        const heatmap = generateHeatmap(board, weights);
        return {
            move: blockDoubleThreat,
            score: -SCORE.DOUBLE_THREE,
            heatmapData: heatmap,
            reasoning: 'block_double',
            thinkTime: performance.now() - startTime
        };
    }

    // Get candidate moves
    let moves = getSmartMoves(board, maxCandidates, weights);

    if (moves.length === 0) {
        const center = Math.floor(BOARD_SIZE / 2);
        return {
            move: [center, center],
            score: 0,
            heatmapData: {},
            reasoning: 'opening',
            thinkTime: performance.now() - startTime
        };
    }

    // Minimax search
    let bestScore = -Infinity;
    let bestMove = moves[0];
    let hash = computeHash(board);

    for (const move of moves) {
        board[move[0]][move[1]] = 'O';
        const newHash = hash ^ zobristTable[move[0]][move[1]].O;
        const score = minimax(board, depth - 1, -Infinity, Infinity, false, newHash, weights);
        board[move[0]][move[1]] = null;

        if (score > bestScore) {
            bestScore = score;
            bestMove = move;
        }
    }

    // Random mistake for easy mode
    if (randomMistakeRate > 0 && Math.random() < randomMistakeRate && moves.length > 1) {
        const randomIndex = 1 + Math.floor(Math.random() * Math.min(3, moves.length - 1));
        bestMove = moves[Math.min(randomIndex, moves.length - 1)];
        bestScore *= 0.7;
    }

    const heatmap = generateHeatmap(board, weights);

    return {
        move: bestMove,
        score: bestScore,
        heatmapData: heatmap,
        reasoning: bestScore > SCORE.OPEN_FOUR ? 'winning' :
                   bestScore > SCORE.OPEN_THREE ? 'strong_threat' :
                   bestScore > 0 ? 'positional' :
                   bestScore < -SCORE.OPEN_THREE ? 'defensive' : 'balanced',
        thinkTime: performance.now() - startTime
    };
}

// ─── Minimax with Alpha-Beta + Transposition Table ──
function minimax(board, depth, alpha, beta, isMaximizing, hash, weights) {
    // Transposition table lookup
    const ttResult = ttLookup(hash, depth, alpha, beta);
    if (ttResult !== null) return ttResult;

    if (depth === 0) {
        const score = evaluateBoard(board, weights);
        ttStore(hash, depth, score, TT_EXACT);
        return score;
    }

    const moves = getSmartMoves(board, 12, weights);
    if (moves.length === 0) {
        const score = evaluateBoard(board, weights);
        ttStore(hash, depth, score, TT_EXACT);
        return score;
    }

    let bestScore;
    let flag;

    if (isMaximizing) {
        bestScore = -Infinity;
        flag = TT_UPPER;
        for (const move of moves) {
            board[move[0]][move[1]] = 'O';
            const newHash = hash ^ zobristTable[move[0]][move[1]].O;

            // Quick win check
            if (checkWinAt(board, move[0], move[1], 'O')) {
                board[move[0]][move[1]] = null;
                ttStore(hash, depth, SCORE.FIVE, TT_EXACT);
                return SCORE.FIVE;
            }

            const score = minimax(board, depth - 1, alpha, beta, false, newHash, weights);
            board[move[0]][move[1]] = null;

            if (score > bestScore) {
                bestScore = score;
            }
            alpha = Math.max(alpha, score);
            if (beta <= alpha) {
                flag = TT_LOWER;
                break;
            }
        }
    } else {
        bestScore = Infinity;
        flag = TT_LOWER;
        for (const move of moves) {
            board[move[0]][move[1]] = 'X';
            const newHash = hash ^ zobristTable[move[0]][move[1]].X;

            if (checkWinAt(board, move[0], move[1], 'X')) {
                board[move[0]][move[1]] = null;
                ttStore(hash, depth, -SCORE.FIVE, TT_EXACT);
                return -SCORE.FIVE;
            }

            const score = minimax(board, depth - 1, alpha, beta, true, newHash, weights);
            board[move[0]][move[1]] = null;

            if (score < bestScore) {
                bestScore = score;
            }
            beta = Math.min(beta, score);
            if (beta <= alpha) {
                flag = TT_UPPER;
                break;
            }
        }
    }

    if (bestScore <= alpha) flag = TT_UPPER;
    else if (bestScore >= beta) flag = TT_LOWER;
    else flag = TT_EXACT;

    ttStore(hash, depth, bestScore, flag);
    return bestScore;
}

// ─── Board Evaluation ───────────────────────────────
function evaluateBoard(board, weights) {
    let score = 0;
    const center = Math.floor(BOARD_SIZE / 2);

    // Evaluate all lines on the board
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];

    for (let i = 0; i < BOARD_SIZE; i++) {
        for (let j = 0; j < BOARD_SIZE; j++) {
            if (board[i][j] === null) continue;

            const player = board[i][j];
            const isAI = player === 'O';
            let posScore = 0;

            for (const [dr, dc] of directions) {
                // Only count forward to avoid double-counting
                const lineScore = evaluateLine(board, i, j, dr, dc, player);
                posScore += lineScore;
            }

            // Center bonus
            const dist = Math.abs(i - center) + Math.abs(j - center);
            const centerScore = Math.max(0, (BOARD_SIZE - dist)) * SCORE.CENTER_BONUS;
            posScore += centerScore * (weights.centerBonus || 1);

            // Apply weights
            if (isAI) {
                score += posScore * (weights.offense || 1);
            } else {
                score -= posScore * (weights.defense || 1);
            }
        }
    }

    return score;
}

function evaluateLine(board, row, col, dr, dc, player) {
    let count = 1;
    let openEnds = 0;
    let blocked = 0;

    // Forward direction
    let forwardOpen = false;
    for (let i = 1; i < WIN_LENGTH; i++) {
        const r = row + dr * i;
        const c = col + dc * i;
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
            if (board[r][c] === player) count++;
            else if (board[r][c] === null) { openEnds++; forwardOpen = true; break; }
            else { blocked++; break; }
        } else { blocked++; break; }
    }

    // Backward direction
    for (let i = 1; i < WIN_LENGTH; i++) {
        const r = row - dr * i;
        const c = col - dc * i;
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
            if (board[r][c] === player) count++;
            else if (board[r][c] === null) { openEnds++; break; }
            else { blocked++; break; }
        } else { blocked++; break; }
    }

    // Score based on pattern
    if (count >= 5) return SCORE.FIVE;

    if (count === 4) {
        if (openEnds === 2) return SCORE.OPEN_FOUR;
        if (openEnds === 1) return SCORE.CLOSED_FOUR;
    }

    if (count === 3) {
        if (openEnds === 2) return SCORE.OPEN_THREE;
        if (openEnds === 1) return SCORE.CLOSED_THREE;
    }

    if (count === 2) {
        if (openEnds === 2) return SCORE.OPEN_TWO;
        if (openEnds === 1) return SCORE.CLOSED_TWO;
    }

    return 0;
}

// ─── Double Threat Detection ────────────────────────
function findDoubleThreatMove(board, player, weights) {
    const candidates = getSmartMoves(board, 20, weights);

    for (const [row, col] of candidates) {
        board[row][col] = player;

        let threatCount = 0;
        const directions = [[0,1],[1,0],[1,1],[1,-1]];

        for (const [dr, dc] of directions) {
            const ls = evaluateLine(board, row, col, dr, dc, player);
            if (ls >= SCORE.OPEN_THREE) {
                threatCount++;
            }
        }

        board[row][col] = null;

        if (threatCount >= 2) {
            return [row, col];
        }
    }

    return null;
}

// ─── Winning Move Finder ────────────────────────────
function findWinningMove(board, player) {
    for (let i = 0; i < BOARD_SIZE; i++) {
        for (let j = 0; j < BOARD_SIZE; j++) {
            if (board[i][j] === null) {
                // Quick check: any adjacent piece?
                if (!hasNeighbor(board, i, j, 1)) continue;

                board[i][j] = player;
                if (checkWinAt(board, i, j, player)) {
                    board[i][j] = null;
                    return [i, j];
                }
                board[i][j] = null;
            }
        }
    }
    return null;
}

function checkWinAt(board, row, col, player) {
    const directions = [[0,1],[1,0],[1,1],[1,-1]];
    for (const [dr, dc] of directions) {
        let count = 1;
        for (let i = 1; i < WIN_LENGTH; i++) {
            const r = row + dr * i, c = col + dc * i;
            if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === player) count++;
            else break;
        }
        for (let i = 1; i < WIN_LENGTH; i++) {
            const r = row - dr * i, c = col - dc * i;
            if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === player) count++;
            else break;
        }
        if (count >= WIN_LENGTH) return true;
    }
    return false;
}

// ─── Smart Move Generation ──────────────────────────
function getSmartMoves(board, maxCandidates, weights) {
    let hasPiece = false;
    for (let i = 0; i < BOARD_SIZE && !hasPiece; i++) {
        for (let j = 0; j < BOARD_SIZE && !hasPiece; j++) {
            if (board[i][j]) hasPiece = true;
        }
    }

    if (!hasPiece) {
        const c = Math.floor(BOARD_SIZE / 2);
        return [[c, c]];
    }

    const movesSet = new Set();
    const range = 2;

    for (let i = 0; i < BOARD_SIZE; i++) {
        for (let j = 0; j < BOARD_SIZE; j++) {
            if (board[i][j]) {
                for (let di = -range; di <= range; di++) {
                    for (let dj = -range; dj <= range; dj++) {
                        const ni = i + di, nj = j + dj;
                        if (ni >= 0 && ni < BOARD_SIZE && nj >= 0 && nj < BOARD_SIZE && !board[ni][nj]) {
                            movesSet.add(`${ni},${nj}`);
                        }
                    }
                }
            }
        }
    }

    const moves = Array.from(movesSet).map(m => m.split(',').map(Number));

    // Score and sort moves
    moves.sort((a, b) => {
        const scoreA = quickEval(board, a[0], a[1], weights);
        const scoreB = quickEval(board, b[0], b[1], weights);
        return scoreB - scoreA;
    });

    return moves.slice(0, maxCandidates);
}

function quickEval(board, row, col, weights) {
    let score = 0;
    const center = Math.floor(BOARD_SIZE / 2);
    const directions = [[0,1],[1,0],[1,1],[1,-1]];

    // Try as AI move
    board[row][col] = 'O';
    for (const [dr, dc] of directions) {
        score += evaluateLine(board, row, col, dr, dc, 'O') * (weights.offense || 1);
    }
    board[row][col] = null;

    // Try as player move (blocking value)
    board[row][col] = 'X';
    for (const [dr, dc] of directions) {
        score += evaluateLine(board, row, col, dr, dc, 'X') * (weights.defense || 1) * (weights.blocking || 1);
    }
    board[row][col] = null;

    // Center bonus
    const dist = Math.abs(row - center) + Math.abs(col - center);
    score += Math.max(0, BOARD_SIZE - dist) * SCORE.CENTER_BONUS * (weights.centerBonus || 1);

    // Proximity bonus (closer to existing pieces = better)
    let minDist = Infinity;
    for (let di = -2; di <= 2; di++) {
        for (let dj = -2; dj <= 2; dj++) {
            const ni = row + di, nj = col + dj;
            if (ni >= 0 && ni < BOARD_SIZE && nj >= 0 && nj < BOARD_SIZE && board[ni][nj]) {
                const d = Math.abs(di) + Math.abs(dj);
                minDist = Math.min(minDist, d);
            }
        }
    }
    if (minDist < Infinity) {
        score += (5 - minDist) * SCORE.PROXIMITY_BONUS;
    }

    return score;
}

function hasNeighbor(board, row, col, range) {
    for (let di = -range; di <= range; di++) {
        for (let dj = -range; dj <= range; dj++) {
            if (di === 0 && dj === 0) continue;
            const ni = row + di, nj = col + dj;
            if (ni >= 0 && ni < BOARD_SIZE && nj >= 0 && nj < BOARD_SIZE && board[ni][nj]) {
                return true;
            }
        }
    }
    return false;
}

// ─── Heatmap Generation ─────────────────────────────
function generateHeatmap(board, weights) {
    const heatmap = {};
    const candidates = getSmartMoves(board, 30, weights);

    if (candidates.length === 0) return heatmap;

    let maxScore = 0;

    for (const [row, col] of candidates) {
        const score = quickEval(board, row, col, weights);
        const key = `${row},${col}`;
        heatmap[key] = score;
        maxScore = Math.max(maxScore, Math.abs(score));
    }

    // Normalize scores to 0-1
    if (maxScore > 0) {
        for (const key in heatmap) {
            heatmap[key] = heatmap[key] / maxScore;
        }
    }

    return heatmap;
}

// ─── Hash Computation ───────────────────────────────
function computeHash(board) {
    let hash = 0;
    for (let i = 0; i < BOARD_SIZE; i++) {
        for (let j = 0; j < BOARD_SIZE; j++) {
            if (board[i][j]) {
                hash ^= zobristTable[i][j][board[i][j]];
            }
        }
    }
    return hash;
}
