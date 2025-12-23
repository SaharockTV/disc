// We need simple-peer for WebRTC abstraction. 
// Usually installed via npm, but for this single-file setup we inject it or assume a CDN link.
// Note: For a production app, use a bundler. Here we dynamically add the CDN if missing.
if (typeof SimplePeer === 'undefined') {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/simple-peer/9.11.1/simplepeer.min.js';
    document.head.appendChild(script);
}

const socket = io();

// Generate random username
const username = 'User' + Math.floor(Math.random() * 1000);
document.getElementById('current-username').innerText = username;

// Chat Logic
const chatInput = document.getElementById('chat-input');
const messagesContainer = document.getElementById('messages-container');
const typingIndicator = document.getElementById('typing-indicator');

// Voice Logic
let voiceManager = null;

// Join default text room
socket.emit('join-room', { roomId: 'general', username });

// --- CHAT EVENTS ---
chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && chatInput.value.trim() !== '') {
        socket.emit('send-message', { text: chatInput.value });
        chatInput.value = '';
        socket.emit('typing', false);
    }
});

chatInput.addEventListener('input', () => {
    socket.emit('typing', chatInput.value.length > 0);
});

// Typing debounce
let typingTimeout;
socket.on('user-typing', ({ username, isTyping }) => {
    if (isTyping) {
        typingIndicator.innerText = `${username} is typing...`;
        clearTimeout(typingTimeout);
        typingTimeout = setTimeout(() => {
            typingIndicator.innerText = '';
        }, 3000);
    } else {
        typingIndicator.innerText = '';
    }
});

socket.on('chat-message', (msg) => {
    const div = document.createElement('div');
    div.classList.add('message');
    
    // Markdown Parsing (Simple Regex)
    let formattedText = msg.text
        .replace(/\*\*(.*?)\*\*/g, '<span class="md-bold">$1</span>')
        .replace(/\*(.*?)\*/g, '<span class="md-italic">$1</span>');

    const avatarUrl = msg.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png';
    
    div.innerHTML = `
        <img src="${avatarUrl}" class="msg-avatar" alt="Avatar">
        <div class="msg-content">
            <h4>${msg.username} <span class="msg-timestamp">${msg.timestamp}</span></h4>
            <div class="msg-text">${formattedText}</div>
        </div>
    `;
    
    messagesContainer.appendChild(div);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
});

// --- VOICE EVENTS ---
// Wait for SimplePeer to load
window.addEventListener('load', () => {
    voiceManager = new VoiceManager(socket, username);

    // Setup buttons
    document.getElementById('btn-mute').addEventListener('click', () => voiceManager.toggleMute());
    document.getElementById('btn-deafen').addEventListener('click', () => voiceManager.toggleDeafen());
});

// Function called from HTML onclick
window.joinVoice = (channelName) => {
    // Join socket room for voice
    // In a real app, text and voice rooms are separate. Here we switch context.
    socket.emit('join-room', { roomId: channelName, username });
    
    // Update UI
    document.querySelectorAll('.channel-item').forEach(el => el.classList.remove('active'));
    event.currentTarget.classList.add('active');
    
    // Initialize Voice
    if (voiceManager) {
        voiceManager.joinVoiceChannel(channelName);
    }
};