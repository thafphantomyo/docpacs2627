const express = require('express');
const { Server } = require('socket.io');
const http = require('http');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 6767;
const server = http.createServer(app);

// File serving middleware
app.use(express.static(path.join(__dirname, 'public')));

//Socket setup
const io = new Server(server);

// Defines the spaces representing jumps (the chutes and the ladders)
const jumps = {
    //ladders
    1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 99,
    //chutes
    16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78,
};

// Defines the details of a new game
function newGame() {
    return {
        phase: 'waiting',
        players: [],
        turnIndex: 0,
        winner: null,
        lastRoll: null,
    };
};

// sets the results of a new game to a variable
let game = newGame();

// defines the game state update function
function broadcastState() {
    io.emit('stateUpdate', game);
};

// Defines the rejection error function
function reject(socket, reason) {
    socket.emit('actionRejected', reason);
};


io.on('connection', (socket) => {
    // Confirms the board and game details have been configured correctly
    socket.emit('boardConfig', jumps);
    socket.emit('stateUpdate', game);

    // Defines what happens when a player joins the game
    socket.on('joinGame', (name) => {
        try {
            // Checks whether or not the players ID matches the socket ID. If so, the user is informed that they've already joined the game
            if (game.players.some((p) =>  p.id === socket.id )) return reject(socket, `You've already joined!`);
            // Checks if the game phase is set to waiting or there are 2 players in the lobby. If so, the user is told the lobby is full.
            if (game.phase !== 'waiting' || game.players.length >= 2) return reject(socket, `This game is full!`);
            // Stores the trimmed name of the user if the name is a string and isn't empty. If theres no name, 
            const cleanName = (typeof name === 'string' ? name.trim().slice(0, 16) : '') || 'Player';
            // Stores player details. Player id is the socket id
            const player = { id: socket.id, name: cleanName, number: game.players.length + 1, position: 0 };
            //player details are pushed to the player array
            game.players.push(player);
            //confirms that a player has been assigned by pushing to the socket
            socket.emit('playerAssigned', { number: player.number });
            //Checks if there are 2 players ingame. If true, the game us set to playing and the turn index is started.
            if (game.players.length === 2) {
                game.phase = 'playing';
                game.turnIndex = 0;
                io.emit('gameStarted');
            };
            broadcastState();

        } catch (err) {
            console.log(err);
        };
    });

    //defines how to roll the dice
    socket.on('rollDice', () => {
        try {
            // checks if the game has started or not
            if (game.phase !== 'playing') return reject(socket, `The game hasn't started yet!`);
            const me = game.players.find(p => p.id === socket.id);
            if (!me) return reject(socket, `You aren't a player!`);
            if (game.players[game.turnIndex].id !== socket.id) return reject(socket, `Wait your turn!`);

            const roll = Math.floor(Math.random() * 6) + 1;
            const from = me.position;
            let to = from + roll;
            let jumpedTo = null;

            if (to > 100) {
                to = from
            } else if (jumps[to]) {
                jumpedTo = jumps[to]
            };
            me.position = jumpedTo ?? to;
            game.lastRoll = { playerNumber: me.number, roll, from, to, jumpedTo };

            if (me.position === 100) {
                game.phase = 'gameOver'
                game.winner = me.number
                io.emit('gameOver', { winner: me.number });
            } else {
                game.turnIndex = 1 - game.turnIndex;
            };
            broadcastState()
        } catch (err) {
            console.log(err);
        };
    });

    socket.on('resetGame', () => {
        try {
            if (game.phase !== 'gameOver') return reject(socket, 'Nothing to reset, finish the game!');
            if (!game.players.some(p => p.id === socket.id)) return reject(socket, `Hey! You're not participating!`);

            game.players.forEach(p => { p.position = 0 });
            game.phase = 'playing';
            game.turnIndex = 0;
            game.winner = null;
            game.lastRoll = null;
            io.emit('gameReset');
            broadcastState()
        } catch (err) {
            console.log(err);
        };

    });
    socket.on('disconnect', () => {
        const wasPlayer = game.players.some(p => p.id === socket.id);
        if (!wasPlayer) return

        const remaining = game.players.filter(p => p.id !== socket.id);
        game = newGame();
        remaining.forEach((p, i) => {
            game.players.push({ id: p.id, name: p.name, number: i + 1, position: 0 })
        });
        io.emit('playerLeft');
        broadcastState();
    });
});

server.listen(PORT, () => {
    console.log("It's time to Chute! And it's time to Ladders!");
    console.log(`http://localhost:${PORT}`);
});