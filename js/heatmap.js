/* ═══════════════════════════════════════════════════
   Heatmap — Canvas-based AI Analysis Visualization
   ═══════════════════════════════════════════════════ */

const Heatmap = (() => {
    let canvas, ctx;
    let visible = false;
    let currentData = {};

    function init(boardEl) {
        canvas = document.createElement('canvas');
        canvas.className = 'heatmap-canvas';
        boardEl.parentElement.insertBefore(canvas, boardEl.nextSibling);
        ctx = canvas.getContext('2d');
        resize();
    }

    function resize() {
        if (!canvas) return;
        const boardEl = document.getElementById('board');
        if (!boardEl) return;

        const bs = GomokuGame.getBoardSize();
        const cellSize = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--cell-size')) || 32;
        const gap = 1;
        const padding = 14;

        const totalSize = bs * cellSize + (bs - 1) * gap + padding * 2;
        canvas.width = totalSize;
        canvas.height = totalSize;
        canvas.style.width = totalSize + 'px';
        canvas.style.height = totalSize + 'px';

        if (visible && Object.keys(currentData).length > 0) {
            render(currentData);
        }
    }

    function toggle() {
        visible = !visible;
        if (visible) {
            canvas.classList.add('visible');
            if (Object.keys(currentData).length > 0) {
                render(currentData);
            }
        } else {
            canvas.classList.remove('visible');
        }
        return visible;
    }

    function isVisible() {
        return visible;
    }

    function update(heatmapData) {
        currentData = heatmapData || {};
        if (visible) {
            render(currentData);
        }
    }

    function clear() {
        currentData = {};
        if (ctx && canvas) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    function render(data) {
        if (!ctx || !canvas) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const cellSize = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--cell-size')) || 32;
        const gap = 1;
        const padding = 14;

        for (const key in data) {
            const [row, col] = key.split(',').map(Number);
            const score = data[key]; // Normalized 0-1

            if (score <= 0.05) continue;

            const x = padding + col * (cellSize + gap) + cellSize / 2;
            const y = padding + row * (cellSize + gap) + cellSize / 2;
            const radius = (cellSize / 2 - 2) * Math.max(0.3, score);

            // Color based on score intensity
            const color = getHeatColor(score);

            // Radial gradient for glow effect
            const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
            gradient.addColorStop(0, color.replace(')', `, ${0.6 * score})`).replace('rgb', 'rgba'));
            gradient.addColorStop(0.6, color.replace(')', `, ${0.3 * score})`).replace('rgb', 'rgba'));
            gradient.addColorStop(1, color.replace(')', ', 0)').replace('rgb', 'rgba'));

            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fillStyle = gradient;
            ctx.fill();

            // Score indicator for top moves
            if (score > 0.7) {
                ctx.beginPath();
                ctx.arc(x, y, 3, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(255, 255, 255, ${score * 0.8})`;
                ctx.fill();
            }
        }
    }

    function getHeatColor(score) {
        // Red (hot/important) -> Yellow (medium) -> Cyan (cool/low)
        if (score > 0.66) {
            // Red to yellow
            const t = (score - 0.66) / 0.34;
            const r = 239;
            const g = Math.round(68 + (180 - 68) * (1 - t));
            const b = Math.round(68 * (1 - t));
            return `rgb(${r}, ${g}, ${b})`;
        } else if (score > 0.33) {
            // Yellow to cyan
            const t = (score - 0.33) / 0.33;
            const r = Math.round(245 * t);
            const g = Math.round(158 + (229 - 158) * (1 - t));
            const b = Math.round(11 + (204 - 11) * (1 - t));
            return `rgb(${r}, ${g}, ${b})`;
        } else {
            // Dim cyan
            return `rgb(0, ${Math.round(229 * score / 0.33)}, ${Math.round(204 * score / 0.33)})`;
        }
    }

    return {
        init, toggle, isVisible, update, clear, resize
    };
})();
