# Chutes and Ladders (Multiplayer)

A super basic, two-player, turn-based Chutes and Ladders game. Players connect from separate browser tabs or devices, take turns rolling a die, and race to square 100. The board is drawn on an HTML canvas, and all gameplay is handled by a Node.js server using Socket.IO.

## Tech Stack

- Node.js
- Express (serves the frontend files)
- Node HTTP server (created from the Express app)
- Socket.IO (real-time communication)
- HTML, CSS, and browser JavaScript
- Canvas (board and token graphics)

## How to Run

```bash
npm install
node app.js
```

Then open `http://localhost:6767` in two separate browser tabs (or two devices on the same network). The port can be changed with the `PORT` environment variable.

## Project Structure

```
app.js              Server: game state, rules, Socket.IO events
public/
  index.html        Game page
  client.js         Socket.IO client, interface updates, canvas drawing
  style.css         Styling
README.md           This design document
```

---

## Design Document

### What is the game?

Chutes and Ladders on a 10x10 board numbered 1 to 100 in a snake pattern (square 1 at the bottom-left, rows alternating direction). Landing on the bottom of a ladder moves you up. Landing on the head of a chute moves you down. Ladders are drawn as green lines and chutes as red lines.

### What is the objective?

Be the first player to land exactly on square 100.

### Rules

- Each turn, the active player rolls one six-sided die. The server rolls it, not the browser.
- The player moves forward by the number rolled.
- If the new square has a ladder or chute, the player is moved to the other end of it.
- If a roll would take a player past 100, the player stays where they are and the turn passes.
- Players start off the board at position 0.
- Player 1 always goes first.

### How many players are required?

Exactly two (minimum 2, maximum 2).

### Is it turn-based or real-time?

Turn-based.

### How does a player join?

A player enters a name and clicks **Join Game**, which sends a `joinGame` request. The server creates a player object containing the socket ID, a sanitized display name (trimmed, capped at 16 characters, defaulting to "Player"), a player number (1 or 2), and a position.

Players are identified by their **socket ID**. Nothing the user types is used as an authoritative ID.

### Late joining, extra connections, and spectators

- Joining is only allowed during the `waiting` phase, so there is no late joining once a match has started.
- A third connection can load the page and see the board, but their join request is rejected with "This game is full!" and they cannot take any action.

### What state exists on the server?

The server holds the single official game state in memory:

| Field | Meaning |
|---|---|
| `phase` | `waiting`, `playing`, or `gameOver` |
| `players` | Array of `{ id, name, number, position }` |
| `turnIndex` | Index into `players` of whose turn it is |
| `winner` | Player number of the winner, or `null` |
| `lastRoll` | `{ playerNumber, roll, from, to, jumpedTo }` for the most recent roll |

The chute and ladder layout (`jumps`) also lives on the server and is sent to each client when it connects, so there is one source of truth for the board.

### What input does each client send?

Clients only send requests. They never send positions, results, or turn information.

- `joinGame` with a display name
- `rollDice` with no data
- `resetGame` with no data

### What actions can be rejected?

Rejected actions leave the game state unchanged. The requesting player receives an `actionRejected` message explaining why.

| Action | Rejected when |
|---|---|
| `joinGame` | The player already joined, the game is not in `waiting`, or two players are already seated |
| `rollDice` | The game is not in `playing`, the socket is not a player, or it is not that player's turn |
| `resetGame` | The game is not in `gameOver`, or the socket is not a player |

Malformed data is handled safely. For example, a non-string name becomes the default name. Every handler is wrapped in `try/catch` so unexpected events cannot crash the server.

### Socket.IO events

| Event | Direction | Purpose |
|---|---|---|
| `boardConfig` | Server to one client | Sends the chute and ladder layout on connection |
| `joinGame` | Client to server | Request to become a player |
| `playerAssigned` | Server to one client | Confirms the player's number |
| `gameStarted` | Server to all | Announces the official start |
| `rollDice` | Client to server | Request to roll the die |
| `stateUpdate` | Server to all | Sends the complete current game state |
| `actionRejected` | Server to one client | Explains why an action was refused |
| `gameOver` | Server to all | Reports the winner |
| `resetGame` | Client to server | Request a rematch |
| `gameReset` | Server to all | Announces the reset |
| `playerLeft` | Server to all | Reports that a player disconnected |

**Update approach:** after every accepted change, the server broadcasts the **complete current state** with `stateUpdate`. The client redraws everything from that state. Events like `gameStarted`, `gameOver`, `gameReset`, and `playerLeft` are announcements that accompany the state update. The client identifies itself by comparing its own `socket.id` to the player list in the state.

### Game phases

```
waiting ──(2nd player joins)──► playing ──(a player reaches 100)──► gameOver
   ▲                              │                                    │
   │                              │ (a player disconnects)             │ (resetGame)
   └──────────────────────────────┘                                    ▼
                                                                    playing
```

- **waiting:** fewer than two players are connected. The interface shows how many players have joined out of two.
- **playing:** the server tracks whose turn it is. Only that player can roll.
- **gameOver:** a winner is stored. Gameplay actions are rejected until a reset.

### How does the game start?

The server starts the match automatically when the second player joins. It sets the phase to `playing`, gives Player 1 the first turn, and announces the start with `gameStarted` followed by a `stateUpdate`. Browsers never start the game on their own.

### What happens on each turn?

When the server receives `rollDice`, it validates the request, in this order:

1. The game is in the `playing` phase.
2. The requesting socket belongs to a player.
3. It is that player's turn.

If valid, the server rolls the die, moves the player, applies any chute or ladder, and records `lastRoll`. It then checks for a win. If nobody has won, the turn passes to the other player. Finally, the server broadcasts the new state.

Because the server checks the turn on every request, players cannot act out of turn by editing browser code, emitting events manually, repeating events, or refreshing the page.

### How does the game end?

When a player's position equals exactly 100, the server sets the phase to `gameOver`, stores the winner, and emits `gameOver` along with the final `stateUpdate`. Every client shows the same result. No further rolls are accepted.

### How does it reset?

After a game ends, either player can click **Play Again**. The server verifies the request, then resets both positions to 0, sets the phase to `playing`, gives Player 1 the first turn, clears the winner and last roll, emits `gameReset`, and broadcasts the new state. Both players stay seated and a new match begins immediately.

### What happens when a player disconnects?

Closing the tab, refreshing, or losing the connection all count as a disconnect.

The rule: **the match is cancelled and reset to `waiting`.**

- The disconnected socket is removed from the player list.
- The remaining player is kept, renumbered as Player 1, and moved back to position 0.
- All other match data (turn, winner, last roll) is cleared.
- The server emits `playerLeft` and broadcasts the new state.
- A new player can then join and start a fresh match.

This prevents the game from getting stuck waiting on someone who is gone.

### Interface

The game page shows:

- Connection status
- Which player this browser controls (name, number, and token color)
- Waiting, playing, and game-over status
- Whose turn it is, and whether the local player may roll (the Roll button is disabled otherwise)
- A description of the last roll, including any chute or ladder
- Rejection messages when an action is refused
- Notices when a game resets or a player leaves
- The canvas board, with both player tokens

Player names are inserted with `textContent`, never `innerHTML`, so user-entered text cannot inject markup.

---

## Testing Checklist

1. Open two tabs, join in both, and confirm the game starts automatically.
2. Roll in the active tab and confirm both tabs update.
3. Try rolling in the other tab and confirm "Wait your turn!" appears and nothing changes.
4. Open a third tab and try to join. It should be rejected as full.
5. Emit invalid data from the browser console, such as `socket.emit('joinGame', {a: 1})`, and confirm the server stays up.
6. Close one tab mid-game and confirm the other returns to waiting with a "player left" notice.
7. Join with a new tab and confirm a fresh match starts.
8. Play to square 100, confirm both tabs show the same winner, then click **Play Again** and confirm the board resets.

## Possible Bonus Ideas

- Dice roll animation
- Player-chosen token colors
- Win counter across rematches
- Nicer chute and ladder artwork on the canvas