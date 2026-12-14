import React, { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import {
  FiPhone,
  FiVideo,
  FiVideoOff,
  FiMic,
  FiMicOff,
  FiPhoneOff,
  FiSearch,
  FiX,
  FiMinimize2,
  FiMaximize2,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import callService from '../services/callService';
import userService from '../services/userService';
import socketService from '../services/socketService';
import webrtcService from '../services/webrtcService';

function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function BoardCallWidget({
  boardId = null,
  boardTitle = 'Desk Board',
  isExternallyLive = false,
  onBeforeCallStart = null,
  onCallStateChange = null,
}) {
  const currentUser = useSelector((state) => state.auth.user);
  const [searchParams, setSearchParams] = useSearchParams();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');
  const [loadingContacts, setLoadingContacts] = useState(false);

  const [activeCall, setActiveCall] = useState(null); // { callId, peerId, peerName, mediaType, role }
  const [callStatus, setCallStatus] = useState('idle'); // idle | ringing | connecting | active
  const [duration, setDuration] = useState(0);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);
  const [localStream, setLocalStream] = useState(null);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const activeCallRef = useRef(null);
  const offeredRef = useRef(false);
  const autoJoinedCallRef = useRef(null);

  useEffect(() => {
    activeCallRef.current = activeCall;
    if (onCallStateChange) {
      onCallStateChange(Boolean(activeCall));
    }
  }, [activeCall, onCallStateChange]);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, minimized, callStatus]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, minimized, callStatus]);

  // Load contacts when picker opens
  useEffect(() => {
    if (!pickerOpen) return;
    let active = true;
    const load = async () => {
      try {
        setLoadingContacts(true);
        const list = await userService.searchUsers(search, 20);
        if (!active) return;
        setContacts((list || []).filter((u) => u.id !== currentUser?.id));
      } catch {
        // ignore
      } finally {
        if (active) setLoadingContacts(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [pickerOpen, search, currentUser?.id]);

  // Call duration timer
  useEffect(() => {
    if (callStatus !== 'active') return undefined;
    const timer = setInterval(() => setDuration((d) => d + 1), 1000);
    return () => clearInterval(timer);
  }, [callStatus]);

  const cleanupCall = () => {
    webrtcService.cleanup();
    setActiveCall(null);
    setCallStatus('idle');
    setDuration(0);
    setRemoteStream(null);
    setLocalStream(null);
    offeredRef.current = false;
  };

  // Helper to create or reuse a peer connection using the backend's exact event names
  const ensurePeer = (peerId, callId) => {
    return webrtcService.createPeerConnectionForPeer(peerId, {
      onIceCandidate: (candidate) => {
        socketService.emit('ice:candidate', {
          callId,
          peerId,
          candidate,
        });
      },
      onTrack: (stream) => {
        setRemoteStream(stream);
        setCallStatus('active');
      },
      onConnectionStateChange: (state) => {
        if (state === 'connected') setCallStatus('active');
      },
    });
  };

  // Auto-join live board call when callee picks up from IncomingCallModal (?joinCall=...)
  useEffect(() => {
    const joinCallId = searchParams.get('joinCall');
    const peerId = searchParams.get('peerId');
    const peerName = searchParams.get('peerName') || 'Caller';
    const mediaType = searchParams.get('mediaType') || 'video';

    if (!joinCallId || !peerId || autoJoinedCallRef.current === joinCallId) return;
    autoJoinedCallRef.current = joinCallId;

    const joinIncomingBoardCall = async () => {
      const wantVideo = mediaType === 'video';
      setAudioEnabled(true);
      setVideoEnabled(wantVideo);
      setMinimized(false);
      setActiveCall({
        callId: joinCallId,
        peerId,
        peerName,
        mediaType,
        role: 'callee',
      });
      setCallStatus('connecting');

      try {
        const stream = await webrtcService.startLocalMedia({ audio: true, video: wantVideo });
        setLocalStream(stream);
      } catch {
        toast('Camera/mic unavailable — connected to shared board & call audio');
      }

      // Notify caller that callee's WebRTC is ready for the offer
      socketService.emit('call:ready', {
        callId: joinCallId,
        peerId,
        mediaType,
      });

      // Clean URL params so refreshing doesn't re-join an ended call
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('joinCall');
      nextParams.delete('peerId');
      nextParams.delete('peerName');
      nextParams.delete('mediaType');
      setSearchParams(nextParams, { replace: true });
    };

    joinIncomingBoardCall();
  }, [searchParams, setSearchParams]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (activeCallRef.current) {
        callService.endCall(activeCallRef.current.callId).catch(() => {});
        socketService.emit('call:end', {
          callId: activeCallRef.current.callId,
          participantId: activeCallRef.current.peerId,
        });
        webrtcService.cleanup();
      }
    };
  }, []);

  // Socket.io WebRTC signaling while an in-board call is active
  useEffect(() => {
    if (!activeCall) return undefined;

    const sendOffer = async () => {
      const current = activeCallRef.current;
      if (!current || offeredRef.current) return;
      offeredRef.current = true;
      try {
        ensurePeer(current.peerId, current.callId);
        const offer = await webrtcService.createOfferForPeer(current.peerId);
        socketService.emit('webrtc:offer', {
          callId: current.callId,
          peerId: current.peerId,
          offer,
          senderName: currentUser?.displayName || currentUser?.username,
        });
      } catch {
        offeredRef.current = false;
      }
    };

    const onAccepted = ({ callId }) => {
      if (callId !== activeCallRef.current?.callId) return;
      setCallStatus('active');
      toast.success(`${activeCallRef.current?.peerName || 'Participant'} joined the board call`);
    };

    const onReady = ({ callId }) => {
      if (callId !== activeCallRef.current?.callId) return;
      setCallStatus('active');
      if (activeCallRef.current?.role === 'caller') {
        sendOffer();
      }
    };

    const onOffer = async ({ callId, fromUserId, offer }) => {
      if (callId !== activeCallRef.current?.callId || !offer) return;
      const targetPeer = fromUserId || activeCallRef.current.peerId;
      try {
        ensurePeer(targetPeer, callId);
        const answer = await webrtcService.createAnswerForPeer(targetPeer, offer);
        socketService.emit('webrtc:answer', {
          callId,
          peerId: targetPeer,
          answer,
        });
        setCallStatus('active');
      } catch {
        // ignore
      }
    };

    const onAnswer = async ({ callId, fromUserId, answer }) => {
      if (callId !== activeCallRef.current?.callId || !answer) return;
      try {
        await webrtcService.handleAnswerForPeer(
          fromUserId || activeCallRef.current.peerId,
          answer
        );
        setCallStatus('active');
      } catch {
        // ignore
      }
    };

    const onIce = async ({ callId, fromUserId, candidate }) => {
      if (callId !== activeCallRef.current?.callId || !candidate) return;
      try {
        await webrtcService.addIceCandidateForPeer(
          fromUserId || activeCallRef.current.peerId,
          candidate
        );
      } catch {
        // ignore
      }
    };

    const onRejected = ({ callId }) => {
      if (callId !== activeCallRef.current?.callId) return;
      toast('Call declined');
      cleanupCall();
    };

    const onEnded = ({ callId }) => {
      if (callId && callId !== activeCallRef.current?.callId) return;
      toast('Call ended');
      cleanupCall();
    };

    const onTimeout = ({ callId }) => {
      if (callId && callId !== activeCallRef.current?.callId) return;
      toast('No answer (2 min timeout)');
      cleanupCall();
    };

    socketService.on('call:accepted', onAccepted);
    socketService.on('call:ready', onReady);
    socketService.on('webrtc:offer', onOffer);
    socketService.on('webrtc:answer', onAnswer);
    socketService.on('ice:candidate', onIce);
    socketService.on('call:rejected', onRejected);
    socketService.on('call:ended', onEnded);
    socketService.on('call:timeout', onTimeout);

    return () => {
      socketService.off('call:accepted', onAccepted);
      socketService.off('call:ready', onReady);
      socketService.off('webrtc:offer', onOffer);
      socketService.off('webrtc:answer', onAnswer);
      socketService.off('ice:candidate', onIce);
      socketService.off('call:rejected', onRejected);
      socketService.off('call:ended', onEnded);
      socketService.off('call:timeout', onTimeout);
    };
  }, [activeCall, currentUser?.displayName, currentUser?.username]);

  const handleStartCall = async (targetUser, mediaType = 'video') => {
    try {
      setPickerOpen(false);
      const wantVideo = mediaType === 'video';
      setAudioEnabled(true);
      setVideoEnabled(wantVideo);
      offeredRef.current = false;

      // Ensure board is saved and shared (public + collaborative-ready) BEFORE callee opens it!
      if (onBeforeCallStart) {
        await onBeforeCallStart();
      }

      try {
        const stream = await webrtcService.startLocalMedia({ audio: true, video: wantVideo });
        setLocalStream(stream);
      } catch {
        toast('Camera/mic unavailable — starting board call signaling');
      }

      const call = await callService.initiateCall(targetUser.id, 'one-to-one', mediaType, {
        boardId,
        boardTitle,
      });
      const callId = call.callId || call.id;

      setActiveCall({
        callId,
        peerId: targetUser.id,
        peerName: targetUser.displayName || targetUser.username,
        mediaType,
        role: 'caller',
      });
      setCallStatus('ringing');
      setMinimized(false);

      toast.success(`Calling ${targetUser.displayName || targetUser.username} onto this board...`);
    } catch (err) {
      webrtcService.cleanup();
      setLocalStream(null);
      toast.error(err.response?.data?.message || err.message || 'Could not start call');
    }
  };

  const handleHangUp = async () => {
    const current = activeCallRef.current;
    if (!current) return;
    try {
      await callService.endCall(current.callId, { duration });
    } catch {
      // ignore
    }
    socketService.emit('call:end', {
      callId: current.callId,
      participantId: current.peerId,
      duration,
    });
    cleanupCall();
    toast.success('Call ended');
  };

  const toggleMic = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    webrtcService.toggleAudio(next);
  };

  const toggleCam = () => {
    const next = !videoEnabled;
    setVideoEnabled(next);
    webrtcService.toggleVideo(next);
  };

  const isLive = Boolean(activeCall) || isExternallyLive;

  return (
    <div className="relative">
      {/* Top-bar Live / Call Pill matching showcase image */}
      <button
        type="button"
        onClick={() => {
          if (activeCall) {
            setMinimized((m) => !m);
          } else if (!isExternallyLive) {
            setPickerOpen((o) => !o);
          }
        }}
        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all border ${
          isLive
            ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-200/90 dark:border-rose-400/30 text-rose-600 dark:text-rose-300 shadow-sm'
            : 'bg-rose-50/90 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border-rose-200/80 dark:border-rose-400/30 text-rose-600 dark:text-rose-300'
        }`}
        title={activeCall ? 'Toggle floating call window' : 'Call someone onto this exact board'}
      >
        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
        <span>
          {activeCall
            ? callStatus === 'active'
              ? `Live · ${formatTimer(duration)}`
              : callStatus === 'connecting'
              ? 'Connecting...'
              : 'Ringing...'
            : isExternallyLive
            ? 'Live'
            : 'Live Call'}
        </span>
      </button>

      {/* Contact Picker Popover to Start Call Directly From Board */}
      {pickerOpen && !activeCall && (
        <div className="absolute right-0 mt-2 w-72 rounded-2xl glass-overlay p-3 shadow-2xl z-40">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
              <FiPhone size={13} className="text-rose-500" />
              Call Onto This Board
            </span>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-slate-500"
            >
              <FiX size={14} />
            </button>
          </div>

          <div className="relative mb-2">
            <FiSearch
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user to call..."
              className="w-full pl-7 pr-2.5 py-1.5 rounded-xl text-xs border text-slate-800 dark:text-white"
            />
          </div>

          <div className="max-h-52 overflow-y-auto space-y-1">
            {loadingContacts ? (
              <p className="text-xs text-slate-500 text-center py-4">Loading contacts...</p>
            ) : contacts.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">No users found</p>
            ) : (
              contacts.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-white/60 dark:hover:bg-white/10"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                      {(u.displayName || u.username || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {u.displayName || u.username}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">@{u.username}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartCall(u, 'audio')}
                      className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-600 hover:text-white transition-colors"
                      title="Voice Call on Board"
                    >
                      <FiPhone size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartCall(u, 'video')}
                      className="p-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-600 text-blue-600 hover:text-white transition-colors"
                      title="Video Call on Board"
                    >
                      <FiVideo size={12} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Floating In-Board Live Call Picture-in-Picture Dock */}
      {activeCall && !minimized && (
        <div className="fixed bottom-20 right-5 w-64 rounded-2xl video-surface shadow-2xl overflow-hidden z-50 border border-white/20">
          <div className="flex items-center justify-between px-3 py-2 bg-black/50 text-white">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse flex-shrink-0" />
              <span className="text-xs font-semibold truncate">{activeCall.peerName}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-slate-300 font-mono">
                {callStatus === 'active'
                  ? formatTimer(duration)
                  : callStatus === 'connecting'
                  ? 'Connecting'
                  : 'Ringing'}
              </span>
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="p-1 rounded hover:bg-white/15 text-slate-300"
                title="Minimize call preview"
              >
                <FiMinimize2 size={12} />
              </button>
            </div>
          </div>

          <div className="relative aspect-video bg-slate-950 flex items-center justify-center">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover ${remoteStream ? '' : 'hidden'}`}
            />
            {!remoteStream && (
              <div className="text-center p-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-sky-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg mx-auto mb-1">
                  {(activeCall.peerName || 'U').charAt(0).toUpperCase()}
                </div>
                <p className="text-[11px] text-slate-300">
                  {callStatus === 'active'
                    ? 'Connected on same board'
                    : callStatus === 'connecting'
                    ? 'Connecting media...'
                    : 'Ringing...'}
                </p>
              </div>
            )}

            {/* Local Self Preview */}
            {localStream && videoEnabled && (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="absolute bottom-2 right-2 w-20 aspect-video rounded-lg object-cover border border-white/30 shadow"
              />
            )}
          </div>

          <div className="flex items-center justify-center gap-2.5 py-2.5 bg-black/60">
            <button
              type="button"
              onClick={toggleMic}
              className={`p-2 rounded-full text-white transition-colors ${
                audioEnabled ? 'bg-white/15 hover:bg-white/25' : 'bg-rose-600'
              }`}
              title={audioEnabled ? 'Mute mic' : 'Unmute mic'}
            >
              {audioEnabled ? <FiMic size={14} /> : <FiMicOff size={14} />}
            </button>
            <button
              type="button"
              onClick={toggleCam}
              className={`p-2 rounded-full text-white transition-colors ${
                videoEnabled ? 'bg-white/15 hover:bg-white/25' : 'bg-rose-600'
              }`}
              title={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
            >
              {videoEnabled ? <FiVideo size={14} /> : <FiVideoOff size={14} />}
            </button>
            <button
              type="button"
              onClick={handleHangUp}
              className="p-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white transition-colors"
              title="End call"
            >
              <FiPhoneOff size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Minimized Call Chip */}
      {activeCall && minimized && (
        <div className="fixed bottom-20 right-5 rounded-full video-surface px-3.5 py-2 shadow-xl z-50 flex items-center gap-2.5 border border-white/20">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
          <span className="text-xs font-semibold text-white max-w-[110px] truncate">
            {activeCall.peerName}
          </span>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="p-1 rounded-full bg-white/15 hover:bg-white/25 text-white"
            title="Expand call video"
          >
            <FiMaximize2 size={12} />
          </button>
          <button
            type="button"
            onClick={handleHangUp}
            className="p-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white"
            title="End call"
          >
            <FiPhoneOff size={12} />
          </button>
        </div>
      )}
    </div>
  );
}

export default React.memo(BoardCallWidget);
