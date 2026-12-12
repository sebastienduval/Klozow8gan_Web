/**
 * Curated, high-contrast semi-transparent highlighter palette.
 * Each found word receives a distinct, pleasant color.
 */
const HIGHLIGHT_PALETTE = [
  { fill: 'rgba(99, 102, 241, 0.34)', solid: '#6366f1' }, // Indigo
  { fill: 'rgba(16, 185, 129, 0.34)', solid: '#10b981' }, // Emerald
  { fill: 'rgba(245, 158, 11, 0.36)', solid: '#f59e0b' }, // Amber
  { fill: 'rgba(236, 72, 153, 0.32)', solid: '#ec4899' }, // Pink
  { fill: 'rgba(14, 165, 233, 0.34)', solid: '#0ea5e9' }, // Sky
  { fill: 'rgba(168, 85, 247, 0.32)', solid: '#a855f7' }, // Purple
  { fill: 'rgba(249, 115, 22, 0.34)', solid: '#f97316' }, // Orange
  { fill: 'rgba(20, 184, 166, 0.34)', solid: '#14b8a6' }, // Teal
  { fill: 'rgba(239, 68, 68, 0.30)',  solid: '#ef4444' }, // Coral Red
  { fill: 'rgba(132, 204, 22, 0.36)', solid: '#84cc16' }  // Lime
];

const DIRECTIONS = [
  [0, 1],   // Right
  [1, 0],   // Down
  [1, 1],   // Down-Right
  [-1, 1],  // Up-Right
  [0, -1],  // Left
  [-1, 0],  // Up
  [-1, -1], // Up-Left
  [1, -1]   // Down-Left
];

/**
 * ============================================================================
 * INTERACTIVE GAME CONTROLLER & UI RENDERER
 * ============================================================================
 */
const WordSearchGame = {
  state: {
    title: 'Word Search',
    rows: 0,
    cols: 0,
    grid: [],
    placedWords: [],
    isDragging: false,
    dragStart: null,    // { r, c }
    dragCurrent: null,  // { r, c }
    dragCells: [],      // [{ r, c }, ...]
    colorIndex: 0
  },

  dom: {},

  async init() {
    this.cacheDOM();
    this.bindEvents();

    const params = new URLSearchParams(window.location.search);
    const jsonUrl = params.get('url');

    if (!jsonUrl) {
      this.showStatus(
        'Missing puzzle URL. Provide a ?url= parameter pointing to a valid word search JSON file (e.g., ?url=awaasak_word_search.json).',
        'warning'
      );
      return;
    }

    await this.loadPuzzleFromUrl(jsonUrl);
  },

  cacheDOM() {
    this.dom = {
      puzzleTitle: document.getElementById('puzzleTitle'),
      resetBtn: document.getElementById('resetBtn'),
      statusBanner: document.getElementById('statusBanner'),
      statusText: document.getElementById('statusText'),
      victoryBanner: document.getElementById('victoryBanner'),
      victoryText: document.getElementById('victoryText'),
      playAgainBtn: document.getElementById('playAgainBtn'),
      gameLayout: document.getElementById('gameLayout'),
      boardWrapper: document.getElementById('boardWrapper'),
      wordGrid: document.getElementById('wordGrid'),
      highlightLayer: document.getElementById('highlightLayer'),
      progressCounter: document.getElementById('progressCounter'),
      progressBarFill: document.getElementById('progressBarFill'),
      wordList: document.getElementById('wordList'),
      hintBtn: document.getElementById('hintBtn'),
      revealBtn: document.getElementById('revealBtn')
    };
  },

  bindEvents() {
    this.dom.resetBtn.addEventListener('click', () => this.resetPuzzle());
    this.dom.playAgainBtn.addEventListener('click', () => this.resetPuzzle());
    this.dom.hintBtn.addEventListener('click', () => this.triggerHint());
    this.dom.revealBtn.addEventListener('click', () => this.revealAllWords());

    // Pointer / Touch Drag Selection on the Board
    const wrapper = this.dom.boardWrapper;
    wrapper.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
    window.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    window.addEventListener('pointerup', () => this.handlePointerUp());
    window.addEventListener('pointercancel', () => this.handlePointerUp());
  },

  /**
   * Fetches and validates the JSON puzzle file matching the awaasak_word_search.json schema
   */
  async loadPuzzleFromUrl(url) {
    try {
      this.showStatus('Loading puzzle...', 'warning');
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} (${response.statusText})`);
      }

      const data = await response.json();
      this.validatePuzzleData(data);

      const rows = Array.isArray(data.size) ? Number(data.size[0]) : data.grid.length;
      const cols = Array.isArray(data.size) ? Number(data.size[1]) : data.grid[0].length;

      const normalizedGrid = data.grid.map((row) =>
        row.map((cell) => String(cell).trim().toUpperCase())
      );

      this.state.title = data.title ? String(data.title).trim() : 'Word Search';
      this.state.rows = rows;
      this.state.cols = cols;
      this.state.grid = normalizedGrid;
      this.state.placedWords = this.locateWordsInGrid(data.words, normalizedGrid, rows, cols);

      // Update page & header title
      document.title = `${this.state.title} — Word Search`;
      this.dom.puzzleTitle.textContent = this.state.title;

      // Reset interactive state and show board
      this.hideStatus();
      this.dom.resetBtn.disabled = false;
      this.dom.gameLayout.classList.remove('hidden');
      this.resetPuzzle();
    } catch (err) {
      this.dom.gameLayout.classList.add('hidden');
      this.dom.resetBtn.disabled = true;
      this.showStatus(`Failed to load puzzle from "${url}": ${err.message}`, 'error');
    }
  },

  /**
   * Validates expected JSON keys: { title, size: [rows, cols], words: [...], grid: [[...]] }
   */
  validatePuzzleData(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('JSON root must be an object.');
    }
    if (!Array.isArray(data.grid) || data.grid.length === 0 || !Array.isArray(data.grid[0])) {
      throw new Error('Missing or invalid "grid" 2D array.');
    }
    if (!Array.isArray(data.words) || data.words.length === 0) {
      throw new Error('Missing or empty "words" array.');
    }
    if (Array.isArray(data.size) && data.size.length === 2) {
      const [r, c] = data.size;
      if (data.grid.length !== r || data.grid.some((row) => !Array.isArray(row) || row.length !== c)) {
        throw new Error(`Grid dimensions do not match declared size [${r}, ${c}].`);
      }
    }
  },

  /**
   * Scans the provided grid across all 8 directions to find each word's coordinates
   * so Hint and Reveal All work seamlessly with external JSON grids.
   */
  locateWordsInGrid(rawWords, grid, rows, cols) {
    const entries = [];
    const seen = new Set();

    for (const raw of rawWords) {
      const word = String(raw).trim().toUpperCase();
      if (!word || seen.has(word)) continue;
      seen.add(word);

      let foundMatch = null;

      outer:
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (grid[r][c] !== word[0]) continue;

          for (const [dRow, dCol] of DIRECTIONS) {
            const endR = r + (word.length - 1) * dRow;
            const endC = c + (word.length - 1) * dCol;
            if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue;

            let matches = true;
            for (let i = 1; i < word.length; i++) {
              if (grid[r + i * dRow][c + i * dCol] !== word[i]) {
                matches = false;
                break;
              }
            }

            if (matches) {
              foundMatch = {
                start: { r, c },
                end: { r: endR, c: endC }
              };
              break outer;
            }
          }
        }
      }

      entries.push({
        word,
        defaultStart: foundMatch ? foundMatch.start : null,
        defaultEnd: foundMatch ? foundMatch.end : null,
        start: foundMatch ? foundMatch.start : null,
        end: foundMatch ? foundMatch.end : null,
        found: false,
        color: null
      });
    }

    return entries;
  },

  /**
   * Resets found status and highlights for the currently loaded puzzle
   */
  resetPuzzle() {
    this.state.isDragging = false;
    this.state.dragStart = null;
    this.state.dragCurrent = null;
    this.state.dragCells = [];
    this.state.colorIndex = 0;

    for (const item of this.state.placedWords) {
      item.found = false;
      item.color = null;
      item.start = item.defaultStart;
      item.end = item.defaultEnd;
    }

    this.dom.victoryBanner.classList.add('hidden');
    this.renderGrid();
    this.renderWordList();
    this.renderHighlights();
    this.updateProgress();
  },

  showStatus(message, type = 'warning') {
    this.dom.statusText.textContent = message;
    this.dom.statusBanner.classList.remove('hidden', 'banner-warning', 'banner-error');
    this.dom.statusBanner.classList.add(type === 'error' ? 'banner-error' : 'banner-warning');
  },

  hideStatus() {
    this.dom.statusBanner.classList.add('hidden');
  },

  /**
   * Renders the rows × cols DOM cells and configures the SVG coordinate space
   */
  renderGrid() {
    const { rows, cols, grid } = this.state;
    const gridEl = this.dom.wordGrid;
    gridEl.innerHTML = '';
    gridEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    gridEl.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    this.dom.boardWrapper.style.aspectRatio = `${cols} / ${rows}`;

    const maxDim = Math.max(rows, cols);
    const fontSize = maxDim <= 12
      ? 'clamp(0.95rem, 3.2vw, 1.35rem)'
      : maxDim <= 18
        ? 'clamp(0.75rem, 2.3vw, 1.05rem)'
        : 'clamp(0.62rem, 1.6vw, 0.85rem)';

    const fragment = document.createDocumentFragment();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.textContent = grid[r][c];
        cell.dataset.row = r;
        cell.dataset.col = c;
        cell.style.fontSize = fontSize;
        cell.setAttribute('role', 'gridcell');
        fragment.appendChild(cell);
      }
    }
    gridEl.appendChild(fragment);

    // Configure SVG viewBox in cell-unit coordinates (100 units per cell)
    this.dom.highlightLayer.setAttribute('viewBox', `0 0 ${cols * 100} ${rows * 100}`);
  },

  /**
   * Renders the interactive word bank sidebar
   */
  renderWordList() {
    const listEl = this.dom.wordList;
    listEl.innerHTML = '';

    for (const item of this.state.placedWords) {
      const li = document.createElement('li');
      li.className = 'word-item' + (item.found ? ' found' : '');
      li.dataset.word = item.word;

      const swatch = document.createElement('span');
      swatch.className = 'word-swatch';
      if (item.found && item.color) {
        swatch.style.backgroundColor = item.color.solid;
      }

      const label = document.createElement('span');
      label.className = 'word-text';
      label.textContent = item.word;

      li.appendChild(swatch);
      li.appendChild(label);
      listEl.appendChild(li);
    }
  },

  /**
   * Converts client pointer coordinates (mouse or touch) into { r, c } grid indices
   */
  getCellFromPointer(clientX, clientY) {
    const rect = this.dom.wordGrid.getBoundingClientRect();
    const clampedX = Math.max(rect.left + 1, Math.min(rect.right - 1, clientX));
    const clampedY = Math.max(rect.top + 1, Math.min(rect.bottom - 1, clientY));

    const col = Math.floor(((clampedX - rect.left) / rect.width) * this.state.cols);
    const row = Math.floor(((clampedY - rect.top) / rect.height) * this.state.rows);

    return {
      r: Math.max(0, Math.min(this.state.rows - 1, row)),
      c: Math.max(0, Math.min(this.state.cols - 1, col))
    };
  },

  /**
   * Snaps the vector from `start` to `current` into one of the 8 valid compass directions
   */
  computeSnappedPath(start, current) {
    if (!start || !current) return [];
    const dRow = current.r - start.r;
    const dCol = current.c - start.c;

    if (dRow === 0 && dCol === 0) {
      return [{ r: start.r, c: start.c }];
    }

    const angle = Math.atan2(dRow, dCol);
    const octant = Math.round(angle / (Math.PI / 4));
    const snappedAngle = octant * (Math.PI / 4);

    const stepRow = Math.round(Math.sin(snappedAngle));
    const stepCol = Math.round(Math.cos(snappedAngle));

    const steps = Math.max(Math.abs(dRow), Math.abs(dCol));
    const path = [];

    for (let i = 0; i <= steps; i++) {
      const r = start.r + i * stepRow;
      const c = start.c + i * stepCol;
      if (r < 0 || r >= this.state.rows || c < 0 || c >= this.state.cols) {
        break;
      }
      path.push({ r, c });
    }
    return path;
  },

  handlePointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const cell = this.getCellFromPointer(e.clientX, e.clientY);
    if (!cell) return;

    this.state.isDragging = true;
    this.state.dragStart = cell;
    this.state.dragCurrent = cell;
    this.state.dragCells = [cell];

    this.highlightActiveCells();
    this.renderHighlights();
  },

  handlePointerMove(e) {
    if (!this.state.isDragging) return;
    const cell = this.getCellFromPointer(e.clientX, e.clientY);
    if (!cell) return;

    if (cell.r === this.state.dragCurrent.r && cell.c === this.state.dragCurrent.c) {
      return;
    }

    this.state.dragCurrent = cell;
    this.state.dragCells = this.computeSnappedPath(this.state.dragStart, cell);

    this.highlightActiveCells();
    this.renderHighlights();
  },

  handlePointerUp() {
    if (!this.state.isDragging) return;
    this.validateSelection(this.state.dragCells);

    this.state.isDragging = false;
    this.state.dragStart = null;
    this.state.dragCurrent = null;
    this.state.dragCells = [];

    this.highlightActiveCells();
    this.renderHighlights();
  },

  highlightActiveCells() {
    const activeKeys = new Set(this.state.dragCells.map((pt) => `${pt.r},${pt.c}`));
    const cells = this.dom.wordGrid.children;
    for (let i = 0; i < cells.length; i++) {
      const el = cells[i];
      const key = `${el.dataset.row},${el.dataset.col}`;
      el.classList.toggle('active-cell', activeKeys.has(key));
    }
  },

  /**
   * Checks whether the dragged path matches any unfound word (forward or backward)
   */
  validateSelection(path) {
    if (!path || path.length < 2) return;

    const selectedString = path.map((pt) => this.state.grid[pt.r][pt.c]).join('');
    const reversedString = selectedString.split('').reverse().join('');

    const match = this.state.placedWords.find(
      (item) =>
        !item.found &&
        (item.word === selectedString || item.word === reversedString)
    );

    if (match) {
      const paletteEntry = HIGHLIGHT_PALETTE[this.state.colorIndex % HIGHLIGHT_PALETTE.length];
      this.state.colorIndex++;

      match.found = true;
      match.color = paletteEntry;
      match.start = path[0];
      match.end = path[path.length - 1];

      this.renderWordList();
      this.updateProgress();
    }
  },

  /**
   * Renders smooth SVG capsule lines for all found words + active drag gesture
   */
  renderHighlights() {
    const svg = this.dom.highlightLayer;
    svg.innerHTML = '';

    for (const item of this.state.placedWords) {
      if (!item.found || !item.color || !item.start || !item.end) continue;
      const line = this.createCapsuleLine(item.start, item.end, item.color.fill);
      svg.appendChild(line);
    }

    if (this.state.isDragging && this.state.dragCells.length > 0) {
      const start = this.state.dragCells[0];
      const end = this.state.dragCells[this.state.dragCells.length - 1];
      const activeLine = this.createCapsuleLine(start, end, 'rgba(99, 102, 241, 0.28)');
      svg.appendChild(activeLine);
    }
  },

  createCapsuleLine(startCell, endCell, strokeColor) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const x1 = startCell.c * 100 + 50;
    const y1 = startCell.r * 100 + 50;
    const x2 = endCell.c * 100 + 50;
    const y2 = endCell.r * 100 + 50;

    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', strokeColor);
    line.setAttribute('stroke-width', '74');
    line.setAttribute('stroke-linecap', 'round');
    return line;
  },

  updateProgress() {
    const total = this.state.placedWords.length;
    const foundCount = this.state.placedWords.filter((w) => w.found).length;

    this.dom.progressCounter.textContent = `${foundCount} / ${total} Found`;
    const pct = total > 0 ? (foundCount / total) * 100 : 0;
    this.dom.progressBarFill.style.width = `${pct}%`;

    if (total > 0 && foundCount === total) {
      this.dom.victoryBanner.classList.remove('hidden');
    }
  },

  /**
   * Pulses the first letter of a random unfound word
   */
  triggerHint() {
    const unfound = this.state.placedWords.filter((w) => !w.found && w.start);
    if (unfound.length === 0) return;

    const target = unfound[Math.floor(Math.random() * unfound.length)];
    const { r, c } = target.start;

    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', c * 100 + 50);
    circle.setAttribute('cy', r * 100 + 50);
    circle.setAttribute('r', '42');
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', '#f59e0b');
    circle.setAttribute('stroke-width', '8');
    this.dom.highlightLayer.appendChild(circle);

    setTimeout(() => {
      if (circle.parentNode) {
        circle.parentNode.removeChild(circle);
      }
    }, 1600);
  },

  /**
   * Marks all remaining unfound words as found
   */
  revealAllWords() {
    for (const item of this.state.placedWords) {
      if (!item.found) {
        const paletteEntry = HIGHLIGHT_PALETTE[this.state.colorIndex % HIGHLIGHT_PALETTE.length];
        this.state.colorIndex++;
        item.found = true;
        item.color = paletteEntry;
      }
    }
    this.renderWordList();
    this.renderHighlights();
    this.updateProgress();
  }
};

// Bootstrap game once DOM is ready
window.addEventListener('DOMContentLoaded', () => {
  WordSearchGame.init();
});