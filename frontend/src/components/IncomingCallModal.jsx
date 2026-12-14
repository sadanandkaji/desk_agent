import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { FiPhone, FiPhoneOff, FiVideo, FiUsers } from 'react-icons/fi';
import toast from 'react-hot-toast';
import callService from '../services/callService';
import socketService from '../services/socketService';
import { rejectCall, setIncomingCall } from '../redux/slices/callSlice';

export default function IncomingCallModal() {
  const incomingCall = useSelector((state) => state.call.incomingCall);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  // Auto-dismiss 1-to-1 ringing modal after 2 minutes if unanswered
  useEffect(() => {
    if (!incomingCall) return undefined;
    if (incomingCall.type === 'group') return undefined;
    const createdMs = incomingCall.createdAt ? new Date(incomingCall.createdAt).getTime() : Date.now();
    const remainingMs = Math.max(1000, 2 * 60 * 1000 - (Date.now() - createdMs));
    const timer = setTimeout(() => {
      dispatch(setIncomingCall(null));
      toast('Missed call (timed out after 2 minutes)');
    }, remainingMs);
    return () => clearTimeout(timer);
  }, [incomingCall, dispatch]);

  if (!incomingCall) return null;

  const isGroup = incomingCall.type === 'group';
  const isVideo = (incomingCall.mediaType || 'video') === 'video';
  const callerName = incomingCall.callerName || incomingCall.callerUsername || 'Someone';
  const groupTitle = incomingCall.title || 'Group Call';

  const handleAccept = async (answerMediaType = 'video') => {
    if (busy) return;
    setBusy(true);
    try {
      const cid = incomingCall.callId || incomingCall.id;
      await callService.acceptCall(cid);
      dispatch(setIncomingCall(null));

      // If this call was started from a Desk Board, open that EXACT same board with live call connected!
      if (incomingCall.boardId && !isGroup) {
        const boardParams = new URLSearchParams({
          joinCall: cid,
          peerId: incomingCall.callerId,
          peerName: callerName,
          mediaType: answerMediaType,
        });
        navigate(`/board/${incomingCall.boardId}?${boardParams.toString()}`);
        return;
      }

      const params = new URLSearchParams({
        callId: cid,
        role: isGroup ? 'group' : 'callee',
        peerId: incomingCall.callerId,
        peerName: callerName,
        mediaType: answerMediaType,
        ...(isGroup ? { title: groupTitle } : {}),
      });
      navigate(`/call/new?${params.toString()}`);
    } catch (error) {
      toast.error(error.message || 'Could not accept call');
      dispatch(setIncomingCall(null));
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await callService.rejectCall(incomingCall.callId || incomingCall.id, 'declined');
      if (!isGroup) {
        socketService.emit('call:reject', {
          callId: incomingCall.callId || incomingCall.id,
          callerId: incomingCall.callerId,
          reason: 'declined',
        });
      }
    } catch {
      // ignore if already ended
    } finally {
      dispatch(rejectCall());
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-md p-4 animate-fadeIn">
      <div className="w-full max-w-sm glass-panel rounded-3xl p-7 shadow-2xl text-center space-y-6 animate-scaleIn">
        <div className="relative mx-auto w-24 h-24">
          <span className="absolute inset-0 rounded-full bg-sky-400/35 animate-ping" />
          <span className="absolute -inset-2 rounded-full bg-emerald-400/20 animate-pulse" />
          <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-sky-400 via-blue-600 to-purple-600 flex items-center justify-center text-white text-4xl font-bold shadow-xl ring-4 ring-white/40">
            {isGroup ? <FiUsers size={38} /> : callerName.charAt(0).toUpperCase()}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-green-400 mb-1">
            Incoming {isGroup ? 'Group ' : ''}
            {isVideo ? 'Video' : 'Voice'} Call
          </p>
          <h2 className="text-2xl font-bold text-white truncate">
            {isGroup ? groupTitle : callerName}
          </h2>
          {isGroup ? (
            <p className="text-sm text-gray-400">
              Hosted by {callerName}
              {incomingCall.participantCount ? ` • ${incomingCall.participantCount} invited` : ''}
            </p>
          ) : (
            incomingCall.callerUsername && (
              <p className="text-sm text-gray-400">@{incomingCall.callerUsername}</p>
            )
          )}
          {incomingCall.boardId && (
            <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 text-xs font-semibold">
              <span>Live Board: {incomingCall.boardTitle || 'Shared Desk Board'}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            onClick={handleReject}
            disabled={busy}
            className="flex flex-col items-center gap-1.5 group disabled:opacity-50"
          >
            <div className="w-14 h-14 rounded-full bg-red-600 hover:bg-red-700 flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-105">
              <FiPhoneOff size={24} />
            </div>
            <span className="text-xs text-gray-300">Decline</span>
          </button>

          <button
            onClick={() => handleAccept('audio')}
            disabled={busy}
            className="flex flex-col items-center gap-1.5 group disabled:opacity-50"
          >
            <div className="w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-105">
              <FiPhone size={24} />
            </div>
            <span className="text-xs text-gray-300">{isGroup ? 'Join Audio' : 'Audio'}</span>
          </button>

          <button
            onClick={() => handleAccept('video')}
            disabled={busy}
            className="flex flex-col items-center gap-1.5 group disabled:opacity-50"
          >
            <div className="w-14 h-14 rounded-full bg-green-600 hover:bg-green-700 flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-105">
              <FiVideo size={24} />
            </div>
            <span className="text-xs text-gray-300">{isGroup ? 'Join Video' : 'Video Pick Up'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
