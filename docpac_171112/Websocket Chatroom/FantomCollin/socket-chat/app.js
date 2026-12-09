const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const session = require('express-session');
const bcrypt = require("bcrypt");
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server)

const db = require('./database.js')

app.set('view engine', 'ejs');

app.use(express.static(path.join(__dirname, 'public')));

app.use(express.urlencoded({ extended: false }));

const createSession =
    session({
        secret: 'change-me',
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            secure: false,
            sameSite: 'lax',
            maxAge: 999999999999999
        }
    })

app.use(createSession);

io.engine.use(createSession);

function renderError(res, status, message, backLink = '/', backText = 'Back to home') {
    res.status(status).render('error', { status, message, backLink, backText });
}

function isAuthenticated(req, res, next) {
    if (req.session.userId) return next();
    res.redirect('/login');
};

app.use((req, res, next) => {
    res.locals.currentUser = req.session.userId
        ? { id: req.session.userId, username: req.session.username }
        : null;
    next();
})

app.get('/', (req, res, next) => {
    try {
        res.render('index', { });
    } catch (err) {
        next(err);
    }
});

app.get('/register', (req, res) => {
    res.render('register', { verbose: console.log, foundDupe: null });
});

app.post('/register', async (req, res, next) => {
    try {
        const username = (req.body.userSignup || '').trim();
        const password = req.body.passwordSignup || '';
        const repPassword = req.body.repasswordSignup || '';

        let problem = null;
        if (!username) problem = 'Username is required.';
        else if (username.length < 3 || username.length > 30) problem = 'Username must be 3–30 characters.';
        else if (!password) problem = 'Password is required.';
        else if (password.length < 12) problem = 'Password must be at least 12 characters.';
        else if (password !== repPassword) problem = 'Passwords do not match.';

        if (problem) return renderError(res, 400, problem, '/register', 'Back to register');

        const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
        if (existing) return renderError(res, 409, 'That username is already taken.', '/register', 'Back to register');
        

        const passwordHash = await bcrypt.hash(password, 12);
        db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
            .run(username, passwordHash);

        res.redirect('/login');
    } catch (err) {
        next(err);
    }})

app.get('/login', (req, res) => {
    res.render('login', { errMessage: null });
})

app.post('/login', async (req, res, next) => {
    const invalidError = 'Invalid username or password.';

    try {
        const username = (req.body.usernameLogin || '').trim();
        const password = req.body.passwordLogin || '';

        if (!username || !password) {
            return res.status(401).render('login', { errMessage: invalidError });
        }

        const findByUser = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

        const passwordMatches = findByUser
            ? await bcrypt.compare(password, findByUser.password_hash)
            : false;
        if (!passwordMatches) {
            return res.status(401).render('login', { errMessage: invalidError });
        };
        req.session.regenerate((err) => {
            if (err) return next(err);

            req.session.userId = findByUser.id;
            req.session.username = findByUser.username;

            req.session.save((err) => {
                if (err) return next(err);
                res.redirect('/');
            });
        });
    } catch (err) {
        next(err);
    };
});

app.post('/logout', isAuthenticated, (req, res, next) => {
    req.session.destroy((err) => {
        if (err) return next(err);
        res.clearCookie('connect.sid');
        res.redirect('/');
    });
});


app.get('/chat', isAuthenticated, (req, res, next) => {
    try {
        const user = db.prepare('SELECT id, username, created_at FROM users WHERE id = ?')
            .get(req.session.userId);
        if (!user) return renderError(res, 404, 'User not found.');

        res.render('chat', { profileUser: user  });
    } catch (err) {
        next(err);
    }
});

app.use((req, res) => {
    renderError(res, 404, 'Page not found.');
});

app.use((err, req, res, next) => {
    console.error(err);
    if (res.headersSent) return next(err);
    renderError(res, 500, 'Something went wrong. Please try again.');
});

io.on('connection', (socket) => {
    console.log('A user connected');

    socket.on('chat message', (msg) => {
        console.log('message recieved:', msg);
        io.emit('chat message', msg);
    });

    socket.on('disconnect', () => {
        console.log('A user disconnected');
    });

});

server.listen(6767, () => {
    console.log(`Link: http://localhost:6767`);
})


/*/app.listen(6767, () => {
    console.log(`This jawn is running at port 6767`);
    console.log(`URL: http://localhost:6767`);
}); /*/