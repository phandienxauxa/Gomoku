/* ═══════════════════════════════════════════════════
   Player Style Analyzer
   Real-time analysis of player's strategic tendencies
   ═══════════════════════════════════════════════════ */

const StyleAnalyzer = (() => {
    const BOARD_SIZE = 30;

    let metrics = {
        totalMoves: 0,
        offensiveMoves: 0,
        defensiveMoves: 0,
        neutralMoves: 0,
        blockingMoves: 0,
        centerDistanceSum: 0,
        extensionMoves: 0,
        newLineMoves: 0,
        directionsUsed: new Set(),
        avgMoveTimeMs: 0,
        moveTimesSum: 0,
        moveTimes: []
    };

    let currentStyle = 'flexible';
    let styleHistory = [];

    function reset() {
        metrics = {
            totalMoves: 0,
            offensiveMoves: 0,
            defensiveMoves: 0,
            neutralMoves: 0,
            blockingMoves: 0,
            centerDistanceSum: 0,
            extensionMoves: 0,
            newLineMoves: 0,
            directionsUsed: new Set(),
            avgMoveTimeMs: 0,
            moveTimesSum: 0,
            moveTimes: []
        };
        currentStyle = 'flexible';
    }

    function trackMove(moveData, board) {
        if (moveData.player !== 'X') return; // Only track human player

        const { row, col, moveInfo, moveTimeMs } = moveData;
        const center = Math.floor(BOARD_SIZE / 2);

        metrics.totalMoves++;

        // Track offensive vs defensive
        if (moveInfo.isOffensive && !moveInfo.isBlocking) {
            metrics.offensiveMoves++;
        } else if (moveInfo.isBlocking && !moveInfo.isOffensive) {
            metrics.defensiveMoves++;
        } else if (moveInfo.isBlocking) {
            metrics.blockingMoves++;
        } else {
            metrics.neutralMoves++;
        }

        // Center control (distance from center, normalized)
        const dist = Math.sqrt(Math.pow(row - center, 2) + Math.pow(col - center, 2));
        metrics.centerDistanceSum += dist;

        // Direction diversity
        const directions = [[0,1,'H'],[1,0,'V'],[1,1,'D1'],[1,-1,'D2']];
        for (const [dr, dc, name] of directions) {
            for (let d = -1; d <= 1; d += 2) {
                const r = row + dr * d;
                const c = col + dc * d;
                if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r]?.[c] === 'X') {
                    metrics.directionsUsed.add(name);
                }
            }
        }

        // Check if extending existing line or creating new one
        let extending = false;
        for (const [dr, dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
            for (let d = -1; d <= 1; d += 2) {
                const r = row + dr * d;
                const c = col + dc * d;
                if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r]?.[c] === 'X') {
                    extending = true;
                    break;
                }
            }
            if (extending) break;
        }
        if (extending) metrics.extensionMoves++;
        else metrics.newLineMoves++;

        // Move timing
        if (moveTimeMs && moveTimeMs > 0) {
            metrics.moveTimesSum += moveTimeMs;
            metrics.moveTimes.push(moveTimeMs);
        }

        // Classify after each move
        classify();
    }

    function classify() {
        if (metrics.totalMoves < 3) {
            currentStyle = 'flexible';
            return;
        }

        const center = Math.floor(BOARD_SIZE / 2);
        const maxDist = Math.sqrt(2) * center;

        // Calculate normalized metrics (0-1 range)
        const aggression = metrics.totalMoves > 0
            ? (metrics.offensiveMoves + metrics.neutralMoves * 0.3) / metrics.totalMoves
            : 0.5;

        const centerControl = metrics.totalMoves > 0
            ? 1 - (metrics.centerDistanceSum / metrics.totalMoves) / maxDist
            : 0.5;

        const extensionRate = (metrics.extensionMoves + metrics.newLineMoves) > 0
            ? metrics.extensionMoves / (metrics.extensionMoves + metrics.newLineMoves)
            : 0.5;

        const blockingRate = metrics.totalMoves > 0
            ? (metrics.blockingMoves + metrics.defensiveMoves) / metrics.totalMoves
            : 0.3;

        const diversity = metrics.directionsUsed.size / 4;

        // Style classification using quadrant system
        // X-axis: aggression (0=defensive, 1=aggressive)
        // Y-axis: focus (0=spread, 1=focused)
        const focus = extensionRate; // High extension = focused

        if (aggression > 0.55 && focus > 0.55) {
            currentStyle = 'rusher';    // ⚔️ Aggressive + Focused
        } else if (aggression <= 0.45 && focus > 0.55) {
            currentStyle = 'fortress';  // 🏰 Defensive + Focused
        } else if (aggression > 0.55 && focus <= 0.45) {
            currentStyle = 'sniper';    // 🎯 Aggressive + Spread
        } else {
            currentStyle = 'flexible';  // 🌊 Balanced
        }

        styleHistory.push(currentStyle);
    }

    function getProfile() {
        const center = Math.floor(BOARD_SIZE / 2);
        const maxDist = Math.sqrt(2) * center;

        return {
            style: currentStyle,
            aggression: metrics.totalMoves > 0
                ? Math.round((metrics.offensiveMoves / metrics.totalMoves) * 100) / 100
                : 0.5,
            centerControl: metrics.totalMoves > 0
                ? Math.round((1 - (metrics.centerDistanceSum / metrics.totalMoves) / maxDist) * 100) / 100
                : 0.5,
            extensionRate: (metrics.extensionMoves + metrics.newLineMoves) > 0
                ? Math.round((metrics.extensionMoves / (metrics.extensionMoves + metrics.newLineMoves)) * 100) / 100
                : 0.5,
            blockingRate: metrics.totalMoves > 0
                ? Math.round(((metrics.blockingMoves + metrics.defensiveMoves) / metrics.totalMoves) * 100) / 100
                : 0.3,
            diversity: Math.round((metrics.directionsUsed.size / 4) * 100) / 100,
            avgMoveTime: metrics.moveTimes.length > 0
                ? Math.round(metrics.moveTimesSum / metrics.moveTimes.length)
                : 0,
            totalMoves: metrics.totalMoves
        };
    }

    function getStyleInfo(style) {
        const styles = {
            rusher: {
                name: 'Rusher',
                icon: '',
                description: 'Tấn công mạnh, thẳng tiến',
                color: '#b91c1c'
            },
            fortress: {
                name: 'Fortress',
                icon: '',
                description: 'Phòng thủ chắc, chặn nhiều',
                color: '#1d4ed8'
            },
            flexible: {
                name: 'Flexible',
                icon: '',
                description: 'Linh hoạt, cân bằng',
                color: '#15803d'
            },
            sniper: {
                name: 'Sniper',
                icon: '',
                description: 'Đa hướng, bất ngờ',
                color: '#b45309'
            }
        };
        return styles[style] || styles.flexible;
    }

    function getMetricsForBackend() {
        const profile = getProfile();
        return {
            aggression: profile.aggression,
            centerControl: profile.centerControl,
            extensionRate: profile.extensionRate,
            blockingRate: profile.blockingRate,
            dominantStyle: currentStyle
        };
    }

    function getCurrentStyle() { return currentStyle; }
    function getStyleHistory() { return styleHistory; }

    return {
        reset, trackMove, classify,
        getProfile, getStyleInfo, getCurrentStyle,
        getStyleHistory, getMetricsForBackend
    };
})();
