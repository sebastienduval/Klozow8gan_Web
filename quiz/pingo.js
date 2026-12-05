const PINGO_COLUMNS = [
    { label: 'P', min: 1, max: 15 },
    { label: 'I', min: 16, max: 30 },
    { label: 'N', min: 31, max: 45 },
    { label: 'G', min: 46, max: 60 },
    { label: 'O', min: 61, max: 75 }
];

const WINNING_LINES = [
    [0, 1, 2, 3, 4],
    [5, 6, 7, 8, 9],
    [10, 11, 12, 13, 14],
    [15, 16, 17, 18, 19],
    [20, 21, 22, 23, 24],
    [0, 5, 10, 15, 20],
    [1, 6, 11, 16, 21],
    [2, 7, 12, 17, 22],
    [3, 8, 13, 18, 23],
    [4, 9, 14, 19, 24],
    [0, 6, 12, 18, 24],
    [4, 8, 12, 16, 20]
];

let drawOrder = [];
let drawIndex = -1;
let boardNumbers = [];
let selectedCells = [];
let drawnNumbers = new Set();
let gameStarted = false;
let gameOver = false;
let winningLine = null;
let currentLetter = '';
let currentTextualNumber = '';

function getRandomInt(max) {
    return Math.floor(Math.random() * max);
}

function shuffle(array) {
    const result = array.slice();
    for (let i = result.length - 1; i > 0; i--) {
        const j = getRandomInt(i + 1);
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

function generateColumnNumbers(min, max, count) {
    const numbers = [];
    for (let value = min; value <= max; value++) {
        numbers.push(value);
    }
    return shuffle(numbers).slice(0, count);
}

function generateBoardNumbers() {
    boardNumbers = [];
    for (const column of PINGO_COLUMNS) {
        boardNumbers.push(generateColumnNumbers(column.min, column.max, 5));
    }
}

function buildBoard() {
    const board = document.getElementById('pingo-board');
    board.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'board-header-cell row-header';
    header.textContent = 'P';
    board.appendChild(header);
    const headerI = document.createElement('div');
    headerI.className = 'board-header-cell';
    headerI.textContent = 'I';
    board.appendChild(headerI);
    const headerN = document.createElement('div');
    headerN.className = 'board-header-cell';
    headerN.textContent = 'N';
    board.appendChild(headerN);
    const headerG = document.createElement('div');
    headerG.className = 'board-header-cell';
    headerG.textContent = 'G';
    board.appendChild(headerG);
    const headerO = document.createElement('div');
    headerO.className = 'board-header-cell';
    headerO.textContent = 'O';
    board.appendChild(headerO);

    selectedCells = new Array(25).fill(false);

    for (let row = 0; row < 5; row++) {
        for (let column = 0; column < 5; column++) {
            const cellIndex = row * 5 + column;
            const value = boardNumbers[column][row];
            const cell = document.createElement('div');
            cell.id = `cell-${cellIndex}`;
            cell.className = 'board-cell';
            cell.dataset.number = value;
            cell.tabIndex = 0;
            cell.title = `Numéro ${value}`;
            cell.innerHTML = `<span class="cell-number">${value}</span>`;
            cell.addEventListener('click', () => onCellClicked(cellIndex));
            cell.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onCellClicked(cellIndex);
                }
            });
            board.appendChild(cell);
        }
    }
}

function updateStatus(message) {
    document.getElementById('status-text').textContent = message;
}

function isAudioChecked() {
    return document.getElementById('audio-checkbox').checked;
}

function speakCurrentWord() {
    if (!currentLetter || !currentTextualNumber) {
        return;
    }

    setRepeatButtonEnabled(false);
    setNextButtonnEnabled(false);
    SayLetter(currentLetter);
    Pause(100);
    SayNumber(currentTextualNumber);
    enqueueSpeech(
        ()=>
        {
            setRepeatButtonEnabled(true);
            setNextButtonnEnabled(true);
        });
}

function getRepeatButton()
{
    return document.getElementById('repeat-button');     
}

function getNextButton()
{
    return document.getElementById('next-button');    
}

function setRepeatButtonEnabled(enabled)
{
    getRepeatButton().disabled = !enabled;    
}

function setNextButtonnEnabled(enabled)
{
    getNextButton().disabled = !enabled;    
}

function renderCurrentDrawDisplay() {
    const displayEl = document.getElementById('current-drawn-abenaki');
    if (drawIndex < 0 || !currentLetter || !currentTextualNumber) {
        displayEl.textContent = '---';
        return;
    }

    const repeatButton = document.getElementById('repeat-button');    
    if (isAudioChecked()) {
        displayEl.textContent = '---';
        repeatButton.disabled = false;
    } else {
        displayEl.textContent = currentLetter + '-' + currentTextualNumber;
        repeatButton.disabled = true;
    }
}

function generateDrawnList() {
    let drawList = "";
    for (let i = drawIndex; i >= 0; i--) {
        drawList += GenerateNumber(drawOrder[i]) + "(" + drawOrder[i] + ")";
        if (i > 0) {
            drawList += ", ";
        }
    }
    return drawList;
}

function updateDrawInfo() {
    document.getElementById('draw-count').textContent = `${Math.min(drawIndex + 1, drawOrder.length)} / ${drawOrder.length}`;
    document.getElementById('drawn-list').textContent = generateDrawnList();
}

function onCellClicked(index) {
    if (gameOver || !gameStarted) {
        return;
    }

    selectedCells[index] = !selectedCells[index];
    const cell = document.getElementById(`cell-${index}`);
    cell.classList.toggle('selected', selectedCells[index]);

    if (checkForBingo()) {
        finishGame();
    }
}

function checkForBingo() {
    for (const line of WINNING_LINES) {
        if (line.every(index => selectedCells[index])) {
            winningLine = line;
            return true;
        }
    }
    return false;
}

function getBoardNumberAtIndex(index) {
    const row = Math.floor(index / 5);
    const column = index % 5;
    return boardNumbers[column][row];
}

function updateCellsAfterValidation() {
    for (let index = 0; index < 25; index++) {
        const cell = document.getElementById(`cell-${index}`);
        cell.classList.remove('correct', 'incorrect', 'missed');
        const number = getBoardNumberAtIndex(index);
        const isSelected = selectedCells[index];
        const wasDrawn = drawnNumbers.has(number);

        if (isSelected && wasDrawn) {
            cell.classList.add('correct');
        } else if (isSelected && !wasDrawn) {
            cell.classList.add('incorrect');
        } else if (!isSelected && wasDrawn) {
            cell.classList.add('missed');
        }
    }
}

function finishGame() {
    gameOver = true;
    updateCellsAfterValidation();
    document.getElementById('start-button').disabled = true;
    document.getElementById('repeat-button').disabled = true;
    document.getElementById('next-button').disabled = true;
    const lineIsValid = winningLine && winningLine.every(index => drawnNumbers.has(getBoardNumberAtIndex(index)));

    const summary = lineIsValid ? 'Bingo valide !' : 'Bingo invalide.';
    document.getElementById('history').hidden = false;
    document.getElementById('summary-text').textContent = summary;
    document.getElementById('summary-panel').hidden = false;
}

function getColumn(number) {
    for (const column of PINGO_COLUMNS) {
        if (number >= column.min && number <= column.max) {
            return column.label;
        }
    }
    return '<Invalid Column';
}

function drawNextNumber() {
    if (gameOver || !gameStarted) {
        return;
    }

    drawIndex++;
    if (drawIndex >= drawOrder.length) {
        drawIndex = drawOrder.length - 1;
        updateStatus('Tous les numéros ont été tirés.');
        document.getElementById('next-button').disabled = true;
        return;
    }

    const number = drawOrder[drawIndex];
    drawnNumbers.add(number);
    currentLetter = getColumn(number);
    currentTextualNumber = GenerateNumber(number);

    renderCurrentDrawDisplay();

    if (isAudioChecked()) {
        speakCurrentWord();
    }

    document.getElementById('repeat-button').disabled = false;
    updateDrawInfo();
    updateStatus('Cliquez sur la case correspondant à ce nombre (si il est présent), puis appuyez sur Suivant.');
}

function startGame() {
    if (gameStarted || gameOver) {
        return;
    }

    gameStarted = true;
    document.getElementById('start-button').disabled = true;
    document.getElementById('next-button').disabled = false;
    drawNextNumber();
}

function repeatCurrentWord() {
    if (gameOver || drawIndex < 0) {
        return;
    }
    speakCurrentWord();
}

function onAudioCheckboxChanged() {
    renderCurrentDrawDisplay();
}

function startNewGame() {
    drawOrder = shuffle(Array.from({ length: 75 }, (_, index) => index + 1));
    drawIndex = -1;
    drawnNumbers = new Set();
    gameStarted = false;
    gameOver = false;
    winningLine = null;
    currentLetter = '';
    currentTextualNumber = '';

    document.getElementById('summary-panel').hidden = true;
    document.getElementById('start-button').disabled = false;
    document.getElementById('repeat-button').disabled = true;
    document.getElementById('next-button').disabled = true;

    generateBoardNumbers();
    buildBoard();
    document.getElementById('history').hidden = true;    
    document.getElementById('drawn-list').textContent = '';
    document.getElementById('current-drawn-abenaki').textContent = '---';
    updateStatus('Nouvelle partie prête. Appuyez sur Démarrer pour tirer le premier mot.');
    updateDrawInfo();
}

function initPingo() {
    document.getElementById('start-button').addEventListener('click', startGame);
    document.getElementById('audio-checkbox').addEventListener('change', onAudioCheckboxChanged);
    document.getElementById('repeat-button').addEventListener('click', repeatCurrentWord);
    document.getElementById('next-button').addEventListener('click', drawNextNumber);
    document.getElementById('new-game-button').addEventListener('click', startNewGame);
    startNewGame();
}

window.addEventListener('DOMContentLoaded', initPingo);