const socket = io();
let state = null;
let jumps = {};

const $ = (id) => document.getElementById(id);

$('joinButton').addEventListener('click', () => {
    socket.emit('joinGame', $('nameInput').value)
});
$('rollButton').addEventListener('click', () => {
    socket.emit('rollDice');
});
$('resetButton').addEventListener('click', () => {
    socket.emit('resetGame');
});

socket.on('boardConfig', (data) => {
    jumps = data; draw();
});

socket.on('stateUpdate', (s) => { state = s; $('error').textContent = ''; render(); });

socket.on('gameStarted', () => { $('notice').textContent = ''; });

socket.on('gameReset', () => { $('notice').textContent = 'Game reset. New match!'; });

socket.on('playerLeft', () => {
    $('notice').textContent = 'A player left, so the match was cancelled.';
});

socket.on('actionRejected', (msg) => {
    $('error').textContent = msg;
});

socket.on('connect', () => {
    $('status').textContent = 'Connected!';
});

socket.on('disconnect', () => {
    $('status').textContent = 'Disconnected!';
});

function render() {
    if (!state) return;
    const me = state.players.find(p => p.id === socket.id);   // identity from socket id only
    const active = state.players[state.turnIndex];
    const myTurn = state.phase === 'playing' && active && active.id === socket.id;

    $('join').hidden = !!me;   // one source of truth: covers rejoin after reconnect too
    $('you').textContent = me
        ? `You are ${me.name} (Player ${me.number}, ${me.number === 1 ? 'blue' : 'orange'})`
        : 'You are not in the game.';

    let status = '';
    if (state.phase === 'waiting') {
        status = `Waiting for players (${state.players.length}/2)`;
    } else if (state.phase === 'playing') {
        status = myTurn ? 'Your turn! Roll the dice.' : `Waiting for ${active.name} to roll...`;
    } else {
        const w = state.players.find(p => p.number === state.winner);
        status = `Game over! ${w ? w.name : 'Someone'} wins!`;
    }
    $('status').textContent = status;

    const r = state.lastRoll;
    if (r) {
        const who = state.players.find(p => p.number === r.playerNumber);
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
}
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
    const colors = ['#2980b9', '#e67e22'];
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

