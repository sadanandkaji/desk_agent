import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  FiMic,
  FiMicOff,
  FiVideo,
  FiVideoOff,
  FiMonitor,
  FiPhoneOff,
  FiPhoneCall,
  FiCircle,
  FiSearch,
  FiUser,
} from 'react-icons/fi';
import callService from '../services/callService';
import userService from '../services/userService';
import socketService from '../services/socketService';
import webrtcService from '../services/webrtcService';
import toast from 'react-hot-toast';

export default function CallRoomPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentUser = useSelector((state) => state.auth.user);

  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | calling | active | ended
  const [duration, setDuration] = useState(0);

  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  useEffect(() => {
    const loadContacts = async () => {
      try {
        const users = await userService.searchUsers(search, 20);
        const filtered = users.filter((u) => u.id !== currentUser?.id);
        setContacts(filtered);

        const preselect = searchParams.get('recipientId');
        if (preselect && !selectedUser) {
          const match = filtered.find((u) => u.id === preselect || u.username === preselect);
          if (match) setSelectedUser(match);
        }
      } catch {
        // ignore
      }
    };
    loadContacts();
  }, [search, currentUser?.id]);

  // Call timer
  useEffect(() => {
    if (status !== 'active' && status !== 'calling') return undefined;
    const interval = setInterval(() => setDuration((d) => d + 1), 1000);
    return () => clearInterval(interval);
  }, [status]);

  // WebRTC socket listeners
  useEffect(() => {
    const handleOffer = async ({ fromUserId, offer }) => {
      try {
        if (!webrtcService.localStream) {
          const stream = await webrtcService.startLocalMedia();
          if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        }
        webrtcService.createPeerConnection({
          onIceCandidate: (candidate) => {
            socketService.emit('ice:candidate', { peerId: fromUserId, candidate });
          },
          onTrack: (remoteStream) => {
            if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
          },
        });
        const answer = await webrtcService.createAnswer(offer);
        socketService.emit('webrtc:answer', { peerId: fromUserId, answer });
        setStatus('active');
      } catch (err) {
        toast.error(err.message || 'Failed to answer WebRTC offer');
      }
    };

    const handleAnswer = async ({ answer }) => {
      await webrtcService.applyAnswer(answer);
      setStatus('active');
    };

    const handleIce = async ({ candidate }) => {
      await webrtcService.addIceCandidate(candidate);
    };

    const handleEnded = () => {
      toast('Call ended by remote participant');
      webrtcService.cleanup();
      setActiveCall(null);
      setStatus('ended');
    };

    socketService.on('webrtc:offer', handleOffer);
    socketService.on('webrtc:answer', handleAnswer);
    socketService.on('ice:candidate', handleIce);
    socketService.on('call:ended', handleEnded);

    return () => {
      socketService.off('webrtc:offer', handleOffer);
      socketService.off('webrtc:answer', handleAnswer);
      socketService.off('ice:candidate', handleIce);
      socketService.off('call:ended', handleEnded);
      webrtcService.cleanup();
    };
  }, []);

  const handleStartCall = async () => {
    if (!selectedUser) {
      toast.error('Please select a user to call');
      return;
    }

    try {
      setStatus('calling');
      setDuration(0);

      // Start camera/mic (graceful if no hardware device in browser)
      try {
        const localStream = await webrtcService.startLocalMedia();
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStream;
        }
      } catch {
        toast('Camera/microphone unavailable - continuing in audio-only/signaling mode');
      }

      const call = await callService.initiateCall(selectedUser.id, 'one-to-one');
      setActiveCall(call);

      socketService.emit('call:join', { callId: call.callId });

      // Setup WebRTC peer connection & send offer
      webrtcService.createPeerConnection({
        onIceCandidate: (candidate) => {
          socketService.emit('ice:candidate', {
            peerId: selectedUser.id,
            callId: call.callId,
            candidate,
          });
        },
        onTrack: (remoteStream) => {
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
        },
      });

      const offer = await webrtcService.createOffer();
      socketService.emit('webrtc:offer', {
        peerId: selectedUser.id,
        callId: call.callId,
        offer,
      });

      toast.success(`Calling ${selectedUser.displayName}...`);
    } catch (error) {
      setStatus('idle');
      toast.error(error.message || 'Failed to initiate call');
    }
  };

  const handleEndCall = async () => {
    try {
      if (activeCall) {
        await callService.endCall(activeCall.callId || activeCall.id, {
          screenShared: screenSharing,
        });
        socketService.emit('call:end', {
          callId: activeCall.callId,
          participantId: selectedUser?.id,
          duration,
        });
      }
    } catch {
      // ignore
    } finally {
      webrtcService.cleanup();
      setActiveCall(null);
      setStatus('idle');
      setIsRecording(false);
      setScreenSharing(false);
      toast.success('Call ended');
      navigate('/calls');
    }
  };

  const toggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    webrtcService.toggleAudio(next);
  };

  const toggleVideo = () => {
    const next = !videoEnabled;
    setVideoEnabled(next);
    webrtcService.toggleVideo(next);
  };

  const toggleScreenShare = async () => {
    try {
      if (!screenSharing) {
        const stream = await webrtcService.startScreenShare();
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        setScreenSharing(true);
        if (activeCall) socketService.emit('screen:share:start', { callId: activeCall.callId });
      } else {
        await webrtcService.stopScreenShare();
        if (localVideoRef.current && webrtcService.localStream) {
          localVideoRef.current.srcObject = webrtcService.localStream;
        }
        setScreenSharing(false);
        if (activeCall) socketService.emit('screen:share:stop', { callId: activeCall.callId });
      }
    } catch (err) {
      toast.error(err.message || 'Screen share failed');
    }
  };

  const toggleRecording = async () => {
    if (!activeCall) return;
    try {
      if (!isRecording) {
        await callService.recordCall(activeCall.callId || activeCall.id);
        setIsRecording(true);
        toast.success('Call recording started');
      } else {
        await callService.stopRecording(activeCall.callId || activeCall.id);
        setIsRecording(false);
        toast.success('Call recording saved');
      }
    } catch (err) {
      toast.error(err.message || 'Recording toggle failed');
    }
  };

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Video Call Room</h1>
          <p className="text-gray-400 text-sm">WebRTC peer-to-peer calling with screen sharing</p>
        </div>
        {(status === 'calling' || status === 'active') && (
          <div className="flex items-center space-x-3 bg-slate-800 px-4 py-2 rounded-xl border border-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
            <span className="text-white font-mono">{formatTimer(duration)}</span>
            <span className="text-xs text-gray-400 uppercase">{status}</span>
          </div>
        )}
      </div>

      {status === 'idle' || status === 'ended' ? (
        <div className="bg-slate-800/60 border border-slate-700 rounded-2xl p-6 max-w-2xl space-y-5">
          <h2 className="text-xl font-semibold text-white">Choose a Contact to Call</h2>

          <div className="relative">
            <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users by name or username..."
              className="w-full pl-11 pr-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {contacts.length > 0 ? (
              contacts.map((u) => (
                <button
                  key={u.id}
                  onClick={() => setSelectedUser(u)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border transition-colors ${
                    selectedUser?.id === u.id
                      ? 'bg-blue-600/20 border-blue-500 text-white'
                      : 'bg-slate-700/40 border-slate-700 text-gray-200 hover:bg-slate-700'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold">
                      <FiUser size={18} />
                    </div>
                    <div className="text-left">
                      <p className="font-medium">{u.displayName}</p>
                      <p className="text-xs text-gray-400">@{u.username}</p>
                    </div>
                  </div>
                  <span className="text-xs uppercase px-2 py-1 rounded bg-slate-800 text-gray-300">
                    {u.tier}
                  </span>
                </button>
              ))
            ) : (
              <p className="text-gray-400 text-sm text-center py-6">No users found</p>
            )}
          </div>

          <button
            onClick={handleStartCall}
            disabled={!selectedUser}
            className="w-full flex items-center justify-center space-x-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl transition-all"
          >
            <FiPhoneCall size={20} />
            <span>
              {selectedUser ? `Start Video Call with ${selectedUser.displayName}` : 'Select a contact'}
            </span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="relative bg-black rounded-2xl overflow-hidden aspect-video border border-slate-700">
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <div className="absolute bottom-3 left-3 bg-black/60 text-white text-xs px-3 py-1 rounded-full">
                {selectedUser?.displayName || 'Remote Participant'}
              </div>
            </div>
            <div className="relative bg-slate-900 rounded-2xl overflow-hidden aspect-video border border-slate-700">
              <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
              <div className="absolute bottom-3 left-3 bg-black/60 text-white text-xs px-3 py-1 rounded-full">
                You {screenSharing ? '(Screen Sharing)' : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 bg-slate-800/80 border border-slate-700 p-4 rounded-2xl">
            <button
              onClick={toggleAudio}
              className={`p-4 rounded-full transition-colors ${
                audioEnabled ? 'bg-slate-700 text-white hover:bg-slate-600' : 'bg-red-600 text-white'
              }`}
              title={audioEnabled ? 'Mute' : 'Unmute'}
            >
              {audioEnabled ? <FiMic size={22} /> : <FiMicOff size={22} />}
            </button>

            <button
              onClick={toggleVideo}
              className={`p-4 rounded-full transition-colors ${
                videoEnabled ? 'bg-slate-700 text-white hover:bg-slate-600' : 'bg-red-600 text-white'
              }`}
              title={videoEnabled ? 'Turn off camera' : 'Turn on camera'}
            >
              {videoEnabled ? <FiVideo size={22} /> : <FiVideoOff size={22} />}
            </button>

            <button
              onClick={toggleScreenShare}
              className={`p-4 rounded-full transition-colors ${
                screenSharing ? 'bg-blue-600 text-white' : 'bg-slate-700 text-white hover:bg-slate-600'
              }`}
              title="Toggle screen share"
            >
              <FiMonitor size={22} />
            </button>

            <button
              onClick={toggleRecording}
              className={`p-4 rounded-full transition-colors ${
                isRecording ? 'bg-red-600 text-white animate-pulse' : 'bg-slate-700 text-white hover:bg-slate-600'
              }`}
              title={isRecording ? 'Stop recording' : 'Start recording'}
            >
              <FiCircle size={22} />
            </button>

            <button
              onClick={handleEndCall}
              className="p-4 rounded-full bg-red-600 hover:bg-red-700 text-white transition-colors"
              title="End call"
            >
              <FiPhoneOff size={22} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
