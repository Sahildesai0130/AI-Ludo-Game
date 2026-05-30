# Advanced Ludo Game - Architecture & Implementation Guide

## Overview
A production-grade, vanilla JavaScript Ludo game implementation with **multi-token state management** and **rule-based AI opponent**. Built with zero external dependencies using ES6+ and CSS Grid.

---

## Table of Contents
1. [Architecture](#architecture)
2. [Game State Management](#game-state-management)
3. [Path & Collision System](#path--collision-system)
4. [Rule-Based AI Engine](#rule-based-ai-engine)
5. [API Reference](#api-reference)
6. [Customization Guide](#customization-guide)

---

## Architecture

### High-Level Structure

```
┌─────────────────────────────────────────────────────┐
│                   HTML / UI Layer                    │
│  (15x15 Grid, Token Display, Game Log)              │
└────────────────┬────────────────────────────────────┘
                 │
┌────────────────▼────────────────────────────────────┐
│              Event Handlers / Input                  │
│  (Roll Dice, Token Selection, AI Trigger)           │
└────────────────┬────────────────────────────────────┘
                 │
┌────────────────▼────────────────────────────────────┐
│         Core Game Engine & AI Logic                  │
│  • AIEngine (5-tier priority system)                │
│  • PathMapper (position calculations)               │
│  • CollisionManager (token capture)                 │
│  • moveToken(), switchTurn()                        │
└────────────────┬────────────────────────────────────┘
                 │
┌────────────────▼────────────────────────────────────┐
│          Game State (Data Model)                     │
│  • Player tokens with positions                     │
│  • Current game flags                               │
│  • Move history/logs                                │
└─────────────────────────────────────────────────────┘
```

### Separation of Concerns

| Module | Responsibility |
|--------|-----------------|
| **GameState** | Single source of truth for game data |
| **PathMapper** | Position tracking and distance calculations |
| **CollisionManager** | Opponent capture logic |
| **AIEngine** | Intelligent move selection |
| **Core Functions** | Turn management, movement, win conditions |
| **UI Functions** | Rendering and user feedback |

---

## Game State Management

### State Structure

```javascript
gameState = {
    currentPlayer: 'RED' | 'GREEN',
    diceRoll: number,
    canRoll: boolean,
    gameActive: boolean,
    
    players: {
        RED: {
            color: 'red',
            tokens: [
                {
                    id: 'R1',
                    state: 'HOME_BASE' | 'ON_TRACK' | 'FINISHED',
                    position: -1,              // Grid position (unused, for future)
                    trackPosition: 0-52        // Position on circular track
                },
                // ... 3 more tokens
            ]
        },
        GREEN: {
            // Same structure as RED
        }
    },
    
    log: [
        { message, type, timestamp },
        // ... game log entries
    ]
}
```

### Token States

| State | Meaning |
|-------|---------|
| **HOME_BASE** | Token hasn't been deployed yet |
| **ON_TRACK** | Token is moving around the board (0-51) |
| **FINISHED** | Token completed the track successfully |

### Multi-Token Management

Each player has **4 independent tokens** with separate:
- Position tracking (0-51 on the circular track)
- State management (HOME_BASE → ON_TRACK → FINISHED)
- Collision detection per token

---

## Path & Collision System

### PathMapper Class

Converts between **track indices** (0-51, circular path) and **grid coordinates** (15x15 board).

#### Key Methods

##### `PathMapper.getGridCoordinates(trackPosition)`
Converts a circular track position to 2D grid coordinates.

```javascript
// Example:
PathMapper.getGridCoordinates(0)   // → {row: 0, col: 0}
PathMapper.getGridCoordinates(15)  // → {row: 1, col: 14}
PathMapper.getGridCoordinates(29)  // → {row: 14, col: 14}
PathMapper.getGridCoordinates(44)  // → {row: 0, col: 0}
```

##### `PathMapper.getDistance(fromPos, toPos)`
Calculates minimum steps between two positions on the circular track.

```javascript
// Example: Distance from position 48 to position 5
PathMapper.getDistance(48, 5)  // → 9 steps
```

##### `PathMapper.findTokensAtPosition(row, col)`
Finds all tokens currently at a specific grid cell.

```javascript
const tokens = PathMapper.findTokensAtPosition(7, 7);
// Returns: [{id: 'R1', playerColor: 'RED'}, ...]
```

### CollisionManager Class

Handles token captures when landing on opponent tokens.

#### `CollisionManager.handleCollision(token, playerColor, newTrackPosition)`

Executes when a token lands on a cell:
1. Checks for opponent tokens at the landing position
2. If collision detected: resets opponent token to HOME_BASE
3. Returns capture information

```javascript
const result = CollisionManager.handleCollision(token, 'GREEN', 15);
// Returns: {
//   captured: true | false,
//   capturedToken: {id: 'R1', playerColor: 'RED'} | null
// }
```

---

## Rule-Based AI Engine

### AIEngine Class

Sophisticated move evaluation using a **5-tier priority hierarchy**.

### Priority System

```
PRIORITY 1: KILL SHOT (Score: 1000+)
├─ If move captures opponent token → execute immediately
│
PRIORITY 2: SCORING (Score: 900+)
├─ Move token to FINISHED state
│
PRIORITY 3: ESCAPE DANGER (Score: 700+)
├─ If threatened (opponent within 6 steps)
├─ Move away from threat
│
PRIORITY 4: DEPLOY (Score: 500)
├─ Roll = 6 and token in HOME_BASE
├─ Deploy new token to track
│
PRIORITY 5: PROGRESS (Score: 100+)
└─ Move furthest advanced token forward
```

### Main Evaluation Function

#### `AIEngine.evaluateAiTurn(diceRoll)`

**Purpose**: Analyzes current game state and selects optimal move.

**Returns**:
```javascript
{
    tokenId: 'G1',                          // Token to move
    tokenIndex: 0,                          // Index in tokens array
    moveType: 'KILL_SHOT' | 'SCORING' | ... // Move classification
    priority: 1,                            // Priority level (1-5)
    score: 1050,                            // Weighted score
    reason: "Kill shot - capture RED token", // Human-readable reason
    newPosition: 25                         // Resulting track position
}
```

**Usage**:
```javascript
const roll = 4;
const bestMove = AIEngine.evaluateAiTurn(roll);

if (bestMove) {
    moveToken('GREEN', bestMove.tokenIndex, roll);
    addLog(bestMove.reason);
}
```

### Supporting Evaluation Methods

#### `AIEngine.detectThreat(token, opponentTokens)`
Identifies if a token is threatened by opponent.

```javascript
const threat = AIEngine.detectThreat(greenToken, redTokens);
// Returns: {
//   isThreatened: true | false,
//   threatDistance: 3,
//   threatToken: {...}
// }
```

#### `AIEngine.calculateThreatDistance(trackPosition, opponentTokens)`
Finds minimum distance to nearest opponent.

```javascript
const minDist = AIEngine.calculateThreatDistance(25, redTokens);
// Returns: 5 (steps to nearest opponent)
```

#### `AIEngine.selectBestMove(moveOptions)`
Sorts moves by priority and score to determine winner.

---

## API Reference

### Core Game Functions

#### `initializeGameState()`
Creates fresh game state with 4 tokens per player.

#### `moveToken(playerColor, tokenIndex, diceRoll)`
Executes a token move. Handles:
- HOME_BASE deployment (if roll = 6)
- ON_TRACK movement
- Collision detection
- FINISHED state transition

```javascript
const success = moveToken('RED', 0, 4);
// Moves RED's first token 4 steps forward
```

#### `switchTurn()`
Switches between RED (human) and GREEN (AI).
Triggers AI execution if it's GREEN's turn.

#### `executeAITurn()`
Rolls dice, evaluates best move, and executes.
Called automatically after RED's turn.

#### `rollDice()`
Returns random number 1-6.

#### `checkGameWin()`
Checks if any player has all 4 tokens FINISHED.

---

### Utility Functions

#### `addLog(message, type)`
Adds timestamped log entry for debugging/UI.

```javascript
addLog("RED moved token R1 to position 15", 'player');
addLog("GREEN: Kill shot opportunity", 'ai');
```

#### `renderGameBoard()`
Renders 15x15 CSS Grid with 225 cells.

#### `placeTokensOnBoard()`
Updates token positions on visual board.

#### `updateUI()`
Refreshes all UI elements.

---

## Customization Guide

### Adjusting Difficulty

Modify AI weighting in `AIEngine.evaluateAiTurn()`:

```javascript
// Make AI more aggressive (higher kill scores)
if (collision.captured) {
    moveOptions.push({
        // ... other properties
        score: 2000 + diceRoll,  // ← Increase from 1000
        // ...
    });
}

// Make AI play safer (lower progress scores)
bestProgressMove = {
    // ... other properties
    score: 50 + token.trackPosition,  // ← Decrease from 100+
    // ...
};
```

### Changing Board Size

Update `BOARD_CONFIG`:

```javascript
const BOARD_CONFIG = {
    BOARD_SIZE: 20,           // Change from 15
    TOTAL_CELLS: 400,         // 20 x 20
    TRACK_LENGTH: 80,         // Adjust for new perimeter
    // ... other adjustments
};
```

### Adding Token Styling

Customize in `styles.css`:

```css
.token.red {
    background: linear-gradient(135deg, #ff6b6b 0%, #ee5a6f 100%);
    /* Adjust colors as needed */
}
```

### Implementing Multiplayer

Replace `executeAITurn()` with human input handler:

```javascript
function executePlayerTurn(playerColor) {
    // Allow player to select token and move
    // Update gameState accordingly
    // Call switchTurn() when done
}
```

### Adding Special Rules

Extend `moveToken()` with custom logic:

```javascript
function moveToken(playerColor, tokenIndex, diceRoll) {
    // ... existing code ...
    
    // Custom rule: Double move on doubles
    if (diceRoll === 6) {
        gameState.canRoll = true;  // Allow another roll
        addLog(`${playerColor} rolled a 6! Roll again!`);
    }
}
```

---

## Performance Notes

- **Token Tracking**: O(1) lookup per token (array indexing)
- **Collision Detection**: O(n) where n = tokens on board (typically ≤ 8)
- **AI Evaluation**: O(n × m) where n = GREEN tokens (4), m = evaluation criteria (5 tiers)
- **Grid Rendering**: 225 cells rendered once on init, updated incrementally

**Optimizations**:
- Path mapping uses bitwise operations for speed
- Token collision checks only scan active ON_TRACK tokens
- AI evaluation short-circuits at each priority tier

---

## Testing Checklist

- [ ] Game initializes with 4 RED, 4 GREEN tokens in HOME_BASE
- [ ] Rolling 6 deploys a token
- [ ] Token movement calculation is accurate
- [ ] Collision detection captures opponent token
- [ ] AI selects Kill Shot when available
- [ ] AI prioritizes threats correctly
- [ ] Game ends when all tokens are FINISHED
- [ ] UI updates smoothly with animations
- [ ] Game log captures all actions

---

## Future Enhancements

1. **Networking**: Multiplayer mode with WebSockets
2. **State Persistence**: Save/load game to localStorage
3. **Advanced AI**: Minimax algorithm with game tree evaluation
4. **Animations**: Smooth token transitions with CSS/requestAnimationFrame
5. **Accessibility**: ARIA labels and keyboard navigation
6. **Mobile Support**: Touch events and responsive layout

---

## License & Credits

Built with vanilla JavaScript (ES6+), HTML5, and CSS Grid.
No external dependencies. Production-ready code.
