const getIceConfig = () => {
  const iceServers = [
    { urls: [import.meta.env.VITE_STUN_SERVER || 'stun:stun.l.google.com:19302'] },
  ];
  if (import.meta.env.VITE_TURN_SERVER) {
    iceServers.push({
      urls: [import.meta.env.VITE_TURN_SERVER],
      username: import.meta.env.VITE_TURN_USERNAME || undefined,
      credential: import.meta.env.VITE_TURN_PASSWORD || undefined,
    });
  }
  return { iceServers };
};

class WebRTCService {
  constructor() {
    this.peerConnections = new Map(); // peerId -> RTCPeerConnection
    this.pendingIceCandidates = new Map(); // peerId -> RTCIceCandidateInit[]
    this.localStream = null;
    this.screenStream = null;
  }

  async startLocalMedia({ video = true, audio = true } = {}) {
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }

    const constraints = {
      audio: audio ? { echoCancellation: true, noiseSuppression: true } : false,
      video: video ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    };

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia(constraints);
      return this.localStream;
    } catch (err) {
      if (video && audio) {
        try {
          this.localStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
            video: false,
          });
          return this.localStream;
        } catch {
          throw err;
        }
      }
      throw err;
    }
  }

  createPeerConnectionForPeer(peerId, { onIceCandidate, onTrack, onConnectionStateChange } = {}) {
    const existing = this.peerConnections.get(peerId);
    if (existing) {
      existing.close();
      this.peerConnections.delete(peerId);
    }
    if (!this.pendingIceCandidates.has(peerId)) {
      this.pendingIceCandidates.set(peerId, []);
    }

    const pc = new RTCPeerConnection(getIceConfig());
    const activeStream = this.screenStream || this.localStream;

    if (activeStream && activeStream.getTracks().length > 0) {
      activeStream.getTracks().forEach((track) => {
        pc.addTrack(track, activeStream);
      });
      if (activeStream.getVideoTracks().length === 0) {
        pc.addTransceiver('video', { direction: 'recvonly' });
      }
      if (activeStream.getAudioTracks().length === 0) {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
      pc.addTransceiver('video', { direction: 'recvonly' });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && onIceCandidate) {
        onIceCandidate(event.candidate);
      }
    };

    const remoteStream = new MediaStream();
    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        if (onTrack) onTrack(event.streams[0]);
      } else if (event.track) {
        remoteStream.addTrack(event.track);
        if (onTrack) onTrack(remoteStream);
      }
    };

    pc.onconnectionstatechange = () => {
      if (onConnectionStateChange) {
        onConnectionStateChange(pc.connectionState);
      }
    };

    this.peerConnections.set(peerId, pc);
    return pc;
  }

  async createOfferForPeer(peerId) {
    const pc = this.peerConnections.get(peerId);
    if (!pc) throw new Error(`Peer connection not initialized for ${peerId}`);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return offer;
  }

  async createAnswerForPeer(peerId, remoteOffer) {
    const pc = this.peerConnections.get(peerId);
    if (!pc) throw new Error(`Peer connection not initialized for ${peerId}`);
    await pc.setRemoteDescription(new RTCSessionDescription(remoteOffer));
    await this.flushPendingIceCandidates(peerId);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    return answer;
  }

  async applyAnswerForPeer(peerId, remoteAnswer) {
    const pc = this.peerConnections.get(peerId);
    if (!pc) return;
    await pc.setRemoteDescription(new RTCSessionDescription(remoteAnswer));
    await this.flushPendingIceCandidates(peerId);
  }

  async addIceCandidateForPeer(peerId, candidate) {
    if (!candidate) return;
    const pc = this.peerConnections.get(peerId);
    if (!pc || !pc.remoteDescription) {
      const queue = this.pendingIceCandidates.get(peerId) || [];
      queue.push(candidate);
      this.pendingIceCandidates.set(peerId, queue);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // ignore late or duplicate candidates
    }
  }

  async flushPendingIceCandidates(peerId) {
    const pc = this.peerConnections.get(peerId);
    if (!pc || !pc.remoteDescription) return;
    const queued = this.pendingIceCandidates.get(peerId) || [];
    this.pendingIceCandidates.set(peerId, []);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore
      }
    }
  }

  closePeerConnection(peerId) {
    const pc = this.peerConnections.get(peerId);
    if (pc) {
      pc.close();
      this.peerConnections.delete(peerId);
    }
    this.pendingIceCandidates.delete(peerId);
  }

  async startScreenShare() {
    this.screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: { cursor: 'always' },
      audio: false,
    });
    const screenTrack = this.screenStream.getVideoTracks()[0];

    if (screenTrack) {
      for (const pc of this.peerConnections.values()) {
        const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
        if (sender) {
          await sender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, this.screenStream);
        }
      }
    }
    return this.screenStream;
  }

  async stopScreenShare() {
    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
    }

    if (this.localStream) {
      const cameraTrack = this.localStream.getVideoTracks()[0];
      if (cameraTrack) {
        for (const pc of this.peerConnections.values()) {
          const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
          if (sender) {
            await sender.replaceTrack(cameraTrack);
          }
        }
      }
    }
  }

  toggleAudio(enabled) {
    if (!this.localStream) return;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  toggleVideo(enabled) {
    if (!this.localStream) return;
    this.localStream.getVideoTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  cleanup() {
    this.pendingIceCandidates.clear();
    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const pc of this.peerConnections.values()) {
      pc.close();
    }
    this.peerConnections.clear();
  }
}

const webrtcService = new WebRTCService();
export default webrtcService;
