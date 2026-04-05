/* ═══════════════════════════════════════════════════
   AI Strategy — Difficulty Configs & Adaptive Weights
   ═══════════════════════════════════════════════════ */

const AIStrategy = (() => {

    // Base difficulty configurations
    const DIFFICULTY_CONFIGS = {
        easy: {
            depth: 2,
            maxCandidates: 8,
            randomMistakeRate: 0.20,
            useAdaptation: false,
            usePatterns: false,
            label: 'Dễ',
            icon: '🟢'
        },
        medium: {
            depth: 4,
            maxCandidates: 12,
            randomMistakeRate: 0.05,
            useAdaptation: false,
            usePatterns: false,
            label: 'Trung bình',
            icon: '🔵'
        },
        hard: {
            depth: 5,
            maxCandidates: 15,
            randomMistakeRate: 0,
            useAdaptation: true,
            usePatterns: false,
            label: 'Khó',
            icon: '🟠'
        },
        expert: {
            depth: 6,
            maxCandidates: 20,
            randomMistakeRate: 0,
            useAdaptation: true,
            usePatterns: true,
            label: 'Chuyên gia',
            icon: '🔴'
        }
    };

    // Counter-strategy weight adjustments based on player style
    const COUNTER_STRATEGIES = {
        rusher: {
            name: 'Anti-Rusher',
            description: 'Tăng phòng thủ, phản công',
            weights: {
                defense: 1.8,
                offense: 0.9,
                blocking: 1.5,
                centerBonus: 1.2,
                doubleThreat: 1.0,
                compactness: 1.0
            }
        },
        fortress: {
            name: 'Anti-Fortress',
            description: 'Tạo nhiều mối đe dọa song song',
            weights: {
                defense: 0.8,
                offense: 1.6,
                blocking: 0.7,
                centerBonus: 0.8,
                doubleThreat: 2.0,
                compactness: 0.7
            }
        },
        flexible: {
            name: 'Balanced Counter',
            description: 'Chơi positional, chiếm trung tâm',
            weights: {
                defense: 1.2,
                offense: 1.2,
                blocking: 1.0,
                centerBonus: 1.5,
                doubleThreat: 1.3,
                compactness: 1.2
            }
        },
        sniper: {
            name: 'Anti-Sniper',
            description: 'Chặn fork, giữ compact',
            weights: {
                defense: 1.4,
                offense: 1.0,
                blocking: 1.3,
                centerBonus: 1.0,
                doubleThreat: 0.8,
                compactness: 1.5
            }
        }
    };

    // Default balanced weights
    const DEFAULT_WEIGHTS = {
        defense: 1.0,
        offense: 1.0,
        blocking: 1.0,
        centerBonus: 1.0,
        doubleThreat: 1.0,
        compactness: 1.0
    };

    function getConfig(difficulty) {
        return { ...DIFFICULTY_CONFIGS[difficulty] } || { ...DIFFICULTY_CONFIGS.medium };
    }

    function getCounterWeights(playerStyle) {
        const strategy = COUNTER_STRATEGIES[playerStyle];
        return strategy ? { ...strategy.weights } : { ...DEFAULT_WEIGHTS };
    }

    function getCounterInfo(playerStyle) {
        return COUNTER_STRATEGIES[playerStyle] || COUNTER_STRATEGIES.flexible;
    }

    function buildWorkerConfig(difficulty, playerStyle, learnedPatterns) {
        const config = getConfig(difficulty);
        const weights = config.useAdaptation ? getCounterWeights(playerStyle) : { ...DEFAULT_WEIGHTS };

        return {
            depth: config.depth,
            maxCandidates: config.maxCandidates,
            randomMistakeRate: config.randomMistakeRate,
            usePatterns: config.usePatterns,
            weights,
            learnedPatterns: config.usePatterns ? learnedPatterns : [],
            playerStyle: config.useAdaptation ? playerStyle : 'flexible'
        };
    }

    function getReasoningText(difficulty, playerStyle, moveScore) {
        const config = getConfig(difficulty);
        const counter = getCounterInfo(playerStyle);

        let reasoning = '';

        if (config.useAdaptation) {
            reasoning += `Chiến thuật: <strong>${counter.name}</strong> — ${counter.description}. `;
        }

        if (moveScore > 50000) {
            reasoning += 'Phát hiện nước đi chiến thắng!';
        } else if (moveScore > 5000) {
            reasoning += 'Tạo mối đe dọa mạnh.';
        } else if (moveScore > 1000) {
            reasoning += 'Xây dựng vị thế chiến lược.';
        } else if (moveScore < -5000) {
            reasoning += 'Chặn mối đe dọa nguy hiểm!';
        } else {
            reasoning += 'Phát triển thế trận.';
        }

        return reasoning;
    }

    return {
        DIFFICULTY_CONFIGS,
        getConfig, getCounterWeights, getCounterInfo,
        buildWorkerConfig, getReasoningText
    };
})();
