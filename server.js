const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// State
// Map<socketId, { roomId, userId, username }>
const users = {}; 
// Map<roomId, Set<socketId>>
const rooms = {};

io.on('connection', (socket) => {
    console.log('New connection:', socket.id);

    // --- CHAT & ROOM LOGIC ---
    socket.on('join-room', ({ roomId, username }) => {
        // Leave previous room if any
        if (users[socket.id]) {
            const oldRoom = users[socket.id].roomId;
            socket.leave(oldRoom);
            removeUserFromRoom(socket.id, oldRoom);
        }

        // Join new room
        users[socket.id] = { roomId, userId: socket.id, username };
        if (!rooms[roomId]) rooms[roomId] = new Set();
        rooms[roomId].add(socket.id);
        
        socket.join(roomId);

        // Notify others in room for WebRTC signaling (someone joined)
        const usersInRoom = Array.from(rooms[roomId]).filter(id => id !== socket.id);
        socket.emit('all-users', usersInRoom);

        // System message
        io.to(roomId).emit('chat-message', {
            username: 'System',
            text: `${username} has joined the channel.`,
            timestamp: new Date().toLocaleTimeString(),
            isSystem: true
        });
    });

    socket.on('send-message', (data) => {
        const user = users[socket.id];
        if (user) {
            io.to(user.roomId).emit('chat-message', {
                username: user.username,
                avatar: 'https://cdn.discordapp.com/embed/avatars/0.png', // Default avatar
                text: data.text,
                timestamp: new Date().toLocaleTimeString(),
                isSystem: false
            });
        }
    });

    socket.on('typing', (isTyping) => {
        const user = users[socket.id];
        if (user) {
            socket.to(user.roomId).emit('user-typing', {
                username: user.username,
                isTyping
            });
        }
    });

    // --- WEBRTC SIGNALING ---
    // Payload contains: signal (SDP/ICE), callerID
    socket.on('sending-signal', payload => {
        io.to(payload.userToSignal).emit('user-joined', { 
            signal: payload.signal, 
            callerID: payload.callerID 
        });
    });

    socket.on('returning-signal', payload => {
        io.to(payload.callerID).emit('receiving-returned-signal', { 
            signal: payload.signal, 
            id: socket.id 
        });
    });

    socket.on('disconnect', () => {
        const user = users[socket.id];
        if (user) {
            const roomId = user.roomId;
            removeUserFromRoom(socket.id, roomId);
            
            // Notify room to remove peer
            io.to(roomId).emit('user-left', socket.id);
            
            delete users[socket.id];
        }
    });
});

function removeUserFromRoom(socketId, roomId) {
    if (rooms[roomId]) {
        rooms[roomId].delete(socketId);
        if (rooms[roomId].size === 0) {
            delete rooms[roomId];
        }
    }
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));