const WIN_PATTERNS = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

// Scripted demo round: O wins column [1, 4, 7] after one block
const DEMO_MOVES = [4, 0, 2, 6, 1, 3, 7];

const STORAGE_KEYS = {
  scores: "ttt_scores_v1",
  theme: "ttt_theme_v1",
  sound: "ttt_sound_v1",
};

const boxes = Array.from(document.querySelectorAll(".box"));
const boardWrap = document.querySelector("#board-wrap");
const winSvg = document.querySelector("#win-svg");
const confettiLayer = document.querySelector("#confetti-layer");
const statusText = document.querySelector("#status-text");
const demoBadge = document.querySelector("#demo-badge");
const modePvpBtn = document.querySelector("#mode-pvp");
const modeAiBtn = document.querySelector("#mode-ai");
const scoreOEl = document.querySelector("#score-o");
const scoreXEl = document.querySelector("#score-x");
const scoreDEl = document.querySelector("#score-d");
const pillO = document.querySelector("#pill-o");
const pillX = document.querySelector("#pill-x");
const newGameBtn = document.querySelector("#new-btn");
const undoBtn = document.querySelector("#undo-btn");
const demoBtn = document.querySelector("#demo-btn");
const resetBtn = document.querySelector("#reset-btn");
const soundBtn = document.querySelector("#sound-btn");
const soundIcon = document.querySelector("#sound-icon");
const themeBtn = document.querySelector("#theme-btn");
const themeIcon = document.querySelector("#theme-icon");

const state = {
  board: Array(9).fill(null),
  turn: "O",
  winner: null,
  winPattern: null,
  isDraw: false,
  mode: "pvp", // "pvp" | "ai"
  history: [],
  scores: loadScores(),
  soundOn: loadBool(STORAGE_KEYS.sound, false),
  theme: loadTheme(),
  demoRunning: false,
  demoFinished: false,
  demoTimers: [],
  aiTimer: null,
  audioCtx: null,
};

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (_) {
    // Ignore storage failures (e.g. private browsing / restricted file://)
  }
}

function loadScores() {
  const raw = readStorage(STORAGE_KEYS.scores);
  if (!raw) return { O: 0, X: 0, D: 0 };
  try {
    const parsed = JSON.parse(raw);
    return {
      O: Number.isInteger(parsed.O) && parsed.O >= 0 ? parsed.O : 0,
      X: Number.isInteger(parsed.X) && parsed.X >= 0 ? parsed.X : 0,
      D: Number.isInteger(parsed.D) && parsed.D >= 0 ? parsed.D : 0,
    };
  } catch (_) {
    return { O: 0, X: 0, D: 0 };
  }
}

function saveScores() {
  writeStorage(STORAGE_KEYS.scores, JSON.stringify(state.scores));
}

function loadBool(key, fallback) {
  const raw = readStorage(key);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return fallback;
}

function loadTheme() {
  const saved = readStorage(STORAGE_KEYS.theme);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  themeIcon.innerHTML =
    state.theme === "dark"
      ? `<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>`
      : `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>`;
  themeBtn.setAttribute(
    "aria-label",
    state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
  );
}

function applySoundUI() {
  soundBtn.setAttribute("aria-pressed", String(state.soundOn));
  soundBtn.classList.toggle("is-on", state.soundOn);
  soundIcon.innerHTML = state.soundOn
    ? `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>`
    : `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>`;
}

function playTone(type) {
  if (!state.soundOn) return;
  try {
    if (!state.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      state.audioCtx = new AudioCtx();
    }
    const ctx = state.audioCtx;
    if (ctx.state === "suspended") ctx.resume();
    const now = ctx.currentTime;

    if (type === "O" || type === "X") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === "O" ? "sine" : "triangle";
      osc.frequency.setValueAtTime(type === "O" ? 520 : 370, now);
      osc.frequency.exponentialRampToValueAtTime(type === "O" ? 660 : 280, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === "win") {
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.075;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.075, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    } else if (type === "draw") {
      [340, 290].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.1;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.06, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.2);
      });
    }
  } catch (_) {
    // Ignore audio errors when blocked by browser autoplay policy
  }
}

function createMarkSVG(player, isGhost) {
  const colorClass = player === "O" ? "mark-o" : "mark-x";
  const pathClass = isGhost ? `mark-ghost ${colorClass}` : `mark-path ${colorClass}`;

  if (player === "O") {
    return `<svg viewBox="0 0 100 100" class="mark-svg" aria-hidden="true">
      <circle cx="50" cy="50" r="29" pathLength="100" class="${pathClass}" />
    </svg>`;
  }

  const secondClass = isGhost ? pathClass : `${pathClass} delayed`;
  return `<svg viewBox="0 0 100 100" class="mark-svg" aria-hidden="true">
    <line x1="25" y1="25" x2="75" y2="75" pathLength="100" class="${pathClass}" />
    <line x1="75" y1="25" x2="25" y2="75" pathLength="100" class="${secondClass}" />
  </svg>`;
}

function evaluateBoard(board) {
  for (const pattern of WIN_PATTERNS) {
    const [a, b, c] = pattern;
    if (board[a] && board[a] === board[b] && board[b] === board[c]) {
      return { winner: board[a], pattern, isDraw: false };
    }
  }
  if (board.every(Boolean)) {
    return { winner: null, pattern: null, isDraw: true };
  }
  return { winner: null, pattern: null, isDraw: false };
}

function minimax(board, isMaximizing) {
  const result = evaluateBoard(board);
  if (result.winner === "X") return 10;
  if (result.winner === "O") return -10;
  if (result.isDraw) return 0;

  let best = isMaximizing ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (!board[i]) {
      board[i] = isMaximizing ? "X" : "O";
      const score = minimax(board, !isMaximizing);
      board[i] = null;
      best = isMaximizing ? Math.max(best, score) : Math.min(best, score);
    }
  }
  return best;
}

function pickBestAiMove() {
  const empties = [];
  for (let i = 0; i < 9; i++) {
    if (!state.board[i]) empties.push(i);
  }
  if (empties.length === 0) return -1;

  let bestScore = -Infinity;
  let bestMoves = [];
  for (const idx of empties) {
    state.board[idx] = "X";
    const score = minimax(state.board, false);
    state.board[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

function clearTimers() {
  state.demoTimers.forEach((id) => clearTimeout(id));
  state.demoTimers = [];
  if (state.aiTimer !== null) {
    clearTimeout(state.aiTimer);
    state.aiTimer = null;
  }
  boxes.forEach((box) => box.classList.remove("demo-hover"));
}

function clearEffects() {
  winSvg.innerHTML = "";
  confettiLayer.innerHTML = "";
}

function stopDemoMode() {
  clearTimers();
  state.demoRunning = false;
  state.demoFinished = false;
  demoBadge.classList.add("hidden");
  demoBtn.textContent = "Demo";
}

function renderWinLine(pattern, winner) {
  if (!pattern) return;
  const wrapRect = boardWrap.getBoundingClientRect();
  const firstRect = boxes[pattern[0]].getBoundingClientRect();
  const lastRect = boxes[pattern[2]].getBoundingClientRect();
  if (!wrapRect.width || !firstRect.width) return;

  const x1 = firstRect.left + firstRect.width / 2 - wrapRect.left;
  const y1 = firstRect.top + firstRect.height / 2 - wrapRect.top;
  const x2 = lastRect.left + lastRect.width / 2 - wrapRect.left;
  const y2 = lastRect.top + lastRect.height / 2 - wrapRect.top;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const pad = 20;

  const sx = x1 - (dx / len) * pad;
  const sy = y1 - (dy / len) * pad;
  const ex = x2 + (dx / len) * pad;
  const ey = y2 + (dy / len) * pad;

  const strokeColor = winner === "O" ? "var(--o-color)" : "var(--x-color)";
  winSvg.setAttribute("viewBox", `0 0 ${wrapRect.width} ${wrapRect.height}`);
  winSvg.innerHTML = `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" pathLength="100" class="win-line" style="stroke: ${strokeColor};" />`;
}

function spawnConfetti(winner) {
  confettiLayer.innerHTML = "";
  const palette =
    winner === "O"
      ? ["var(--o-color)", "#14b8a6", "#38bdf8", "#facc15"]
      : ["var(--x-color)", "#f97316", "#fb7185", "#facc15"];

  const count = 24;
  for (let i = 0; i < count; i++) {
    const dot = document.createElement("span");
    dot.className = "confetti-dot";
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const dist = 76 + Math.random() * 88;
    dot.style.background = palette[i % palette.length];
    dot.style.setProperty("--dx", `${(Math.cos(angle) * dist).toFixed(1)}px`);
    dot.style.setProperty("--dy", `${(Math.sin(angle) * dist).toFixed(1)}px`);
    dot.style.animationDelay = `${(Math.random() * 0.08).toFixed(3)}s`;
    confettiLayer.appendChild(dot);
  }

  window.setTimeout(() => {
    confettiLayer.innerHTML = "";
  }, 1100);
}

function renderUI(preserveEffects = false) {
  const isPvp = state.mode === "pvp";
  modePvpBtn.classList.toggle("is-active", isPvp);
  modePvpBtn.setAttribute("aria-pressed", String(isPvp));
  modeAiBtn.classList.toggle("is-active", !isPvp);
  modeAiBtn.setAttribute("aria-pressed", String(!isPvp));

  scoreOEl.textContent = String(state.scores.O);
  scoreXEl.textContent = String(state.scores.X);
  scoreDEl.textContent = String(state.scores.D);

  const gameOver = Boolean(state.winner || state.isDraw);
  const aiThinking = state.aiTimer !== null;

  pillO.classList.toggle("is-active", !gameOver && state.turn === "O");
  pillX.classList.toggle("is-active", !gameOver && state.turn === "X");

  for (let i = 0; i < 9; i++) {
    const box = boxes[i];
    const val = state.board[i];

    box.classList.remove("win-cell", "win-o", "win-x", "dim-cell", "draw-cell", "is-o-turn", "is-x-turn");

    if (val) {
      if (box.dataset.val !== val) {
        box.innerHTML = createMarkSVG(val, false);
        box.dataset.val = val;
      }
      box.disabled = true;
      box.setAttribute("aria-label", `Cell ${i + 1}, ${val}`);
    } else {
      const showGhost = !gameOver && !(state.mode === "ai" && state.turn === "X");
      const ghostKey = showGhost ? `ghost-${state.turn}` : "empty";
      if (box.dataset.val !== ghostKey) {
        box.innerHTML = showGhost ? createMarkSVG(state.turn, true) : "";
        box.dataset.val = ghostKey;
      }
      if (showGhost || state.demoRunning) {
        box.classList.add(state.turn === "O" ? "is-o-turn" : "is-x-turn");
      }
      box.disabled = state.demoRunning || state.demoFinished ? false : gameOver || aiThinking;
      box.setAttribute("aria-label", `Cell ${i + 1}, empty`);
    }

    if (state.winner && state.winPattern) {
      if (state.winPattern.includes(i)) {
        box.classList.add("win-cell", state.winner === "O" ? "win-o" : "win-x");
      } else {
        box.classList.add("dim-cell");
      }
    } else if (state.isDraw) {
      box.classList.add("draw-cell");
    }
  }

  statusText.classList.remove("is-o", "is-x", "is-draw", "is-thinking");
  if (state.winner) {
    statusText.classList.add(state.winner === "O" ? "is-o" : "is-x");
    if (state.demoRunning || state.demoFinished) {
      statusText.textContent = `Demo finished · ${state.winner} wins! Click any empty cell to play`;
    } else if (state.mode === "ai") {
      statusText.textContent = state.winner === "O" ? "You win!" : "AI wins — try again!";
    } else {
      statusText.textContent = `Player ${state.winner} wins!`;
    }
  } else if (state.isDraw) {
    statusText.classList.add("is-draw");
    statusText.textContent = "It's a draw!";
  } else if (state.demoRunning) {
    statusText.textContent = `Auto-playing · ${state.turn}'s move (click any cell to play)`;
  } else if (aiThinking) {
    statusText.classList.add("is-thinking");
    statusText.textContent = "AI is thinking…";
  } else if (state.mode === "ai") {
    statusText.textContent = state.turn === "O" ? "Your turn (O)" : "AI's turn (X)";
  } else {
    statusText.textContent = `Player ${state.turn}'s turn`;
  }

  newGameBtn.textContent = gameOver ? "Play Again" : "New Game";
  undoBtn.disabled =
    state.demoRunning || state.demoFinished || state.history.length === 0 || aiThinking;

  if (!preserveEffects && !state.winner) {
    clearEffects();
  }
}

function applyMove(index, { fromDemo = false } = {}) {
  if (state.board[index] || state.winner || state.isDraw) return;

  const player = state.turn;
  state.board[index] = player;
  state.history.push({ index, player });

  if (!fromDemo) playTone(player);

  const result = evaluateBoard(state.board);
  if (result.winner) {
    state.winner = result.winner;
    state.winPattern = result.pattern;
    if (!fromDemo) {
      state.scores[result.winner] += 1;
      saveScores();
      playTone("win");
    }
    renderUI(true);
    requestAnimationFrame(() => {
      renderWinLine(result.pattern, result.winner);
      spawnConfetti(result.winner);
    });
    return;
  }

  if (result.isDraw) {
    state.isDraw = true;
    if (!fromDemo) {
      state.scores.D += 1;
      saveScores();
      playTone("draw");
    }
    renderUI(true);
    return;
  }

  state.turn = player === "O" ? "X" : "O";
  renderUI(fromDemo);
}

function scheduleAiMove() {
  state.aiTimer = window.setTimeout(() => {
    state.aiTimer = null;
    const move = pickBestAiMove();
    if (move !== -1) applyMove(move);
  }, 320);
  renderUI();
}

function handleCellClick(index) {
  if (state.demoRunning || state.demoFinished) {
    stopDemoMode();
    resetRoundState();
    applyMove(index);
    if (state.mode === "ai" && !state.winner && !state.isDraw && state.turn === "X") {
      scheduleAiMove();
    }
    return;
  }

  if (state.board[index] || state.winner || state.isDraw || state.aiTimer !== null) return;
  applyMove(index);

  if (state.mode === "ai" && !state.winner && !state.isDraw && state.turn === "X") {
    scheduleAiMove();
  }
}

function handleCellKey(e, idx) {
  const row = Math.floor(idx / 3);
  const col = idx % 3;
  let next = null;

  if (e.key === "ArrowRight" && col < 2) next = idx + 1;
  else if (e.key === "ArrowLeft" && col > 0) next = idx - 1;
  else if (e.key === "ArrowDown" && row < 2) next = idx + 3;
  else if (e.key === "ArrowUp" && row > 0) next = idx - 3;

  if (next !== null) {
    e.preventDefault();
    boxes[next].focus();
  }
}

function resetRoundState() {
  state.board = Array(9).fill(null);
  state.turn = "O";
  state.winner = null;
  state.winPattern = null;
  state.isDraw = false;
  state.history = [];
  clearEffects();
  boxes.forEach((box) => {
    box.dataset.val = "";
    box.innerHTML = "";
    box.classList.remove("demo-hover", "win-cell", "win-o", "win-x", "dim-cell", "draw-cell");
  });
}

function startNewGame() {
  stopDemoMode();
  resetRoundState();
  renderUI();
}

function undoMove() {
  if (state.demoRunning || state.demoFinished || state.history.length === 0 || state.aiTimer !== null) {
    return;
  }

  const steps =
    state.mode === "ai" &&
    state.history.length >= 2 &&
    state.history[state.history.length - 1].player === "X"
      ? 2
      : 1;

  if (state.winner) {
    state.scores[state.winner] = Math.max(0, state.scores[state.winner] - 1);
    saveScores();
  } else if (state.isDraw) {
    state.scores.D = Math.max(0, state.scores.D - 1);
    saveScores();
  }

  for (let i = 0; i < steps; i++) {
    const last = state.history.pop();
    if (last) {
      state.board[last.index] = null;
      state.turn = last.player;
    }
  }

  state.winner = null;
  state.winPattern = null;
  state.isDraw = false;
  clearEffects();
  renderUI();
}

function toggleDemo() {
  if (state.demoRunning) {
    startNewGame();
    return;
  }

  clearTimers();
  resetRoundState();
  state.demoRunning = true;
  state.demoFinished = false;
  demoBadge.classList.remove("hidden");
  demoBtn.textContent = "Stop";
  renderUI(true);

  DEMO_MOVES.forEach((cellIdx, step) => {
    const baseDelay = 300 + step * 620;

    state.demoTimers.push(
      window.setTimeout(() => {
        if (!state.demoRunning) return;
        boxes.forEach((box) => box.classList.remove("demo-hover"));
        boxes[cellIdx].classList.add("demo-hover");
      }, baseDelay)
    );

    state.demoTimers.push(
      window.setTimeout(() => {
        if (!state.demoRunning) return;
        boxes[cellIdx].classList.remove("demo-hover");
        applyMove(cellIdx, { fromDemo: true });
        if (step === DEMO_MOVES.length - 1) {
          state.demoRunning = false;
          state.demoFinished = true;
          demoBtn.textContent = "Replay";
          state.demoTimers.push(
            window.setTimeout(() => {
              if (!state.demoFinished) return;
              demoBadge.classList.add("hidden");
              renderUI(true);
            }, 350)
          );
        }
      }, baseDelay + 240)
    );
  });
}

function setMode(nextMode) {
  if (state.mode === nextMode && !state.demoRunning && !state.demoFinished) return;
  state.mode = nextMode;
  startNewGame();
}

// Event bindings
boxes.forEach((box, idx) => {
  box.addEventListener("click", () => handleCellClick(idx));
  box.addEventListener("keydown", (e) => handleCellKey(e, idx));
});

modePvpBtn.addEventListener("click", () => setMode("pvp"));
modeAiBtn.addEventListener("click", () => setMode("ai"));
newGameBtn.addEventListener("click", startNewGame);
undoBtn.addEventListener("click", undoMove);
demoBtn.addEventListener("click", toggleDemo);

resetBtn.addEventListener("click", () => {
  state.scores = { O: 0, X: 0, D: 0 };
  saveScores();
  startNewGame();
});

soundBtn.addEventListener("click", () => {
  state.soundOn = !state.soundOn;
  writeStorage(STORAGE_KEYS.sound, String(state.soundOn));
  applySoundUI();
  if (state.soundOn) playTone("O");
});

themeBtn.addEventListener("click", () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  writeStorage(STORAGE_KEYS.theme, state.theme);
  applyTheme();
});

window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;

  if (e.key === "r" || e.key === "R") {
    startNewGame();
  } else if (e.key === "z" || e.key === "Z") {
    undoMove();
  } else if (e.key >= "1" && e.key <= "9") {
    handleCellClick(Number(e.key) - 1);
  }
});

if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(() => {
    if (state.winner && state.winPattern) {
      renderWinLine(state.winPattern, state.winner);
    }
  }).observe(boardWrap);
} else {
  window.addEventListener("resize", () => {
    if (state.winner && state.winPattern) {
      renderWinLine(state.winPattern, state.winner);
    }
  });
}

// Initial boot
applyTheme();
applySoundUI();
renderUI();
