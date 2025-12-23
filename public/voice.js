class VoiceManager {
    constructor(socket, currentUsername) {
        this.socket = socket;
        this.myPeerConnection = null;
        this.localStream = null;
        this.peers = {}; // socketId -> RTCPeerConnection
        this.currentRoom = null;
        this.username = currentUsername;
        
        this.isMuted = false;
        this.isDeafened = false;

        this.initSocketEvents();
    }

    initSocketEvents() {
        // Step 1: Existing users receive notice of new user
        this.socket.on('user-joined', payload => {
            this.addPeer(payload.signal, payload.callerID);
        });

        // Step 2: New user receives list of existing users
        this.socket.on('all-users', users => {
            users.forEach(userID => {
                this.createPeer(userID);
            });
        });

        // Step 3: Originator receives the returned signal (Answer)
        this.socket.on('receiving-returned-signal', payload => {
            const item = this.peers[payload.id];
            if(item) {
                item.signal(payload.signal);
            }
        });

        this.socket.on('user-left', id => {
            if (this.peers[id]) {
                this.peers[id].destroy();
                delete this.peers[id];
                const audioElem = document.getElementById(`audio-${id}`);
                if (audioElem) audioElem.remove();
            }
        });
    }

    async joinVoiceChannel(roomId) {
        this.currentRoom = roomId;
        console.log(`Joining Voice Channel: ${roomId}`);
        
        try {
            // Get Microphone Access
            this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // Join room logic is handled in client.js via 'join-room' event,
            // but we need to ensure audio is ready before signaling starts.
            // In this mesh architecture, we rely on the socket room join to trigger 'all-users'.
            
            this.updateIcons();
        } catch (error) {
            console.error("Error accessing microphone:", error);
            alert("Could not access microphone. Please allow permissions.");
        }
    }

    // Initiator: Create Offer
    createPeer(userToSignal) {
        const peer = new SimplePeer({
            initiator: true,
            trickle: false,
            stream: this.localStream
        });

        peer.on('signal', signal => {
            this.socket.emit('sending-signal', { userToSignal, callerID: this.socket.id, signal });
        });

        peer.on('stream', stream => {
            this.addAudioElement(userToSignal, stream);
        });

        this.peers[userToSignal] = peer;
    }

    // Receiver: Handle Offer, Create Answer
    addPeer(incomingSignal, callerID) {
        const peer = new SimplePeer({
            initiator: false,
            trickle: false,
            stream: this.localStream
        });

        peer.on('signal', signal => {
            this.socket.emit('returning-signal', { signal, callerID });
        });

        peer.on('stream', stream => {
            this.addAudioElement(callerID, stream);
        });

        peer.signal(incomingSignal);
        this.peers[callerID] = peer;
    }

    addAudioElement(id, stream) {
        const audioGrid = document.getElementById('audio-grid');
        let audio = document.getElementById(`audio-${id}`);
        
        if (!audio) {
            audio = document.createElement('audio');
            audio.id = `audio-${id}`;
            audio.autoplay = true;
            audioGrid.appendChild(audio);
        }
        
        audio.srcObject = stream;
        // Apply deafen state to new streams
        audio.muted = this.isDeafened;
    }

    toggleMute() {
        if (!this.localStream) return;
        this.isMuted = !this.isMuted;
        this.localStream.getAudioTracks()[0].enabled = !this.isMuted;
        this.updateIcons();
        return this.isMuted;
    }

    toggleDeafen() {
        this.isDeafened = !this.isDeafened;
        // Mute/Unmute all remote audio elements
        document.querySelectorAll('audio').forEach(audio => {
            if (audio.id !== 'local-audio') {
                audio.muted = this.isDeafened;
            }
        });
        
        // Usually deafen also mutes the mic in Discord logic
        if (this.isDeafened && !this.isMuted) {
            this.toggleMute();
        }
        
        this.updateIcons();
        return this.isDeafened;
    }

    updateIcons() {
        const muteBtn = document.getElementById('btn-mute');
        const deafenBtn = document.getElementById('btn-deafen');
        
        if (this.isMuted) muteBtn.classList.add('active');
        else muteBtn.classList.remove('active');

        if (this.isDeafened) deafenBtn.classList.add('active');
        else deafenBtn.classList.remove('active');
    }
}