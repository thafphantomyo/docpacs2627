const socket = io();

const statusEl = document.getElementById('status');
const errorEl = document.getElementById('error');
const roomSelect = document.getElementById('roomSelect');
const joinBtn = document.getElementById('joinBtn');
const currentRoomEl = document.getElementById('currentRoom');
const usersEl = document.getElementById('users');
const messagesEl = document.getElementById('messages');
const msgForm = document.getElementById('msgForm');
const msgInput = document.getElementById('msgInput');
const sendBtn = msgForm.querySelector('button');

let currentRoom = null;

function updateSendState() {
  sendBtn.disabled = !(socket.connected && currentRoom);
}

function showError(message) {
  errorEl.textContent = message || '';
}

socket.on('connect', () => {
  statusEl.textContent = 'Connected';
  currentRoom = null;
  currentRoomEl.textContent = 'none';
  usersEl.replaceChildren();
  updateSendState();
});

socket.on('disconnect', () => {
  statusEl.textContent = 'Disconnected';
  updateSendState();
});

socket.on('connect_error', (err) => {
  statusEl.textContent = 'Could not connect: ' + err.message;
});

joinBtn.addEventListener('click', () => {
  socket.emit('joinRoom', roomSelect.value, (res) => {
    if (!res.ok) return showError(res.error);
    showError('');
    if (res.room !== currentRoom) messagesEl.replaceChildren();
    currentRoom = res.room;
    currentRoomEl.textContent = currentRoom;
    updateSendState();
  });
});

msgForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = msgInput.value.trim();
  if (!socket.connected || !currentRoom || !text) return;

  socket.emit('chatMessage', text, (res) => {
    if (!res.ok) showError(res.error);
    else showError('');
  });
  msgInput.value = '';
});

socket.on('newMessage', (msg) => {
  if (msg.room !== currentRoom) return;
  const li = document.createElement('li');
  const name = document.createElement('strong');
  name.textContent = msg.username + ': ';
  const text = document.createElement('span');
  text.textContent = msg.text;
  li.append(name, text);
  messagesEl.append(li);
});

socket.on('roomUserList', (usernames) => {
  usersEl.replaceChildren();
  for (const name of usernames) {
    const li = document.createElement('li');
    li.textContent = name;
    usersEl.append(li);
  }
});