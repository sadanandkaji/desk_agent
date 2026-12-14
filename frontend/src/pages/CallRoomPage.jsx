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
  FiUsers,
  FiPhone,
  FiCheck,
  FiLogOut,
  FiEdit3,
} from 'react-icons/fi';
import callService from '../services/callService';
import userService from '../services/userService';
import socketService from '../services/socketService';
import webrtcService from '../services/webrtcService';
import WhiteboardCanvas from '../components/WhiteboardCanvas';
import toast from 'react-hot-toast';

function RemoteVideoTile({ peer }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && peer.stream) {
      videoRef.current.srcObject = peer.stream;
    }
  }, [peer.stream]);

  return (
    <div className="relative video-surface bg-black rounded-2xl overflow-hidden aspect-video border border-slate-700 flex items-center justify-center">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={`w-full h-full object-cover ${peer.stream ? '' : 'hidden'}`}
      />
      {!peer.stream && (
        <div className="text-center space-y-2 p-4">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold mx-auto animate-pulse">
            {(peer.displayName || 'P').charAt(0).toUpperCase()}
          </div>
          <p className="text-white font-semibold text-sm">{peer.displayName || 'Participant'}</p>
          <p className="text-xs text-gray-400">Connecting media...</p>
        </div>
      )}
      <div className="absolute bottom-3 left-3 bg-black/60 text-white text-xs px-3 py-1 rounded-full">
        {peer.displayName || 'Participant'}
      </div>
    </div>
  );
}

export default function CallRoomPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentUser = useSelector((state) => state.auth.user);

  const incomingRole = searchParams.get('role'); // 'callee' | 'group' | null
  const incomingCallId = searchParams.get('callId');
  const incomingPeerId = searchParams.get('peerId');
  const incomingPeerName = searchParams.get('peerName');
  const incomingTitle = searchParams.get('title');
  const incomingMediaType = searchParams.get('mediaType') || 'video';
  const initialMode = searchParams.get('mode') === 'group' || incomingRole === 'group' ? 'group' : 'one-to-one';

  const [callMode, setCallMode] = useState(initialMode); // 'one-to-one' | 'group'
  const [groupTitle, setGroupTitle] = useState(incomingTitle || '');
  const [selectedGroupUsers, setSelectedGroupUsers] = useState([]);

  const [contacts, setContacts] = useState([]);
  const [ongoingCalls, setOngoingCalls] = useState([]);
  const [startingCall, setStartingCall] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState(
    incomingPeerId
      ? { id: incomingPeerId, displayName: incomingPeerName || 'Caller', username: '' }
      : null
  );
  const [activeCall, setActiveCall] = useState(
    incomingCallId
      ? {
          callId: incomingCallId,
          id: incomingCallId,
          type: incomingRole === 'group' ? 'group' : 'one-to-one',
          title: incomingTitle || null,
        }
      : null
  );
  const [status, setStatus] = useState(
    incomingRole === 'callee' || incomingRole === 'group' ? 'connecting' : 'idle'
  ); // idle | ringing | connecting | active | ended
  const [duration, setDuration] = useState(0);
  const [ringSeconds, setRingSeconds] = useState(0);
  const [mediaType, setMediaType] = useState(incomingMediaType);

  const [localStream, setLocalStream] = useState(null);
  // Map-like object: { [peerId]: { peerId, displayName, stream, state } }
  const [remotePeers, setRemotePeers] = useState({});

  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(incomingMediaType !== 'audio');
  const [screenSharing, setScreenSharing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [showCallBoard, setShowCallBoard] = useState(false);

  const localVideoRef = useRef(null);
  const activeCallRef = useRef(activeCall);
  const peerRef = useRef(selectedUser);
  const offeredPeersRef = useRef(new Set());

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    peerRef.current = selectedUser;
  }, [selectedUser]);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, status]);

  // Load contacts & ongoing calls when idle
  useEffect(() => {
    if (incomingRole === 'callee' || incomingRole === 'group') return;
    const loadContactsAndOngoing = async () => {
      try {
        const [users, activeList] = await Promise.all([
          userService.searchUsers(search, 30),
          callService.getActiveCalls().catch(() => []),
        ]);
        const filtered = users.filter((u) => u.id !== currentUser?.id);
        setContacts(filtered);
        setOngoingCalls(Array.isArray(activeList) ? activeList : []);

        const preselect = searchParams.get('recipientId');
        if (preselect && !peerRef.current) {
          const match = filtered.find((u) => u.id === preselect || u.username === preselect);
          if (match) setSelectedUser(match);
        }
      } catch {
        // ignore
      }
    };
    loadContactsAndOngoing();
  }, [search, currentUser?.id, incomingRole, status]);

  // Call duration timer while active
  useEffect(() => {
    if (status !== 'active') return undefined;
    const interval = setInterval(() => setDuration((d) => d + 1), 1000);
    return () => clearInterval(interval);
  }, [status]);

  // 2-minute auto-stop timer while ringing (1-to-1 calls)
  useEffect(() => {
    if (status !== 'ringing') {
      setRingSeconds(0);
      return undefined;
    }

    const tick = setInterval(() => {
      setRingSeconds((prev) => {
        if (prev + 1 >= 120) {
          clearInterval(tick);
          const currentCall = activeCallRef.current;
          const currentPeer = peerRef.current;
          if (currentCall) {
            callService.endCall(currentCall.callId || currentCall.id).catch(() => {});
            socketService.emit('call:end', {
              callId: currentCall.callId,
              participantId: currentPeer?.id,
              duration: 0,
            });
          }
          webrtcService.cleanup();
          setLocalStream(null);
          setRemotePeers({});
          setActiveCall(null);
          offeredPeersRef.current.clear();
          setStatus('idle');
          toast.error('No answer — call stopped after 2 minutes');
          navigate('/calls');
          return 0;
        }
        return prev + 1;
      });
    }, 1000);

    return () => clearInterval(tick);
  }, [status, navigate]);

  const upsertRemotePeer = (peerId, patch) => {
    setRemotePeers((prev) => ({
      ...prev,
      [peerId]: {
        peerId,
        displayName: prev[peerId]?.displayName || 'Participant',
        stream: prev[peerId]?.stream || null,
        state: prev[peerId]?.state || 'connecting',
        ...patch,
      },
    }));
  };

  const removeRemotePeer = (peerId) => {
    webrtcService.closePeerConnection(peerId);
    offeredPeersRef.current.delete(peerId);
    setRemotePeers((prev) => {
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  };

  const sendOfferToPeer = async (targetPeerId, targetDisplayName, callId) => {
    if (!targetPeerId || targetPeerId === currentUser?.id) return;
    if (offeredPeersRef.current.has(targetPeerId)) return;
    offeredPeersRef.current.add(targetPeerId);

    upsertRemotePeer(targetPeerId, { displayName: targetDisplayName || 'Participant' });

    try {
      webrtcService.createPeerConnectionForPeer(targetPeerId, {
        onIceCandidate: (candidate) => {
          socketService.emit('ice:candidate', {
            peerId: targetPeerId,
            callId,
            candidate,
          });
        },
        onTrack: (stream) => {
          upsertRemotePeer(targetPeerId, { stream, state: 'connected' });
        },
        onConnectionStateChange: (state) => {
          upsertRemotePeer(targetPeerId, { state });
          if (state === 'connected') {
            setStatus('active');
          }
        },
      });

      const offer = await webrtcService.createOfferForPeer(targetPeerId);
      socketService.emit('webrtc:offer', {
        peerId: targetPeerId,
        callId,
        offer,
        senderName: currentUser?.displayName || currentUser?.username,
      });
    } catch (err) {
      offeredPeersRef.current.delete(targetPeerId);
      toast.error(err.message || 'Failed to connect with participant');
    }
  };

  // Multi-peer WebRTC & Call socket event handlers
  useEffect(() => {
    const handleCallAccepted = () => {
      setStatus((prev) => (prev === 'ringing' ? 'connecting' : prev));
    };

    // For 1-to-1 calls, callee emits call:ready -> caller sends WebRTC offer
    const handleCallReady = async ({ callId, peerId }) => {
      const currentCall = activeCallRef.current;
      if (currentCall?.type === 'group') return; // group mesh uses call:peers instead
      const targetId = peerId || peerRef.current?.id;
      if (!targetId) return;
      setStatus('connecting');
      await sendOfferToPeer(targetId, peerRef.current?.displayName, callId || currentCall?.callId);
    };

    // For group calls, server sends call:peers listing everyone ALREADY in the room
    const handleCallPeers = async ({ callId, peers = [] }) => {
      const currentCall = activeCallRef.current;
      if (currentCall?.type !== 'group' && incomingRole !== 'group') return;
      setStatus('active');
      for (const peer of peers) {
        if (peer.userId && peer.userId !== currentUser?.id) {
          await sendOfferToPeer(
            peer.userId,
            peer.displayName || peer.username,
            callId || currentCall?.callId
          );
        }
      }
    };

    const handleParticipantJoined = ({ userId, displayName, username }) => {
      if (userId && userId !== currentUser?.id) {
        toast(`${displayName || username} joined the call`);
      }
    };

    const handleParticipantLeft = ({ userId }) => {
      if (userId) {
        removeRemotePeer(userId);
        toast('A participant left the call');
      }
    };

    const handleOffer = async ({ fromUserId, fromDisplayName, fromUsername, callId, offer }) => {
      try {
        setStatus((prev) => (prev === 'idle' || prev === 'ringing' ? 'connecting' : prev));
        if (!webrtcService.localStream) {
          try {
            const stream = await webrtcService.startLocalMedia({
              video: incomingMediaType !== 'audio',
              audio: true,
            });
            setLocalStream(stream);
          } catch {
            // receive-only fallback
          }
        }

        upsertRemotePeer(fromUserId, {
          displayName: fromDisplayName || fromUsername || peerRef.current?.displayName || 'Participant',
        });

        webrtcService.createPeerConnectionForPeer(fromUserId, {
          onIceCandidate: (candidate) => {
            socketService.emit('ice:candidate', {
              peerId: fromUserId,
              callId: callId || activeCallRef.current?.callId,
              candidate,
            });
          },
          onTrack: (stream) => {
            upsertRemotePeer(fromUserId, { stream, state: 'connected' });
          },
          onConnectionStateChange: (state) => {
            upsertRemotePeer(fromUserId, { state });
            if (state === 'connected') {
              setStatus('active');
            }
          },
        });

        const answer = await webrtcService.createAnswerForPeer(fromUserId, offer);
        socketService.emit('webrtc:answer', {
          peerId: fromUserId,
          callId: callId || activeCallRef.current?.callId,
          answer,
        });
        setStatus('active');
      } catch (err) {
        toast.error(err.message || 'Failed to answer WebRTC call');
      }
    };

    const handleAnswer = async ({ fromUserId, answer }) => {
      try {
        await webrtcService.applyAnswerForPeer(fromUserId, answer);
        setStatus('active');
      } catch (err) {
        toast.error(err.message || 'Failed to complete WebRTC handshake');
      }
    };

    const handleIce = async ({ fromUserId, candidate }) => {
      await webrtcService.addIceCandidateForPeer(fromUserId, candidate);
    };

    const handleRejected = ({ reason }) => {
      if (activeCallRef.current?.type === 'group') return;
      toast.error(`Call declined (${reason || 'busy'})`);
      webrtcService.cleanup();
      setLocalStream(null);
      setRemotePeers({});
      setActiveCall(null);
      offeredPeersRef.current.clear();
      setStatus('idle');
    };

    const handleEnded = () => {
      toast('Call ended');
      webrtcService.cleanup();
      setLocalStream(null);
      setRemotePeers({});
      setActiveCall(null);
      offeredPeersRef.current.clear();
      setStatus('idle');
      navigate('/calls');
    };

    const handleTimeout = ({ message }) => {
      toast.error(message || 'No answer — call stopped after 2 minutes');
      webrtcService.cleanup();
      setLocalStream(null);
      setRemotePeers({});
      setActiveCall(null);
      offeredPeersRef.current.clear();
      setStatus('idle');
      navigate('/calls');
    };

    socketService.on('call:accepted', handleCallAccepted);
    socketService.on('call:ready', handleCallReady);
    socketService.on('call:peers', handleCallPeers);
    socketService.on('call:participant-joined', handleParticipantJoined);
    socketService.on('call:participant-left', handleParticipantLeft);
    socketService.on('webrtc:offer', handleOffer);
    socketService.on('webrtc:answer', handleAnswer);
    socketService.on('ice:candidate', handleIce);
    socketService.on('call:rejected', handleRejected);
    socketService.on('call:ended', handleEnded);
    socketService.on('call:timeout', handleTimeout);

    return () => {
      if (activeCallRef.current?.callId) {
        socketService.emit('call:leave', { callId: activeCallRef.current.callId });
      }
      socketService.off('call:accepted', handleCallAccepted);
      socketService.off('call:ready', handleCallReady);
      socketService.off('call:peers', handleCallPeers);
      socketService.off('call:participant-joined', handleParticipantJoined);
      socketService.off('call:participant-left', handleParticipantLeft);
      socketService.off('webrtc:offer', handleOffer);
      socketService.off('webrtc:answer', handleAnswer);
      socketService.off('ice:candidate', handleIce);
      socketService.off('call:rejected', handleRejected);
      socketService.off('call:ended', handleEnded);
      socketService.off('call:timeout', handleTimeout);
      webrtcService.cleanup();
    };
  }, [incomingMediaType, incomingRole, currentUser?.id, currentUser?.displayName, currentUser?.username, navigate]);

  // Callee / Group join bootstrap from URL params
  useEffect(() => {
    if (!incomingCallId || (incomingRole !== 'callee' && incomingRole !== 'group')) return;

    let cancelled = false;
    const joinIncoming = async () => {
      const wantVideo = incomingMediaType !== 'audio';
      setMediaType(incomingMediaType);
      setVideoEnabled(wantVideo);
      setAudioEnabled(true);

      try {
        const stream = await webrtcService.startLocalMedia({ video: wantVideo, audio: true });
        if (!cancelled) setLocalStream(stream);
      } catch {
        toast('Camera/microphone unavailable — joining in receive-only mode');
      }

      if (cancelled) return;

      socketService.emit('call:join', {
        callId: incomingCallId,
        displayName: currentUser?.displayName || currentUser?.username,
      });

      if (incomingRole === 'callee' && incomingPeerId) {
        socketService.emit('call:ready', {
          callId: incomingCallId,
          peerId: incomingPeerId,
          mediaType: incomingMediaType,
        });
      } else if (incomingRole === 'group') {
        setStatus('active');
      }
    };

    joinIncoming();
    return () => {
      cancelled = true;
    };
  }, [incomingRole, incomingCallId, incomingPeerId, incomingMediaType, currentUser?.displayName, currentUser?.username]);

  const findOngoingCallWithUser = (userId) =>
    ongoingCalls.find(
      (c) => c.type !== 'group' && (c.initiatorId === userId || c.recipientId === userId)
    ) || null;

  const existingCallForSelected =
    callMode === 'one-to-one' && selectedUser ? findOngoingCallWithUser(selectedUser.id) : null;

  const toggleGroupUser = (u) => {
    setSelectedGroupUsers((prev) => {
      if (prev.some((x) => x.id === u.id)) {
        return prev.filter((x) => x.id !== u.id);
      }
      if (prev.length >= 9) {
        toast.error('Group calls support up to 10 participants total (you + 9 others)');
        return prev;
      }
      return [...prev, u];
    });
  };

  const handleReturnToExistingCall = async (existingCall) => {
    const peer = existingCall.participant || selectedUser;
    setSelectedUser(peer);
    setActiveCall(existingCall);
    activeCallRef.current = existingCall;
    setStatus(existingCall.status === 'active' ? 'active' : 'ringing');
    if (!webrtcService.localStream) {
      try {
        const stream = await webrtcService.startLocalMedia({ video: true, audio: true });
        setLocalStream(stream);
      } catch {
        // ignore
      }
    }
    socketService.emit('call:join', {
      callId: existingCall.callId,
      displayName: currentUser?.displayName || currentUser?.username,
    });
  };

  const handleEndExistingCall = async (existingCall) => {
    try {
      await callService.endCall(existingCall.callId || existingCall.id);
      const otherId =
        existingCall.initiatorId === currentUser?.id
          ? existingCall.recipientId
          : existingCall.initiatorId;
      socketService.emit('call:end', {
        callId: existingCall.callId,
        participantId: otherId,
        duration: existingCall.durationSeconds || 0,
      });
      setOngoingCalls((prev) => prev.filter((c) => c.callId !== existingCall.callId));
      toast.success('Previous call ended');
    } catch (err) {
      toast.error(err.message || 'Could not end call');
    }
  };

  const handleStartOneToOne = async (chosenMediaType = 'video') => {
    if (!selectedUser) {
      toast.error('Please select a user to call');
      return;
    }
    if (startingCall) return;

    const duplicate = findOngoingCallWithUser(selectedUser.id);
    if (duplicate) {
      toast.error(
        duplicate.status === 'active'
          ? `You are already on an active call with ${selectedUser.displayName}`
          : `A call with ${selectedUser.displayName} is already ringing`
      );
      return;
    }

    try {
      setStartingCall(true);
      const wantVideo = chosenMediaType === 'video';
      setMediaType(chosenMediaType);
      setVideoEnabled(wantVideo);
      setAudioEnabled(true);
      setDuration(0);
      offeredPeersRef.current.clear();
      setStatus('ringing');

      try {
        const stream = await webrtcService.startLocalMedia({ video: wantVideo, audio: true });
        setLocalStream(stream);
      } catch {
        toast('Camera/microphone unavailable — calling without local media');
      }

      const call = await callService.initiateCall(selectedUser.id, 'one-to-one', chosenMediaType);
      setActiveCall(call);
      activeCallRef.current = call;

      socketService.emit('call:join', {
        callId: call.callId,
        displayName: currentUser?.displayName || currentUser?.username,
      });
      toast.success(`Ringing ${selectedUser.displayName}...`);
    } catch (error) {
      webrtcService.cleanup();
      setLocalStream(null);
      setStatus('idle');
      toast.error(error.message || 'Failed to initiate call');
    } finally {
      setStartingCall(false);
    }
  };

  const handleStartGroupCall = async (chosenMediaType = 'video') => {
    if (selectedGroupUsers.length === 0) {
      toast.error('Select at least one participant for a group call');
      return;
    }
    if (startingCall) return;

    try {
      setStartingCall(true);
      const wantVideo = chosenMediaType === 'video';
      setMediaType(chosenMediaType);
      setVideoEnabled(wantVideo);
      setAudioEnabled(true);
      setDuration(0);
      offeredPeersRef.current.clear();
      setStatus('active');

      try {
        const stream = await webrtcService.startLocalMedia({ video: wantVideo, audio: true });
        setLocalStream(stream);
      } catch {
        toast('Camera/microphone unavailable — starting group call in receive-only mode');
      }

      const title = groupTitle.trim() || `Group Call (${selectedGroupUsers.length + 1})`;
      const call = await callService.createGroupCall(
        selectedGroupUsers.map((u) => u.id),
        title,
        chosenMediaType
      );
      setActiveCall(call);
      activeCallRef.current = call;

      socketService.emit('call:join', {
        callId: call.callId,
        displayName: currentUser?.displayName || currentUser?.username,
      });
      toast.success(`Group call "${title}" started! Invites sent.`);
    } catch (error) {
      webrtcService.cleanup();
      setLocalStream(null);
      setStatus('idle');
      toast.error(error.message || 'Failed to start group call');
    } finally {
      setStartingCall(false);
    }
  };

  const handleEndOrLeaveCall = async (leaveOnly = false) => {
    const currentCall = activeCallRef.current;
    const currentPeer = peerRef.current;
    try {
      if (currentCall) {
        await callService.endCall(currentCall.callId || currentCall.id, {
          screenShared: screenSharing,
          leaveOnly,
        });
        if (leaveOnly) {
          socketService.emit('call:leave', { callId: currentCall.callId });
        } else {
          socketService.emit('call:end', {
            callId: currentCall.callId,
            participantId: currentPeer?.id,
            duration,
          });
        }
      }
    } catch {
      // ignore
    } finally {
      webrtcService.cleanup();
      setLocalStream(null);
      setRemotePeers({});
      setActiveCall(null);
      offeredPeersRef.current.clear();
      setStatus('idle');
      setIsRecording(false);
      setScreenSharing(false);
      toast.success(leaveOnly ? 'Left group call' : 'Call ended');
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
        setLocalStream(stream);
        setScreenSharing(true);
        if (activeCallRef.current) {
          socketService.emit('screen:share:start', { callId: activeCallRef.current.callId });
        }
      } else {
        await webrtcService.stopScreenShare();
        if (webrtcService.localStream) setLocalStream(webrtcService.localStream);
        setScreenSharing(false);
        if (activeCallRef.current) {
          socketService.emit('screen:share:stop', { callId: activeCallRef.current.callId });
        }
      }
    } catch (err) {
      toast.error(err.message || 'Screen share failed');
    }
  };

  const toggleRecording = async () => {
    if (!activeCallRef.current) return;
    try {
      if (!isRecording) {
        await callService.recordCall(activeCallRef.current.callId || activeCallRef.current.id);
        setIsRecording(true);
        toast.success('Call recording started');
      } else {
        await callService.stopRecording(activeCallRef.current.callId || activeCallRef.current.id);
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

  const isGroupActive = activeCall?.type === 'group' || incomingRole === 'group';
  const remotePeerList = Object.values(remotePeers);
  const totalTiles = 1 + (remotePeerList.length || (isGroupActive ? 0 : 1));
  const gridColsClass =
    totalTiles <= 2
      ? 'grid-cols-1 lg:grid-cols-2'
      : totalTiles <= 4
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const statusLabel = {
    ringing: `Ringing (${formatTimer(ringSeconds)} / 02:00)`,
    connecting: 'Connecting...',
    active: isGroupActive
      ? `Group Call • ${remotePeerList.length + 1} in room`
      : 'Connected',
  }[status];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">
            {status !== 'idle' && isGroupActive && activeCall?.title
              ? activeCall.title
              : 'Video & Voice Call Room'}
          </h1>
          <p className="text-gray-400 text-sm">
            1-to-1 &amp; Group WebRTC calling (up to 10 participants) with screen sharing
          </p>
        </div>
        {status !== 'idle' && status !== 'ended' && (
          <div className="flex items-center space-x-3 bg-slate-800 px-4 py-2 rounded-xl border border-slate-700">
            <span
              className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                status === 'active' ? 'bg-green-500' : 'bg-amber-400'
              }`}
            />
            <span className="text-white font-mono">{formatTimer(duration)}</span>
            <span className="text-xs text-gray-300 uppercase">{statusLabel}</span>
          </div>
        )}
      </div>

      {status === 'idle' || status === 'ended' ? (
        <div className="bg-slate-800/60 border border-slate-700 rounded-2xl p-6 max-w-2xl space-y-5">
          {/* Mode Toggle: 1-to-1 vs Group Call */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-900 rounded-xl border border-slate-700">
            <button
              type="button"
              onClick={() => setCallMode('one-to-one')}
              className={`flex items-center justify-center space-x-2 py-2.5 rounded-lg font-semibold text-sm transition-colors ${
                callMode === 'one-to-one'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <FiUser size={16} />
              <span>1-to-1 Call</span>
            </button>
            <button
              type="button"
              onClick={() => setCallMode('group')}
              className={`flex items-center justify-center space-x-2 py-2.5 rounded-lg font-semibold text-sm transition-colors ${
                callMode === 'group'
                  ? 'bg-purple-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <FiUsers size={16} />
              <span>Group Call (up to 10)</span>
            </button>
          </div>

          {callMode === 'group' && (
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1.5 uppercase tracking-wider">
                Group Call Title
              </label>
              <input
                type="text"
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="e.g. Team Standup, Study Session..."
                className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:border-purple-500"
              />
            </div>
          )}

          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              {callMode === 'group'
                ? `Select Participants (${selectedGroupUsers.length} / 9)`
                : 'Choose a Contact to Call'}
            </h2>
            {callMode === 'group' && selectedGroupUsers.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedGroupUsers([])}
                className="text-xs text-gray-400 hover:text-white"
              >
                Clear selection
              </button>
            )}
          </div>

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
              contacts.map((u) => {
                const ongoing = callMode === 'one-to-one' ? findOngoingCallWithUser(u.id) : null;
                const isSelected =
                  callMode === 'group'
                    ? selectedGroupUsers.some((x) => x.id === u.id)
                    : selectedUser?.id === u.id;

                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => (callMode === 'group' ? toggleGroupUser(u) : setSelectedUser(u))}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border transition-colors ${
                      isSelected
                        ? callMode === 'group'
                          ? 'bg-purple-600/20 border-purple-500 text-white'
                          : 'bg-blue-600/20 border-blue-500 text-white'
                        : 'bg-slate-700/40 border-slate-700 text-gray-200 hover:bg-slate-700'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      {callMode === 'group' && (
                        <div
                          className={`w-5 h-5 rounded border flex items-center justify-center ${
                            isSelected
                              ? 'bg-purple-600 border-purple-500 text-white'
                              : 'border-gray-500'
                          }`}
                        >
                          {isSelected && <FiCheck size={13} />}
                        </div>
                      )}
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold">
                        <FiUser size={18} />
                      </div>
                      <div className="text-left">
                        <p className="font-medium">{u.displayName}</p>
                        <p className="text-xs text-gray-400">@{u.username}</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      {ongoing && (
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300">
                          {ongoing.status === 'active' ? 'In Call' : 'Ringing'}
                        </span>
                      )}
                      <span className="text-xs uppercase px-2 py-1 rounded bg-slate-800 text-gray-300">
                        {u.tier}
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <p className="text-gray-400 text-sm text-center py-6">No users found</p>
            )}
          </div>

          {callMode === 'group' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleStartGroupCall('audio')}
                disabled={selectedGroupUsers.length === 0 || startingCall}
                className="flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl transition-all"
              >
                <FiPhone size={20} />
                <span>Start Group Voice Call</span>
              </button>
              <button
                type="button"
                onClick={() => handleStartGroupCall('video')}
                disabled={selectedGroupUsers.length === 0 || startingCall}
                className="flex items-center justify-center space-x-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl transition-all"
              >
                <FiUsers size={20} />
                <span>Start Group Video Call</span>
              </button>
            </div>
          ) : existingCallForSelected ? (
            <div className="p-4 rounded-xl bg-amber-900/20 border border-amber-500/40 space-y-3">
              <p className="text-sm text-amber-200 font-medium">
                {existingCallForSelected.status === 'active'
                  ? `You are already on an active call with ${selectedUser.displayName}.`
                  : `A call with ${selectedUser.displayName} is already ringing.`}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => handleReturnToExistingCall(existingCallForSelected)}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
                >
                  Return to Call
                </button>
                <button
                  onClick={() => handleEndExistingCall(existingCallForSelected)}
                  className="bg-red-600 hover:bg-red-700 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
                >
                  End Call
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={() => handleStartOneToOne('audio')}
                disabled={!selectedUser || startingCall}
                className="flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl transition-all"
              >
                <FiPhone size={20} />
                <span>{selectedUser ? `Voice Call ${selectedUser.displayName}` : 'Voice Call'}</span>
              </button>

              <button
                onClick={() => handleStartOneToOne('video')}
                disabled={!selectedUser || startingCall}
                className="flex items-center justify-center space-x-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl transition-all"
              >
                <FiPhoneCall size={20} />
                <span>{selectedUser ? `Video Call ${selectedUser.displayName}` : 'Video Call'}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`grid ${gridColsClass} gap-4`}>
            {/* Remote participants */}
            {remotePeerList.length > 0 ? (
              remotePeerList.map((peer) => <RemoteVideoTile key={peer.peerId} peer={peer} />)
            ) : !isGroupActive ? (
              <div className="relative video-surface bg-black rounded-2xl overflow-hidden aspect-video border border-slate-700 flex items-center justify-center">
                <div className="text-center space-y-3 p-6">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-3xl font-bold mx-auto animate-pulse">
                    {(selectedUser?.displayName || 'P').charAt(0).toUpperCase()}
                  </div>
                  <p className="text-white font-semibold">
                    {selectedUser?.displayName || 'Remote Participant'}
                  </p>
                  <p className="text-sm text-gray-400">
                    {status === 'ringing'
                      ? 'Ringing... waiting for them to pick up'
                      : 'Establishing peer connection...'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="relative bg-slate-800/60 rounded-2xl overflow-hidden aspect-video border border-dashed border-slate-600 flex items-center justify-center">
                <div className="text-center space-y-2 p-6">
                  <FiUsers size={36} className="text-purple-400 mx-auto animate-pulse" />
                  <p className="text-white font-semibold">Waiting for participants to join...</p>
                  <p className="text-xs text-gray-400">
                    Invited users can pick up from their incoming call popup or /calls page
                  </p>
                </div>
              </div>
            )}

            {/* Local video tile */}
            <div className="relative video-surface bg-slate-900 rounded-2xl overflow-hidden aspect-video border border-slate-700 flex items-center justify-center">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover ${
                  localStream && (videoEnabled || screenSharing) ? '' : 'hidden'
                }`}
              />
              {(!localStream || (!videoEnabled && !screenSharing)) && (
                <div className="text-center space-y-2">
                  <div className="w-20 h-20 rounded-full bg-slate-700 flex items-center justify-center text-white text-3xl font-bold mx-auto">
                    {(currentUser?.displayName || currentUser?.username || 'Y')
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                  <p className="text-sm text-gray-400">
                    {mediaType === 'audio' ? 'Voice Call (Camera Off)' : 'Camera Off'}
                  </p>
                </div>
              )}
              <div className="absolute bottom-3 left-3 bg-black/60 text-white text-xs px-3 py-1 rounded-full">
                You {screenSharing ? '(Screen Sharing)' : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 bg-slate-800/80 border border-slate-700 p-4 rounded-2xl">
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
              onClick={() => setShowCallBoard((prev) => !prev)}
              className={`p-4 rounded-full transition-colors ${
                showCallBoard ? 'bg-purple-600 text-white' : 'bg-slate-700 text-white hover:bg-slate-600'
              }`}
              title="Toggle collaborative teaching board"
            >
              <FiEdit3 size={22} />
            </button>

            <button
              onClick={toggleRecording}
              className={`p-4 rounded-full transition-colors ${
                isRecording
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-slate-700 text-white hover:bg-slate-600'
              }`}
              title={isRecording ? 'Stop recording' : 'Start recording'}
            >
              <FiCircle size={22} />
            </button>

            {isGroupActive && (
              <button
                onClick={() => handleEndOrLeaveCall(true)}
                className="flex items-center space-x-2 px-5 py-3.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors"
                title="Leave group call without ending it for others"
              >
                <FiLogOut size={18} />
                <span className="text-sm">Leave</span>
              </button>
            )}

            <button
              onClick={() => handleEndOrLeaveCall(false)}
              className="p-4 rounded-full bg-red-600 hover:bg-red-700 text-white transition-colors"
              title={isGroupActive ? 'End call for all' : 'End call'}
            >
              <FiPhoneOff size={22} />
            </button>
          </div>

          {showCallBoard && activeCall?.callId && (
            <div className="animate-scaleIn">
              <WhiteboardCanvas
                roomId={activeCall.callId}
                initialTitle={activeCall.title ? `${activeCall.title} — Board` : 'Call Teaching Board'}
                compact
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
