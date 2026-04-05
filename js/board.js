/* ═══════════════════════════════════════════════════
   Board — Rendering, Drag, Zoom, Cell Interaction
   ═══════════════════════════════════════════════════ */

const GomokuBoard = (() => {
    const DRAG_THRESHOLD = 5;
    const MIN_SCALE = 0.5;
    const MAX_SCALE = 3;

    let boardEl, wrapperEl, containerEl;
    let didDrag = false, isDragging = false, isPinching = false;
    let startX, startY;
    let translateX = 0, translateY = 0;
    let currentTranslateX = 0, currentTranslateY = 0;
    let scale = 1, currentScale = 1;
    let initialPinchDistance = 0;
    let onCellClick = null;

    function init(container, wrapper, board, cellClickHandler) {
        containerEl = container;
        wrapperEl = wrapper;
        boardEl = board;
        onCellClick = cellClickHandler;

        // Event listeners
        wrapperEl.addEventListener('mousedown', handleDragStart);
        wrapperEl.addEventListener('touchstart', handleDragStart, { passive: false });
        document.addEventListener('mousemove', handleDragMove);
        document.addEventListener('touchmove', handleDragMove, { passive: false });
        document.addEventListener('mouseup', handleDragEnd);
        document.addEventListener('touchend', handleDragEnd);
        containerEl.addEventListener('wheel', handleWheelZoom, { passive: false });
    }

    function render(boardSize) {
        boardEl.innerHTML = '';
        boardEl.style.gridTemplateColumns = `repeat(${boardSize}, var(--cell-size))`;

        for (let i = 0; i < boardSize; i++) {
            for (let j = 0; j < boardSize; j++) {
                const cell = document.createElement('button');
                cell.className = 'cell';
                cell.dataset.row = i;
                cell.dataset.col = j;
                cell.onclick = (e) => {
                    e.stopPropagation();
                    if (didDrag) { didDrag = false; return; }
                    if (onCellClick) onCellClick(i, j);
                };
                boardEl.appendChild(cell);
            }
        }

        setTimeout(() => centerBoard(), 100);
    }

    function placeSymbol(row, col, player) {
        const cell = document.querySelector(`[data-row="${row}"][data-col="${col}"]`);
        if (!cell) return;
        cell.textContent = player === 'X' ? '✖' : '◯';
        cell.classList.add(player.toLowerCase());
        cell.disabled = true;

        // Remove last-move from all cells
        document.querySelectorAll('.cell.last-move').forEach(c => c.classList.remove('last-move'));
        cell.classList.add('last-move');
    }

    function highlightWin(positions) {
        positions.forEach(([r, c], i) => {
            setTimeout(() => {
                const cell = document.querySelector(`[data-row="${r}"][data-col="${c}"]`);
                if (cell) cell.classList.add('win');
            }, i * 80);
        });
    }

    function clearLastMove() {
        document.querySelectorAll('.cell.last-move').forEach(c => c.classList.remove('last-move'));
    }

    // ─── Drag & Zoom ────────────────────────────────

    function applyTransform() {
        wrapperEl.style.transform = `translate(${currentTranslateX}px, ${currentTranslateY}px) scale(${currentScale})`;
    }

    function centerBoard() {
        const rect = containerEl.getBoundingClientRect();
        const cellSize = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--cell-size')) || 32;
        const gap = 0;
        const padding = 16;
        const bs = GomokuGame.getBoardSize();
        const boardWidth = bs * cellSize + (bs - 1) * gap + padding * 2;
        const boardHeight = boardWidth;

        translateX = (rect.width - boardWidth) / 2;
        translateY = (rect.height - boardHeight) / 2;
        scale = 1;
        currentTranslateX = translateX;
        currentTranslateY = translateY;
        currentScale = scale;
        applyTransform();
    }

    function getPinchDistance(touches) {
        const dx = touches[0].clientX - touches[1].clientX;
        const dy = touches[0].clientY - touches[1].clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function handleDragStart(e) {
        if (e.touches && e.touches.length === 2) {
            e.preventDefault();
            isPinching = true;
            isDragging = false;
            initialPinchDistance = getPinchDistance(e.touches);
            scale = currentScale;
        } else {
            isDragging = true;
            isPinching = false;
            wrapperEl.classList.add('dragging');
            const touch = e.touches ? e.touches[0] : e;
            startX = touch.clientX;
            startY = touch.clientY;
        }
        didDrag = false;
    }

    function handleDragMove(e) {
        if (isPinching) {
            if (!e.touches || e.touches.length !== 2) return;
            e.preventDefault();
            didDrag = true;
            const newDist = getPinchDistance(e.touches);
            const ratio = newDist / initialPinchDistance;
            currentScale = Math.min(Math.max(scale * ratio, MIN_SCALE), MAX_SCALE);

            const rect = containerEl.getBoundingClientRect();
            const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
            const my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
            currentTranslateX = mx - ((mx - translateX) / scale) * currentScale;
            currentTranslateY = my - ((my - translateY) / scale) * currentScale;
        } else if (isDragging) {
            const touch = e.touches ? e.touches[0] : e;
            const dx = Math.abs(touch.clientX - startX);
            const dy = Math.abs(touch.clientY - startY);

            if (!didDrag) {
                if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) didDrag = true;
                else return;
            }
            if (e.cancelable) e.preventDefault();

            currentTranslateX = translateX + (touch.clientX - startX);
            currentTranslateY = translateY + (touch.clientY - startY);
        } else return;

        applyTransform();
    }

    function handleDragEnd(e) {
        if (isPinching) {
            if (!e.touches || e.touches.length < 2) {
                isPinching = false;
                scale = currentScale;
                translateX = currentTranslateX;
                translateY = currentTranslateY;
            }
        } else if (isDragging) {
            isDragging = false;
            wrapperEl.classList.remove('dragging');
            translateX = currentTranslateX;
            translateY = currentTranslateY;
        }
    }

    function handleWheelZoom(e) {
        e.preventDefault();
        didDrag = true;
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        currentScale = Math.min(Math.max(scale + delta, MIN_SCALE), MAX_SCALE);

        const rect = containerEl.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        currentTranslateX = mx - ((mx - translateX) / scale) * currentScale;
        currentTranslateY = my - ((my - translateY) / scale) * currentScale;

        scale = currentScale;
        translateX = currentTranslateX;
        translateY = currentTranslateY;
        applyTransform();
    }

    return {
        init, render, placeSymbol, highlightWin, clearLastMove, centerBoard
    };
})();
