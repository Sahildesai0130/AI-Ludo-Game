/**
 * Advanced Ludo Game - Production-Grade Implementation
 * Vanilla JavaScript, ES6+
 * Multi-Token State Management + Rule-Based AI + Dynamic Players
 *
 * FIXES APPLIED:
 *  1. Rolling a 6 and bringing a token out of HOME_BASE grants a bonus turn.        [was already fixed]
 *  2. Capturing an opponent's token grants a bonus turn.                             [fixed]
 *  3. Rolling a 6 while moving an ON_TRACK token also grants a bonus turn.          [fixed]
 *  4. A token in FINISHED state is excluded from all move logic and click handling. [fixed]
 */

// ============================================================================
// 1. CONFIGURATION
// ============================================================================

const BOARD_CONFIG = {
    BOARD_SIZE: 15,
    TOTAL_CELLS: 225,
    TRACK_LENGTH: 57,
    SAFE_ZONE_START: 51,
    SAFE_ZONE_LENGTH: 6,
    TOKENS_PER_PLAYER: 4,
    DICE_SIDES: 6
};

let gameState = null;

// ============================================================================
// 2. PATH OPTIMIZATION & COORDINATES
// ============================================================================

class PathMapper {
    static getGridCoordinates(trackPosition, color) {
        // Fallback for HOME_BASE
        if (trackPosition < 0) return {row: 0, col: 0}; 
        
        const MAIN_TRACK = [
            {row: 6, col: 1}, {row: 6, col: 2}, {row: 6, col: 3}, {row: 6, col: 4}, {row: 6, col: 5},
            {row: 5, col: 6}, {row: 4, col: 6}, {row: 3, col: 6}, {row: 2, col: 6}, {row: 1, col: 6}, {row: 0, col: 6},
            {row: 0, col: 7}, {row: 0, col: 8},
            {row: 1, col: 8}, {row: 2, col: 8}, {row: 3, col: 8}, {row: 4, col: 8}, {row: 5, col: 8},
            {row: 6, col: 9}, {row: 6, col: 10}, {row: 6, col: 11}, {row: 6, col: 12}, {row: 6, col: 13}, {row: 6, col: 14},
            {row: 7, col: 14}, {row: 8, col: 14},
            {row: 8, col: 13}, {row: 8, col: 12}, {row: 8, col: 11}, {row: 8, col: 10}, {row: 8, col: 9},
            {row: 9, col: 8}, {row: 10, col: 8}, {row: 11, col: 8}, {row: 12, col: 8}, {row: 13, col: 8}, {row: 14, col: 8},
            {row: 14, col: 7}, {row: 14, col: 6},
            {row: 13, col: 6}, {row: 12, col: 6}, {row: 11, col: 6}, {row: 10, col: 6}, {row: 9, col: 6},
            {row: 8, col: 5}, {row: 8, col: 4}, {row: 8, col: 3}, {row: 8, col: 2}, {row: 8, col: 1}, {row: 8, col: 0},
            {row: 7, col: 0}, {row: 6, col: 0}
        ];

        const HOME_STRETCHES = {
            'RED':    [{row: 7, col: 1}, {row: 7, col: 2}, {row: 7, col: 3}, {row: 7, col: 4}, {row: 7, col: 5}, {row: 7, col: 6}],
            'YELLOW': [{row: 1, col: 7}, {row: 2, col: 7}, {row: 3, col: 7}, {row: 4, col: 7}, {row: 5, col: 7}, {row: 6, col: 7}],
            'GREEN':  [{row: 7, col: 13}, {row: 7, col: 12}, {row: 7, col: 11}, {row: 7, col: 10}, {row: 7, col: 9}, {row: 7, col: 8}],
            'BLUE':   [{row: 13, col: 7}, {row: 12, col: 7}, {row: 11, col: 7}, {row: 10, col: 7}, {row: 9, col: 7}, {row: 8, col: 7}]
        };

        const colorOffsets = { 'RED': 0, 'YELLOW': 13, 'GREEN': 26, 'BLUE': 39 };
        
        if (trackPosition < 51) {
            const index = (trackPosition + colorOffsets[color]) % 52;
            return MAIN_TRACK[index];
        } else {
            const stretchIndex = trackPosition - 51;
            const safeIndex = Math.min(stretchIndex, 5);
            return HOME_STRETCHES[color][safeIndex];
        }
    }

    static findTokensAtPosition(row, col) {
        const tokensAtPos = [];
        Object.entries(gameState.players).forEach(([playerColor, player]) => {
            player.tokens.forEach(token => {
                if (token.state === 'ON_TRACK') {
                    const coords = this.getGridCoordinates(token.trackPosition, playerColor);
                    if (coords.row === row && coords.col === col) {
                        tokensAtPos.push({ ...token, playerColor });
                    }
                }
            });
        });
        return tokensAtPos;
    }
}

// ============================================================================
// 3. LOGIC & GAME STATE
// ============================================================================

function initializeGameState(playerCount) {
    const activePlayers = {};
    let selectedColors = [];
    
    if (playerCount === 2) selectedColors = ['RED', 'GREEN'];
    else if (playerCount === 3) selectedColors = ['RED', 'YELLOW', 'GREEN'];
    else selectedColors = ['RED', 'YELLOW', 'GREEN', 'BLUE'];

    selectedColors.forEach(color => {
        const typeSelect = document.querySelector(`input[name="player${color}"]:checked`).value;
        activePlayers[color] = {
            color: color,
            type: typeSelect,
            tokens: [
                { id: color[0] + '1', state: 'HOME_BASE', trackPosition: -1 },
                { id: color[0] + '2', state: 'HOME_BASE', trackPosition: -1 },
                { id: color[0] + '3', state: 'HOME_BASE', trackPosition: -1 },
                { id: color[0] + '4', state: 'HOME_BASE', trackPosition: -1 }
            ]
        };
    });
    
    return {
        currentPlayer: selectedColors[0],
        playerOrder: selectedColors,
        diceRoll: null,
        canRoll: true,
        gameActive: true,
        players: activePlayers,
        isAnimating: false,
        homeBasePositions: {}
    };
}

class CollisionManager {
    static handleCollision(token, playerColor, newTrackPosition) {
        if (newTrackPosition >= 51) return { captured: false, capturedToken: null };
        
        const coords = PathMapper.getGridCoordinates(newTrackPosition, playerColor);
        const safeStars = [
            {row: 6, col: 1}, {row: 1, col: 8}, {row: 8, col: 13}, {row: 13, col: 6},
            {row: 2, col: 6}, {row: 6, col: 12}, {row: 12, col: 8}, {row: 8, col: 2}
        ];
        
        const isSafe = safeStars.some(star => star.row === coords.row && star.col === coords.col);
        if (isSafe) return { captured: false, capturedToken: null };

        const tokensAtPos = PathMapper.findTokensAtPosition(coords.row, coords.col);
        const opponentTokens = tokensAtPos.filter(t => t.playerColor !== playerColor);
        
        if (opponentTokens.length > 0) {
            const capturedToken = opponentTokens[0];
            const capturedPlayer = gameState.players[capturedToken.playerColor];
            const capturedTokenObj = capturedPlayer.tokens.find(t => t.id === capturedToken.id);
            
            if (capturedTokenObj) {
                capturedTokenObj.state = 'HOME_BASE';
                capturedTokenObj.trackPosition = -1;
            }
            return { captured: true, capturedTokenObj: capturedTokenObj, capturedColor: capturedToken.playerColor };
        }
        return { captured: false, capturedToken: null };
    }
}

// ============================================================================
// 4. ANIMATION & RENDERING
// ============================================================================

function renderGameBoard() {
    const board = document.getElementById('gameBoard');
    board.innerHTML = '';
    
    for (let row = 0; row < 15; row++) {
        for (let col = 0; col < 15; col++) {
            if (row < 6 && col < 6) { if (row === 0 && col === 0) { const c = document.createElement('div'); c.className = 'home-base red'; c.style.gridArea = '1 / 1 / 7 / 7'; c.innerHTML = '<div class="home-base-inner"><div class="token-spot"></div><div class="token-spot"></div><div class="token-spot"></div><div class="token-spot"></div></div>'; board.appendChild(c); } continue; }
            if (row < 6 && col > 8) { if (row === 0 && col === 9) { const c = document.createElement('div'); c.className = 'home-base yellow'; c.style.gridArea = '1 / 10 / 7 / 16'; c.innerHTML = '<div class="home-base-inner"><div class="token-spot"></div><div class="token-spot"></div><div class="token-spot"></div><div class="token-spot"></div></div>'; board.appendChild(c); } continue; }
            if (row > 8 && col > 8) { if (row === 9 && col === 9) { const c = document.createElement('div'); c.className = 'home-base green'; c.style.gridArea = '10 / 10 / 16 / 16'; c.innerHTML = '<div class="home-base-inner"><div class="token-spot"></div><div class="token-spot"></div><div class="token-spot"></div><div class="token-spot"></div></div>'; board.appendChild(c); } continue; }
            if (row > 8 && col < 6) { if (row === 9 && col === 0) { const c = document.createElement('div'); c.className = 'home-base blue'; c.style.gridArea = '10 / 1 / 16 / 7'; c.innerHTML = '<div class="home-base-inner"><div class="token-spot"></div><div class="token-spot"></div><div class="token-spot"></div><div class="token-spot"></div></div>'; board.appendChild(c); } continue; }
            if (row >= 6 && row <= 8 && col >= 6 && col <= 8) { if (row === 6 && col === 6) { const c = document.createElement('div'); c.className = 'center-home'; c.style.gridArea = '7 / 7 / 10 / 10'; board.appendChild(c); } continue; }
            
            const cell = document.createElement('div');
            cell.className = 'cell';
            cell.style.gridArea = `${row + 1} / ${col + 1} / ${row + 2} / ${col + 2}`;
            
            if (row === 7 && col >= 1 && col <= 5) cell.classList.add('home-stretch', 'red');
            else if (col === 7 && row >= 1 && row <= 5) cell.classList.add('home-stretch', 'yellow');
            else if (row === 7 && col >= 9 && col <= 13) cell.classList.add('home-stretch', 'green');
            else if (col === 7 && row >= 9 && row <= 13) cell.classList.add('home-stretch', 'blue');
            else if (row === 6 && col === 1) cell.classList.add('start-cell', 'red');
            else if (row === 1 && col === 8) cell.classList.add('start-cell', 'yellow');
            else if (row === 8 && col === 13) cell.classList.add('start-cell', 'green');
            else if (row === 13 && col === 6) cell.classList.add('start-cell', 'blue');
            else if ((row === 2 && col === 6) || (row === 6 && col === 12) || (row === 12 && col === 8) || (row === 8 && col === 2)) cell.classList.add('safe-star');
            
            board.appendChild(cell);
        }
    }

    cacheHomeBasePositions();
    createTokenDOM();
    updateTokenPositions();
}

function cacheHomeBasePositions() {
    const boardRect = document.getElementById('gameBoard').getBoundingClientRect();
    if (boardRect.width === 0) return;

    gameState.homeBasePositions = {};
    Object.keys(gameState.players).forEach(color => {
        gameState.homeBasePositions[color] = [];
        const spots = document.querySelectorAll(`.home-base.${color.toLowerCase()} .token-spot`);
        spots.forEach((spot) => {
            const spotRect = spot.getBoundingClientRect();
            const leftPx = (spotRect.left - boardRect.left) + (spotRect.width / 2);
            const topPx = (spotRect.top - boardRect.top) + (spotRect.height / 2);
            gameState.homeBasePositions[color].push({
                leftPercent: (leftPx / boardRect.width) * 100,
                topPercent: (topPx / boardRect.height) * 100
            });
        });
    });
}

function createTokenDOM() {
    const board = document.getElementById('gameBoard');
    Object.entries(gameState.players).forEach(([color, player]) => {
        player.tokens.forEach((token, index) => {
            const el = document.createElement('div');
            el.className = `token-wrapper disabled`;
            el.id = `token-${token.id}`;
            el.dataset.color = color;
            el.dataset.index = index;
            el.innerHTML = `<div class="token-visual ${color.toLowerCase()}"></div>`;
            
            el.addEventListener('click', () => {
                if (!gameState.gameActive || gameState.isAnimating || gameState.currentPlayer !== color) return;
                if (!gameState.diceRoll) return;
                
                const p = gameState.players[color];
                if (p.type !== 'local') return;

                // FIX 4: FINISHED tokens are completely unclickable
                if (token.state === 'FINISHED') return;

                if (token.state === 'HOME_BASE' && gameState.diceRoll !== 6) return;
                if (token.state === 'ON_TRACK' && token.trackPosition + gameState.diceRoll > BOARD_CONFIG.TRACK_LENGTH) return;

                executeMoveAnimated(color, index, gameState.diceRoll);
            });
            
            board.appendChild(el);
        });
    });
}

function updateTokenPositions() {
    Object.entries(gameState.players).forEach(([color, player]) => {
        let finishedCount = 0;
        player.tokens.forEach((token, index) => {
            const el = document.getElementById(`token-${token.id}`);
            if (!el) return;
            
            let targetLeftPercent, targetTopPercent;
            
            if (token.state === 'HOME_BASE') {
                const pos = gameState.homeBasePositions[color][index];
                if (pos) {
                    targetLeftPercent = pos.leftPercent;
                    targetTopPercent = pos.topPercent;
                } else {
                    targetLeftPercent = 50; targetTopPercent = 50;
                }
            } else if (token.state === 'ON_TRACK') {
                const coords = PathMapper.getGridCoordinates(token.trackPosition, color);
                targetLeftPercent = (coords.col + 0.5) * (100 / 15);
                targetTopPercent = (coords.row + 0.5) * (100 / 15);
                
                const tokensAtPos = PathMapper.findTokensAtPosition(coords.row, coords.col);
                if (tokensAtPos.length > 1) {
                    const myIdx = tokensAtPos.findIndex(t => t.id === token.id);
                    const angle = myIdx * Math.PI / 2;
                    const radius = 1.2; 
                    targetLeftPercent += Math.cos(angle) * radius;
                    targetTopPercent += Math.sin(angle) * radius;
                }
                
            } else if (token.state === 'FINISHED') {
                // FIX 4: Finished tokens park in the centre and are never interactive
                targetLeftPercent = (7 + 0.5) * (100 / 15);
                targetTopPercent = (7 + 0.5) * (100 / 15);
                targetLeftPercent += (finishedCount * 2) - 3;
                targetTopPercent += (finishedCount * 2) - 3;
                finishedCount++;

                el.style.top = `${targetTopPercent}%`;
                el.style.left = `${targetLeftPercent}%`;
                el.classList.remove('clickable');
                el.classList.add('disabled');
                return; // skip the clickable-feedback block below
            }
            
            el.style.top = `${targetTopPercent}%`;
            el.style.left = `${targetLeftPercent}%`;
            
            // Visual feedback — only for HOME_BASE and ON_TRACK tokens
            if (gameState.currentPlayer === color && gameState.diceRoll && !gameState.isAnimating && gameState.players[color].type === 'local') {
                let valid = false;
                if (token.state === 'HOME_BASE' && gameState.diceRoll === 6) valid = true;
                if (token.state === 'ON_TRACK' && token.trackPosition + gameState.diceRoll <= BOARD_CONFIG.TRACK_LENGTH) valid = true;
                
                if (valid) {
                    el.classList.add('clickable');
                    el.classList.remove('disabled');
                } else {
                    el.classList.remove('clickable');
                    el.classList.add('disabled');
                }
            } else {
                el.classList.remove('clickable');
                el.classList.add('disabled');
            }
        });
    });
}

// ============================================================================
// 5. MOVE EXECUTION
//
// FIX 1 (already done): Exiting HOME_BASE with a 6  → bonus turn.
// FIX 2: Capturing an opponent's token             → bonus turn.
// FIX 3: Rolling a 6 while moving an ON_TRACK token → bonus turn.
// FIX 4: Token reaching TRACK_LENGTH becomes FINISHED and is never moved again.
// ============================================================================

async function executeMoveAnimated(playerColor, tokenIndex, diceRoll) {
    gameState.isAnimating = true;
    gameState.canRoll = false;
    
    const player = gameState.players[playerColor];
    const token = player.tokens[tokenIndex];
    const tokenEl = document.getElementById(`token-${token.id}`);
    
    tokenEl.classList.remove('clickable');

    let earnedBonusTurn = false;
    
    if (token.state === 'HOME_BASE' && diceRoll === 6) {
        // FIX 1: Exiting home on a 6 earns a bonus turn
        earnedBonusTurn = true;

        token.state = 'ON_TRACK';
        token.trackPosition = 0;
        
        tokenEl.classList.remove('moving');
        void tokenEl.offsetWidth;
        tokenEl.classList.add('moving');
        
        updateTokenPositions();
        await new Promise(r => setTimeout(r, 300));
        tokenEl.classList.remove('moving');
        
    } else if (token.state === 'ON_TRACK') {
        // FIX 3: Rolling a 6 on any ON_TRACK token also earns a bonus turn
        if (diceRoll === 6) {
            earnedBonusTurn = true;
        }

        const startPos = token.trackPosition;
        const endPos = startPos + diceRoll;
        
        // Hop 1 square at a time
        for (let pos = startPos + 1; pos <= endPos; pos++) {
            token.trackPosition = pos;

            // FIX 4: Mark token as FINISHED exactly when it reaches TRACK_LENGTH
            if (pos === BOARD_CONFIG.TRACK_LENGTH) {
                token.state = 'FINISHED';
            }
            
            tokenEl.classList.remove('moving');
            void tokenEl.offsetWidth;
            tokenEl.classList.add('moving');
            
            updateTokenPositions();
            await new Promise(r => setTimeout(r, 400));
        }
        tokenEl.classList.remove('moving');
        
        // FIX 2: Capture check — only when the token is still on the track (not finished)
        if (token.state !== 'FINISHED') {
            const collision = CollisionManager.handleCollision(token, playerColor, token.trackPosition);
            if (collision.captured) {
                earnedBonusTurn = true; // FIX 2: capture earns a bonus turn
                updateTokenPositions();
                await new Promise(r => setTimeout(r, 300));
            }
        }
    }
    
    gameState.diceRoll = null;
    gameState.isAnimating = false;
    
    if (checkGameWin()) return;

    if (earnedBonusTurn) {
        // Same player rolls again — do NOT switch turn
        gameState.canRoll = true;
        updatePlayerStatus();
        updateTokenPositions();
        if (player.type === 'ai') {
            setTimeout(executeAITurn, 900);
        }
    } else {
        switchTurn();
    }
}

// ============================================================================
// 6. AI LOGIC
// ============================================================================

class AIEngine {
    static evaluateAiTurn(color, diceRoll) {
        const myTokens = gameState.players[color].tokens;
        let opponentTokens = [];
        
        Object.entries(gameState.players).forEach(([oppColor, opp]) => {
            if (oppColor !== color) {
                opponentTokens = opponentTokens.concat(opp.tokens.filter(t => t.state === 'ON_TRACK'));
            }
        });
        
        const moveOptions = [];
        
        for (let i = 0; i < myTokens.length; i++) {
            const token = myTokens[i];

            // FIX 4: AI never considers FINISHED tokens
            if (token.state === 'FINISHED') continue;
            if (token.state === 'HOME_BASE' && diceRoll !== 6) continue;
            
            let newTrackPos = token.trackPosition + diceRoll;
            if (token.state === 'HOME_BASE' && diceRoll === 6) newTrackPos = 0;
            if (newTrackPos > BOARD_CONFIG.TRACK_LENGTH) continue;
            
            // Priority 1: Kill
            const collision = CollisionManager.handleCollision(token, color, newTrackPos);
            if (collision.captured) {
                moveOptions.push({ tokenIndex: i, priority: 1, score: 1000 });
                continue;
            }
            
            // Priority 2: Score (reach home)
            if (newTrackPos === BOARD_CONFIG.TRACK_LENGTH) {
                moveOptions.push({ tokenIndex: i, priority: 2, score: 900 });
                continue;
            }
            
            // Priority 4: Deploy from home
            if (token.state === 'HOME_BASE' && diceRoll === 6) {
                moveOptions.push({ tokenIndex: i, priority: 4, score: 500 });
                continue;
            }
            
            // Priority 5: Advance furthest token
            if (token.state === 'ON_TRACK') {
                moveOptions.push({ tokenIndex: i, priority: 5, score: 100 + token.trackPosition });
            }
        }
        
        if (moveOptions.length > 0) {
            moveOptions.sort((a, b) => {
                if (a.priority !== b.priority) return a.priority - b.priority;
                return b.score - a.score;
            });
            return moveOptions[0];
        }
        return null;
    }
}

// ============================================================================
// 7. GAME FLOW
// ============================================================================

function switchTurn() {
    const currentIndex = gameState.playerOrder.indexOf(gameState.currentPlayer);
    const nextIndex = (currentIndex + 1) % gameState.playerOrder.length;
    gameState.currentPlayer = gameState.playerOrder[nextIndex];
    gameState.canRoll = true;
    gameState.diceRoll = null;
    
    updatePlayerStatus();
    updateTokenPositions(); 
    
    const currentPlayer = gameState.players[gameState.currentPlayer];
    if (currentPlayer.type === 'ai') {
        setTimeout(executeAITurn, 800);
    }
}

async function executeAITurn() {
    if (!gameState.gameActive || gameState.isAnimating) return;
    
    gameState.diceRoll = Math.floor(Math.random() * 6) + 1;
    gameState.canRoll = false;
    updatePlayerStatus();
    
    await new Promise(r => setTimeout(r, 600)); 
    
    const bestMove = AIEngine.evaluateAiTurn(gameState.currentPlayer, gameState.diceRoll);
    
    if (bestMove) {
        await executeMoveAnimated(gameState.currentPlayer, bestMove.tokenIndex, gameState.diceRoll);
    } else {
        gameState.diceRoll = null;
        switchTurn();
    }
}

function checkGameWin() {
    for (const color of gameState.playerOrder) {
        const player = gameState.players[color];
        if (player.tokens.every(t => t.state === 'FINISHED')) {
            gameState.gameActive = false;
            const winScreen = document.getElementById('winScreen');
            const winTitle = document.getElementById('winTitle');
            const winMessage = document.getElementById('winMessage');
            
            winTitle.style.color = `var(--color-${color.toLowerCase()})`;
            winMessage.textContent = `${color} has won the game!`;
            winScreen.classList.add('active');
            return true;
        }
    }
    return false;
}

function updatePlayerStatus() {
    const currentPlayerEl = document.getElementById('currentPlayer');
    if (!gameState) return;
    
    const player = gameState.players[gameState.currentPlayer];
    const playerType = player.type === 'ai' ? 'AI' : 'You';
    
    currentPlayerEl.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
            <div style="width: 18px; height: 18px; background: var(--color-${gameState.currentPlayer.toLowerCase()}); border-radius: 50%; border: 2px solid #333;"></div>
            <span>Turn: <strong style="color: var(--color-${gameState.currentPlayer.toLowerCase()})">${gameState.currentPlayer}</strong> (${playerType})</span>
        </div>
    `;
    
    const diceDisplay = document.getElementById('diceDisplay');
    diceDisplay.textContent = gameState.diceRoll ? gameState.diceRoll : '-';
    
    const rollBtn = document.getElementById('rollDice');
    rollBtn.disabled = !gameState.canRoll || player.type !== 'local' || !gameState.gameActive || gameState.isAnimating;
}

// ============================================================================
// 8. INITIALIZATION & UI BINDING
// ============================================================================

window.addEventListener('resize', () => {
    if (gameState && gameState.gameActive) {
        cacheHomeBasePositions();
        updateTokenPositions();
    }
});

document.addEventListener('DOMContentLoaded', () => {
    // --- NOIR VIDEO BACKGROUND LOGIC ---
    const videos = [
        './ludo/Cityscape_fog_lights_flicker_smoke_202605171926.mp4',
        './ludo/Make_smoke_move_lights_flicker_202605171908.mp4',
        './ludo/Make_smoke_move_lights_flicker_202605171912.mp4'
    ];
    let currentVideoIndex = 0;
    const bgVideo1 = document.getElementById('bgVideo1');
    const bgVideo2 = document.getElementById('bgVideo2');
    const videoContainer = document.getElementById('videoContainer');
    
    if (bgVideo1 && bgVideo2) {
        bgVideo1.playbackRate = 0.7;
        bgVideo2.playbackRate = 0.7;
        let activeVideo = bgVideo1;
        let nextVideo = bgVideo2;

        function playNextVideo() {
            currentVideoIndex = (currentVideoIndex + 1) % videos.length;
            nextVideo.src = videos[currentVideoIndex];
            nextVideo.playbackRate = 0.7;
            nextVideo.play().then(() => {
                activeVideo.classList.remove('active-video');
                nextVideo.classList.add('active-video');
                
                // Swap references for the next iteration
                const temp = activeVideo;
                activeVideo = nextVideo;
                nextVideo = temp;
            }).catch(e => console.log('Video transition error:', e));
        }

        // Init first video
        activeVideo.src = videos[0];
        activeVideo.play().catch(e => console.log('Video auto-play blocked:', e));

        bgVideo1.addEventListener('ended', playNextVideo);
        bgVideo2.addEventListener('ended', playNextVideo);
    }
    // -----------------------------------

    // --- BACKGROUND MUSIC ---
    const bgMusic = document.getElementById('bgMusic');
    if (bgMusic) {
        bgMusic.volume = 0.2;
        
        const startMusic = () => {
            if (bgMusic.paused) {
                bgMusic.play().then(() => {
                    window.removeEventListener('click', startMusic);
                    window.removeEventListener('keydown', startMusic);
                    window.removeEventListener('touchstart', startMusic);
                }).catch(e => console.log('Audio play error:', e));
            }
        };

        // Attempt autoplay
        startMusic();

        // Fallbacks for autoplay policies
        window.addEventListener('click', startMusic);
        window.addEventListener('keydown', startMusic);
        window.addEventListener('touchstart', startMusic);
    }
    // -----------------------------------

    const mainMenu = document.getElementById('mainMenu');
    const gameScreen = document.getElementById('gameScreen');
    const startGameBtn = document.getElementById('startGameBtn');
    const rollBtn = document.getElementById('rollDice');
    const backToMenuBtn = document.getElementById('backToMenu');
    const playerCountSelect = document.getElementById('playerCount');
    const winScreen = document.getElementById('winScreen');
    const winBackBtn = document.getElementById('winBackBtn');
    
    playerCountSelect.addEventListener('change', (e) => {
        const count = parseInt(e.target.value);
        document.getElementById('configCardRED').classList.remove('disabled');
        document.getElementById('configCardYELLOW').classList.add('disabled');
        document.getElementById('configCardGREEN').classList.add('disabled');
        document.getElementById('configCardBLUE').classList.add('disabled');
        
        if (count >= 2) document.getElementById('configCardGREEN').classList.remove('disabled');
        if (count >= 3) document.getElementById('configCardYELLOW').classList.remove('disabled');
        if (count === 4) document.getElementById('configCardBLUE').classList.remove('disabled');
    });

    startGameBtn.addEventListener('click', () => {
        const count = parseInt(playerCountSelect.value);
        gameState = initializeGameState(count);
        
        const transitionOverlay = document.getElementById('transitionOverlay');
        if (transitionOverlay) {
            transitionOverlay.classList.add('active');
            
            setTimeout(() => {
                mainMenu.classList.remove('active');
                winScreen.classList.remove('active');
                if (videoContainer) videoContainer.style.display = 'none';
                gameScreen.classList.add('active');
                
                renderGameBoard();
                updatePlayerStatus();
                
                setTimeout(() => {
                    transitionOverlay.classList.remove('active');
                    if (gameState.players[gameState.currentPlayer].type === 'ai') {
                        setTimeout(executeAITurn, 1000);
                    }
                }, 100);
            }, 800);
        } else {
            mainMenu.classList.remove('active');
            winScreen.classList.remove('active');
            if (videoContainer) videoContainer.style.display = 'none';
            gameScreen.classList.add('active');
            
            setTimeout(() => {
                renderGameBoard();
                updatePlayerStatus();
                if (gameState.players[gameState.currentPlayer].type === 'ai') {
                    setTimeout(executeAITurn, 1000);
                }
            }, 50);
        }
    });
    
    rollBtn.addEventListener('click', () => {
        if (!gameState.canRoll || gameState.isAnimating) return;
        const player = gameState.players[gameState.currentPlayer];
        if (player.type !== 'local') return;
        
        gameState.diceRoll = Math.floor(Math.random() * 6) + 1;
        gameState.canRoll = false;
        updatePlayerStatus();
        updateTokenPositions();
        
        const validMoves = player.tokens.some(t => {
            // FIX 4: FINISHED tokens never count as valid moves
            if (t.state === 'FINISHED') return false;
            if (t.state === 'HOME_BASE' && gameState.diceRoll === 6) return true;
            if (t.state === 'ON_TRACK' && t.trackPosition + gameState.diceRoll <= BOARD_CONFIG.TRACK_LENGTH) return true;
            return false;
        });
        
        if (!validMoves) {
            setTimeout(() => {
                gameState.diceRoll = null;
                switchTurn();
            }, 1000);
        }
    });
    
    const resetToMenu = () => {
        const transitionOverlay = document.getElementById('transitionOverlay');
        if (transitionOverlay) {
            transitionOverlay.classList.add('active');
            setTimeout(() => {
                gameScreen.classList.remove('active');
                winScreen.classList.remove('active');
                if (videoContainer) videoContainer.style.display = 'block';
                mainMenu.classList.add('active');
                gameState = null;
                setTimeout(() => transitionOverlay.classList.remove('active'), 100);
            }, 800);
        } else {
            gameScreen.classList.remove('active');
            winScreen.classList.remove('active');
            if (videoContainer) videoContainer.style.display = 'block';
            mainMenu.classList.add('active');
            gameState = null;
        }
    };
    
    backToMenuBtn.addEventListener('click', resetToMenu);
    winBackBtn.addEventListener('click', resetToMenu);
});