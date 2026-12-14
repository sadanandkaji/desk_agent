import React, { useEffect, useState } from 'react';
import {
  FiPhone,
  FiPhoneOff,
  FiVideo,
  FiClock,
  FiUser,
  FiUsers,
  FiSearch,
  FiPlus,
  FiCheckCircle,
  FiXCircle,
} from 'react-icons/fi';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import callService from '../services/callService';
import socketService from '../services/socketService';
import toast from 'react-hot-toast';

export default function CallsPage() {
  const currentUser = useSelector((state) => state.auth.user);
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const navigate = useNavigate();

  useEffect(() => {
    fetchCalls();
  }, [filterStatus]);

  useEffect(() => {
    const refresh = () => fetchCalls();
    socketService.on('call:incoming', refresh);
    socketService.on('call:ended', refresh);
    socketService.on('call:rejected', refresh);
    return () => {
      socketService.off('call:incoming', refresh);
      socketService.off('call:ended', refresh);
      socketService.off('call:rejected', refresh);
    };
  }, [filterStatus]);

  const fetchCalls = async () => {
    try {
      setLoading(true);
      const data = await callService.getCallHistory({
        limit: 50,
        status: filterStatus === 'all' ? null : filterStatus,
      });
      setCalls(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(error.message || 'Failed to load call history');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptCall = async (call, mediaType = 'video') => {
    try {
      await callService.acceptCall(call.callId || call.id);
      const isGroup = call.type === 'group';
      const peerId = call.initiatorId;
      const peerName = call.initiatorName || call.participant?.displayName || 'Caller';
      const params = new URLSearchParams({
        callId: call.callId || call.id,
        role: isGroup ? 'group' : 'callee',
        peerId,
        peerName,
        mediaType,
        ...(isGroup ? { title: call.title || 'Group Call' } : {}),
      });
      navigate(`/call/new?${params.toString()}`);
    } catch (err) {
      toast.error(err.message || 'Could not pick up call');
      fetchCalls();
    }
  };

  const handleRejectCall = async (call) => {
    try {
      await callService.rejectCall(call.callId || call.id, 'declined');
      socketService.emit('call:reject', {
        callId: call.callId || call.id,
        callerId: call.initiatorId,
        reason: 'declined',
      });
      toast.success('Call declined');
      fetchCalls();
    } catch (err) {
      toast.error(err.message || 'Failed to decline call');
    }
  };

  const handleEndOngoingCall = async (call) => {
    try {
      await callService.endCall(call.callId || call.id);
      socketService.emit('call:end', {
        callId: call.callId || call.id,
        participantId: call.participant?.id || call.recipientId,
        duration: call.durationSeconds || 0,
      });
      toast.success('Call ended');
      fetchCalls();
    } catch (err) {
      toast.error(err.message || 'Failed to end call');
    }
  };

  // Track which peer IDs currently have an active or ringing call with us
  const busyPeerIds = new Set(
    calls
      .filter((c) => ['ringing', 'active', 'pending', 'on_hold'].includes(c.status))
      .map((c) => c.participant?.id)
      .filter(Boolean)
  );

  const filteredCalls = calls.filter((call) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      call.recipientName?.toLowerCase().includes(q) ||
      call.initiatorName?.toLowerCase().includes(q) ||
      call.participant?.displayName?.toLowerCase().includes(q) ||
      call.participant?.username?.toLowerCase().includes(q)
    );
  });

  const getStatusColor = (status) => {
    switch (status) {
      case 'ended':
        return 'bg-green-500/20 border-green-500/30 text-green-300';
      case 'no_answer':
      case 'rejected':
      case 'missed':
        return 'bg-red-500/20 border-red-500/30 text-red-300';
      case 'active':
      case 'ringing':
        return 'bg-blue-500/20 border-blue-500/30 text-blue-300';
      default:
        return 'bg-gray-500/20 border-gray-500/30 text-gray-300';
    }
  };

  const getStatusIcon = (status) => {
    if (status === 'ended') return <FiCheckCircle size={14} />;
    if (['no_answer', 'rejected', 'missed'].includes(status)) return <FiXCircle size={14} />;
    return <FiPhone size={14} />;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 rounded-2xl">
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white mb-1 sm:mb-2">Your Calls</h1>
            <p className="text-gray-400">Manage, answer, and start WebRTC video &amp; voice calls</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/call/new?mode=group"
              className="inline-flex items-center space-x-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-bold py-3 px-5 rounded-xl transition-all shadow-lg w-fit"
            >
              <FiUsers size={19} />
              <span>Group Call</span>
            </Link>
            <Link
              to="/call/new"
              className="inline-flex items-center space-x-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg w-fit"
            >
              <FiPlus size={20} />
              <span>New Call</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1 relative">
            <FiSearch
              className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              size={20}
            />
            <input
              type="text"
              placeholder="Search by contact name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Calls</option>
            <option value="ringing">Ringing</option>
            <option value="active">Active</option>
            <option value="ended">Completed</option>
            <option value="missed">Missed</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-blue-600/20 animate-pulse mb-4">
            <FiPhone size={32} className="text-blue-400" />
          </div>
          <p className="text-gray-400 text-lg">Loading calls...</p>
        </div>
      ) : filteredCalls.length > 0 ? (
        <div className="space-y-3">
          {filteredCalls.map((call) => {
            const dur = call.durationSeconds || 0;
            const peer = call.participant;
            const isGroup = call.type === 'group';
            const peerName = isGroup
              ? call.title || 'Group Call'
              : peer?.displayName || call.recipientName || call.initiatorName || 'Unknown';
            const peerId = peer?.id || call.recipientId;
            const selfParticipant = Array.isArray(call.participants)
              ? call.participants.find((p) => p.userId === currentUser?.id)
              : null;
            const isIncomingRinging =
              (call.status === 'ringing' &&
                (call.direction === 'incoming' ||
                  (currentUser?.id && call.recipientId === currentUser.id))) ||
              (isGroup && call.status === 'active' && selfParticipant?.status === 'invited');

            return (
              <div
                key={call.id}
                className={`bg-slate-800/50 backdrop-blur-xl rounded-xl p-4 sm:p-6 border transition-all group hover:shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isIncomingRinging
                    ? 'border-green-500/60 bg-green-950/20'
                    : 'border-slate-700 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center space-x-4 flex-1 min-w-0">
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0 ${
                      isGroup
                        ? 'bg-gradient-to-br from-purple-500 to-pink-500'
                        : 'bg-gradient-to-br from-blue-500 to-cyan-500'
                    }`}
                  >
                    {isGroup ? <FiUsers size={24} className="text-white" /> : <FiUser size={24} className="text-white" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h3 className="font-semibold text-white truncate group-hover:text-blue-300 transition-colors">
                        {peerName}
                      </h3>
                      {isGroup && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-500/20 border border-purple-500/40 text-purple-300">
                          GROUP ({call.participants?.length || 0})
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold border flex items-center space-x-1 flex-shrink-0 ${getStatusColor(
                          call.status
                        )}`}
                      >
                        {getStatusIcon(call.status)}
                        <span>{call.status.replace('_', ' ')}</span>
                      </span>
                      {isIncomingRinging && (
                        <>
                          <button
                            onClick={() => handleAcceptCall(call, 'video')}
                            className="inline-flex items-center space-x-1 px-3 py-1 bg-green-600 hover:bg-green-700 rounded-full text-white text-xs font-bold shadow transition-colors"
                          >
                            <FiVideo size={13} />
                            <span>Pick Up (Video)</span>
                          </button>
                          <button
                            onClick={() => handleAcceptCall(call, 'audio')}
                            className="inline-flex items-center space-x-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 rounded-full text-white text-xs font-bold shadow transition-colors"
                          >
                            <FiPhone size={13} />
                            <span>Pick Up (Audio)</span>
                          </button>
                          <button
                            onClick={() => handleRejectCall(call)}
                            className="inline-flex items-center space-x-1 px-3 py-1 bg-red-600 hover:bg-red-700 rounded-full text-white text-xs font-bold shadow transition-colors"
                          >
                            <FiPhoneOff size={13} />
                            <span>Decline</span>
                          </button>
                        </>
                      )}
                      {call.direction && (
                        <span className="text-xs text-gray-500 capitalize">({call.direction})</span>
                      )}
                    </div>
                    <p className="text-sm text-gray-400 flex items-center space-x-1">
                      <FiClock size={14} />
                      <span>
                        {Math.floor(dur / 60)}m {dur % 60}s
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 ml-4">
                  {isIncomingRinging ? (
                    <span className="text-xs text-green-400 font-semibold animate-pulse hidden sm:inline">
                      Incoming...
                    </span>
                  ) : ['ringing', 'active'].includes(call.status) ? (
                    <>
                      <Link
                        to={
                          isGroup
                            ? `/call/new?callId=${encodeURIComponent(call.callId || call.id)}&role=group&title=${encodeURIComponent(call.title || 'Group Call')}`
                            : `/call/new?recipientId=${encodeURIComponent(peerId || '')}`
                        }
                        className="inline-flex items-center space-x-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white text-sm font-semibold transition-colors"
                      >
                        <FiPhone size={15} />
                        <span>{isGroup ? 'Join' : 'Return'}</span>
                      </Link>
                      <button
                        onClick={() => handleEndOngoingCall(call)}
                        className="inline-flex items-center space-x-1.5 px-3 py-2 bg-red-600 hover:bg-red-700 rounded-lg text-white text-sm font-semibold transition-colors"
                      >
                        <FiPhoneOff size={15} />
                        <span>End</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="text-right hidden sm:block mr-2">
                        <p className="text-xs text-gray-500">
                          {new Date(call.createdAt).toLocaleDateString()}
                        </p>
                        <p className="text-xs text-gray-400">
                          {new Date(call.createdAt).toLocaleTimeString()}
                        </p>
                      </div>
                      {peerId && !busyPeerIds.has(peerId) && (
                        <Link
                          to={`/call/new?recipientId=${encodeURIComponent(peerId)}`}
                          className="p-2.5 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors text-white"
                          title="Call again"
                        >
                          <FiPhone size={18} />
                        </Link>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-12 bg-slate-800/30 rounded-2xl border border-slate-700">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-700/50 mb-4">
            <FiPhone size={32} className="text-gray-500" />
          </div>
          <p className="text-gray-400 text-lg mb-4">No calls found</p>
          <Link
            to="/call/new"
            className="inline-flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg transition-all"
          >
            <FiPlus size={18} />
            <span>Make a Call</span>
          </Link>
        </div>
      )}
    </div>
  );
}
