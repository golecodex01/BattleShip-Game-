// ================= BATTLESHIP | Created by Mohit Gole =================

const SIZE = 10; // board is 10 x 10

// The 5 ships of each player
const SHIPS = [
  { name: "Carrier", size: 5 },
  { name: "Battleship", size: 4 },
  { name: "Cruiser", size: 3 },
  { name: "Submarine", size: 3 },
  { name: "Destroyer", size: 2 }
];

// Square values on the board: 0 = water, 1 = ship, 2 = miss, 3 = hit
let playerBoard, enemyBoard;   // 10 x 10 grids
let playerFleet, enemyFleet;   // lists of ships
let gameStarted, gameOver, playerTurn;
let shots, hits;               // player statistics
let aiQueue;                   // squares the computer will try after a hit
let lastPlayerShot, lastEnemyShot;

// ----- Page elements -----
const playerBoardEl = document.getElementById("playerBoard");
const enemyBoardEl = document.getElementById("enemyBoard");
const messageEl = document.getElementById("message");
const shuffleBtn = document.getElementById("shuffleBtn");
const startBtn = document.getElementById("startBtn");

// ----- Small helper functions -----
function randomNumber(max) {
  return Math.floor(Math.random() * max);
}

function createEmptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

// A short beep for hit / miss (made with the browser, no sound files needed)
function beep(frequency) {
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    osc.frequency.value = frequency;
    osc.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.12);
  } catch (e) { /* sound is optional */ }
}

// Randomly place all ships on a board and return the fleet
function placeFleet(board) {
  const fleet = [];
  for (const ship of SHIPS) {
    let placed = false;
    while (!placed) {
      const horizontal = Math.random() < 0.5;
      const row = randomNumber(horizontal ? SIZE : SIZE - ship.size + 1);
      const col = randomNumber(horizontal ? SIZE - ship.size + 1 : SIZE);

      // list of squares this ship would use
      const cells = [];
      for (let i = 0; i < ship.size; i++) {
        cells.push([row + (horizontal ? 0 : i), col + (horizontal ? i : 0)]);
      }

      // place only if all those squares are empty water
      if (cells.every(([r, c]) => board[r][c] === 0)) {
        cells.forEach(([r, c]) => (board[r][c] = 1));
        fleet.push({ name: ship.name, cells: cells, hits: 0 });
        placed = true;
      }
    }
  }
  return fleet;
}

// ----- Drawing -----
function drawBoard(element, board, showShips, clickable, lastShot) {
  element.innerHTML = "";
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      const value = board[r][c];

      if (value === 1 && showShips) cell.classList.add("ship");
      if (value === 2) cell.classList.add("miss");
      if (value === 3) cell.classList.add("hit");
      if (lastShot && lastShot[0] === r && lastShot[1] === c) cell.classList.add("new");

      // enemy squares that were not shot yet can be clicked
      if (clickable && (value === 0 || value === 1)) {
        cell.classList.add("clickable");
        cell.tabIndex = 0;
        cell.addEventListener("click", () => playerFire(r, c));
        cell.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") playerFire(r, c);
        });
      }
      element.appendChild(cell);
    }
  }
}

function drawShipList(listId, fleet) {
  const list = document.getElementById(listId);
  list.innerHTML = "";
  fleet.forEach((ship) => {
    const li = document.createElement("li");
    li.textContent = ship.name;
    if (ship.hits === ship.cells.length) li.classList.add("sunk");
    list.appendChild(li);
  });
}

function drawAll() {
  drawBoard(playerBoardEl, playerBoard, true, false, lastEnemyShot);
  drawBoard(enemyBoardEl, enemyBoard, false, gameStarted && !gameOver && playerTurn, lastPlayerShot);
  drawShipList("playerShips", playerFleet);
  drawShipList("enemyShips", enemyFleet);

  document.getElementById("shotsStat").textContent = shots;
  document.getElementById("hitsStat").textContent = hits;
  document.getElementById("accuracyStat").textContent =
    (shots === 0 ? 0 : Math.round((hits / shots) * 100)) + "%";
}

function say(text) {
  messageEl.textContent = text;
}

// ----- Firing at a board -----
// Returns null if the square was already shot, otherwise the result
function fire(board, fleet, r, c) {
  const value = board[r][c];
  if (value === 2 || value === 3) return null;

  if (value === 1) {
    board[r][c] = 3;
    const ship = fleet.find((s) => s.cells.some(([y, x]) => y === r && x === c));
    ship.hits++;
    return { hit: true, sunk: ship.hits === ship.cells.length ? ship.name : null };
  }
  board[r][c] = 2;
  return { hit: false, sunk: null };
}

function allSunk(fleet) {
  return fleet.every((ship) => ship.hits === ship.cells.length);
}

// ----- Player turn -----
function playerFire(r, c) {
  if (!gameStarted || gameOver || !playerTurn) return;

  const result = fire(enemyBoard, enemyFleet, r, c);
  if (!result) return;

  shots++;
  lastPlayerShot = [r, c];
  if (result.hit) hits++;
  beep(result.hit ? 220 : 520);

  if (result.sunk) say("Direct hit! You sank the enemy " + result.sunk + "!");
  else if (result.hit) say("Hit! Fire again next turn.");
  else say("Miss. The enemy is firing...");

  if (allSunk(enemyFleet)) {
    drawAll();
    endGame(true);
    return;
  }

  playerTurn = false;
  drawAll();
  setTimeout(computerTurn, 800);
}

// ----- Computer turn -----
// Simple AI: shoot randomly; after a hit, try the squares around it.
function computerTurn() {
  if (gameOver) return;

  let r, c;
  // use a square from the queue first (squares next to an earlier hit)
  while (aiQueue.length > 0) {
    const next = aiQueue.pop();
    const v = playerBoard[next[0]][next[1]];
    if (v === 0 || v === 1) { r = next[0]; c = next[1]; break; }
  }
  // otherwise pick a random square that was not shot yet
  if (r === undefined) {
    do {
      r = randomNumber(SIZE);
      c = randomNumber(SIZE);
    } while (playerBoard[r][c] === 2 || playerBoard[r][c] === 3);
  }

  const result = fire(playerBoard, playerFleet, r, c);
  lastEnemyShot = [r, c];

  if (result.hit) {
    // add the 4 neighbours so the computer finishes the ship
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) aiQueue.push([nr, nc]);
    });
    beep(180);
    say(result.sunk ? "The enemy sank your " + result.sunk + "!" : "The enemy hit your ship! Your turn.");
  } else {
    say("The enemy missed. Your turn, Commander!");
  }

  if (allSunk(playerFleet)) {
    drawAll();
    endGame(false);
    return;
  }

  playerTurn = true;
  drawAll();
}

// ----- Game flow -----
function endGame(playerWon) {
  gameOver = true;
  drawAll();
  document.getElementById("modalTitle").textContent = playerWon ? "Victory!" : "Defeat";
  document.getElementById("modalText").textContent = playerWon
    ? "You sank the whole enemy fleet in " + shots + " shots."
    : "Your fleet was sunk. Try again, Commander.";
  document.getElementById("modal").classList.remove("hidden");
  say(playerWon ? "You win!" : "You lose.");
}

function newGame() {
  playerBoard = createEmptyBoard();
  enemyBoard = createEmptyBoard();
  playerFleet = placeFleet(playerBoard);
  enemyFleet = placeFleet(enemyBoard);
  gameStarted = false;
  gameOver = false;
  playerTurn = true;
  shots = 0;
  hits = 0;
  aiQueue = [];
  lastPlayerShot = null;
  lastEnemyShot = null;
  shuffleBtn.disabled = false;
  startBtn.disabled = false;
  document.getElementById("modal").classList.add("hidden");
  say("Shuffle your fleet until you like it, then start the battle.");
  drawAll();
}

function shuffleFleet() {
  if (gameStarted) return;
  playerBoard = createEmptyBoard();
  playerFleet = placeFleet(playerBoard);
  drawAll();
}

function startBattle() {
  gameStarted = true;
  shuffleBtn.disabled = true;
  startBtn.disabled = true;
  say("Battle started! Click a square in Enemy waters to fire.");
  drawAll();
}

// ----- Buttons -----
shuffleBtn.addEventListener("click", shuffleFleet);
startBtn.addEventListener("click", startBattle);
document.getElementById("restartBtn").addEventListener("click", newGame);
document.getElementById("playAgainBtn").addEventListener("click", newGame);

// Start the first game when the page loads
newGame();
