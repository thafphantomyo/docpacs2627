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
    // broadcasts the boardConfig and stateUpdate events to the socket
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
            //Checks if there are 2 players ingame. If true:
            if (game.players.length === 2) {
                game.phase = 'playing'; // The phase is set to being active
                game.turnIndex = 0; // the turn index is set to the player who joined first
                io.emit('gameStarted'); // all clients are broadcasted with 'gameStarted'
            };
            // a stateChange is broadcasted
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
            // Finds a user in the game and stores it
            const me = game.players.find(p => p.id === socket.id);
            // If your ID doesnt exist, you're rejected
            if (!me) return reject(socket, `You aren't a player!`);
            // If the ID who's turn it is doesn't match the socket ID, their action is rejected.
            if (game.players[game.turnIndex].id !== socket.id) return reject(socket, `Wait your turn!`);

            // If all is passed, a random number bewteen 1 and 6 is chosen and stored
            const roll = Math.floor(Math.random() * 6) + 1;
            // Defines and stores the old position of the user
            const from = me.position;
            // Defines and stores the user's new location
            let to = from + roll;
            // Defines the variable used if a chute/ladder is landed on
            let jumpedTo = null;

            // if the user ends up on a spot greater than 100, the one who rolled stays in place
            if (to > 100) {
                to = from
            // if "to" is a key in the jumps array, then the value associated with the key is set to "jumpedTo"
            } else if (jumps[to]) {
                jumpedTo = jumps[to]
            };
            // the players position on the board is set to the location of the jump OR "to" if null
            me.position = jumpedTo ?? to; 
            // defines "lastRoll" with variables used during the documentation
            game.lastRoll = { playerNumber: me.number, roll, from, to, jumpedTo };

            // if a player reaches the 100 spot:
            if (me.position === 100) {
                game.phase = 'gameOver' // The game phase is set to gameOver
                game.winner = me.number // The winner is set to the user who landed on 100
                io.emit('gameOver', { winner: me.number }); // All clients are broadcasted with the gameOver state
            } else { // if this isn't true, then the turnIndex is swapped between 1 and 0, switching the turn
                game.turnIndex = 1 - game.turnIndex;
            };
            // a stateChange is broadcasted
            broadcastState()
        } catch (err) {
            console.log(err);
        };
    });

    // defines the game resetting
    socket.on('resetGame', () => {
        try {
            // if the phase doesn't equal gameOver, the action is rejected
            if (game.phase !== 'gameOver') return reject(socket, 'Nothing to reset, finish the game!');
            // if the user clicking the button isn't found in the players list, the action is rejected
            if (!game.players.some(p => p.id === socket.id)) return reject(socket, `Hey! You're not participating!`);

            // All player positions are reset to 0
            game.players.forEach(p => { p.position = 0 });
            game.phase = 'playing'; // the game is set back to playing
            game.turnIndex = 0; // The turn index is set back to 0
            game.winner = null; // The game winner is reset
            game.lastRoll = null; // The game's last roll is reset
            io.emit('gameReset'); // gameReset event is broadcasted
            //game state change is broadcasted
            broadcastState()
        } catch (err) {
            console.log(err);
        };

    });

    //defines a player disconnect
    socket.on('disconnect', () => {
        // stores the player who disconnected to a variable
        const wasPlayer = game.players.some(p => p.id === socket.id);
        if (!wasPlayer) return // if they werent in the game, the operation is halted and nothing happens

        // filters the remaining player from the game and disregards the one who left
        const remaining = game.players.filter(p => p.id !== socket.id);
        game = newGame();
        // loops through each player remaining and adds them back to the player list
        remaining.forEach((p, i) => {
            game.players.push({ id: p.id, name: p.name, number: i + 1, position: 0 });
        });
        // broadcasts a playerLeft event
        io.emit('playerLeft');
        // Broadcasts a state change
        broadcastState();
    });
});
 // starts the program on the port specified earlier
server.listen(PORT, () => {
    console.log("It's time to Chute! And it's time to Ladders!");
    console.log(`http://localhost:${PORT}`);
});