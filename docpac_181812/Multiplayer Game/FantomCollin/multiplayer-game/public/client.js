const socket = io(); // socket defined
let state = null; // game state is initially defined
let jumps = {}; // jumps is created

// Defines the callback for getting HTML elements (looks nicer than a wall of getElementById()s)
const $ = (id) => document.getElementById(id);

// Listens for a click on the join button
$('joinButton').addEventListener('click', () => {
    // When clicked, the inputed name is sent in a request to the server
    socket.emit('joinGame', $('nameInput').value);
});

// Listens for a click on the roll button
$('rollButton').addEventListener('click', () => {
    socket.emit('rollDice'); //on click, the action is sent in a request to the server
});

// Listens for a click on the reset button
$('resetButton').addEventListener('click', () => {
    socket.emit('resetGame'); // On click, the action is sent in a request to the server
});

// listens for the boardConfig event and receives it as "data" andstores it to "jumps" 
socket.on('boardConfig', (data) => {
    jumps = data; draw(); // redraws the board with the given jumps
});

/* Listens for the stateUpdate and takes it as "s", 
then stores the game state and clears any error message.
Finally, updates the page to reflect the new state */
socket.on('stateUpdate', (s) => { state = s; $('error').textContent = ''; render(); });

// listens for a gameStarted event and clears any notices
socket.on('gameStarted', () => { $('notice').textContent = ''; });

// listens for a gameReset event. upon a game reset, a notice is outputed
socket.on('gameReset', () => { $('notice').textContent = 'Game reset. New match!'; });

// listens for a playerLeft event. upon a player leaving, a notice is logged
socket.on('playerLeft', () => {
    $('notice').textContent = 'A player left, so the match was cancelled.';
});

// on actionRejected, an error is given in text to the user
socket.on('actionRejected', (msg) => {
    $('error').textContent = msg;
});

// On connect, status is updated
socket.on('connect', () => {
    $('status').textContent = 'Connected!';
});

// on disconnect, status is also updated
socket.on('disconnect', () => {
    $('status').textContent = 'Disconnected!';
});

// defines the render function
function render() {
    // if theres no state, nothing happens
    if (!state) return;
    // if there is a state:
    const me = state.players.find(p => p.id === socket.id); // Players are stored
    const active = state.players[state.turnIndex]; // defines the player whos turn it is
    // this is only true if the state is "playing", if an active player exists, and that player is active in this socket
    const myTurn = state.phase === 'playing' && active && active.id === socket.id; 

    $('join').hidden = !!me; // hides the join button if the browser has joined the game
    $('you').textContent = me // shows the user who they are and details about them in the game
        ? `You are ${me.name} (Player ${me.number}, ${me.number === 1 ? 'Blue' : 'Red'})`
        : 'You are not in the game.'; // or if theyre not in the game entirely

    // sets an empty string to be changed depending on the game state
    let status = '';
    if (state.phase === 'waiting') { // If the state is "waiting", status is updated accordingly
        status = `Waiting for players (${state.players.length}/2)`;
    } else if (state.phase === 'playing') { //  if the state is "playing", status is updated accordingly
        status = myTurn ? 'Your turn! Roll the dice.' : `Waiting for ${active.name} to roll...`;
    } else { // finds and stores the winner by their number and updates status accordingly
        const w = state.players.find(p => p.number === state.winner);
        status = `Game over! ${w ? w.name : 'Someone'} wins!`;
    }
    // sets the status element to whatever status has been set to
    $('status').textContent = status;

    // sets "r" to the lastRoll
    const r = state.lastRoll;
    if (r) { // if roll exists:
        const who = state.players.find(p => p.number === r.playerNumber); // 
        let line = `${who ? who.name : 'Player'} rolled a ${r.roll}.`;
        if (r.to === r.from) line += ' Too high, so they stay put.';
        if (r.jumpedTo) line += r.jumpedTo > r.to ? ` Ladder! ${r.to} → ${r.jumpedTo}` : ` Chute! ${r.to} → ${r.jumpedTo}`;
        $('info').textContent = line;
    } else {
        $('info').textContent = '';
    }

    $('rollButton').disabled = !myTurn;
    $('resetButton').hidden = !(state.phase === 'gameOver' && me);
    draw();
};
const CELL = 60;
const canvas = $('board');
const ctx = canvas.getContext('2d');

function squareCenter(n) {
    const row = Math.floor((n - 1) / 10);
    const col = row % 2 === 0 ? (n - 1) % 10 : 9 - ((n - 1) % 10);
    return { x: col * CELL + CELL / 2, y: (9 - row) * CELL + CELL / 2 };
}

function draw() {
    ctx.clearRect(0, 0, 600, 600);

    for (let n = 1; n <= 100; n++) {
        const c = squareCenter(n);
        ctx.fillStyle = n % 2 ? '#f5e6c8' : '#e8d3a2';
        ctx.fillRect(c.x - CELL / 2, c.y - CELL / 2, CELL, CELL);
        ctx.strokeStyle = '#999';
        ctx.strokeRect(c.x - CELL / 2, c.y - CELL / 2, CELL, CELL);
        ctx.fillStyle = '#555';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(n, c.x - CELL / 2 + 3, c.y - CELL / 2 + 3);
    }

    for (const [from, to] of Object.entries(jumps)) {
        const a = squareCenter(Number(from));
        const b = squareCenter(to);
        ctx.strokeStyle = to > from ? 'green' : 'red';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
    }

    if (!state) return;
    const colors = ['#2980b9', '#fa0000'];
    state.players.forEach((p, i) => {
        if (p.position < 1) return;
        const c = squareCenter(p.position);
        ctx.fillStyle = colors[i];
        ctx.beginPath();
        ctx.arc(c.x + (i ? 10 : -10), c.y + 8, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1;
        ctx.stroke();
    });
};

