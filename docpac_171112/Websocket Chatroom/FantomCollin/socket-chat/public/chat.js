const socket = io();
const connectionStatus = document.getElementById('connectionStatus');
const messageInput = document.getElementById('messageInputContainer');
const messageList = document.getElementById('messagesListContainer');

socket.on('connect', () => {
    connectionStatus.textContent = 'Active';
    messageInput.disabled = false;
    messageList.disabled = false;
})

socket.on('disconnect', () => {
    connectionStatus.textContent = 'Inactive';
    messageInput.disabled = true;
    messageList.disabled = true;
})
