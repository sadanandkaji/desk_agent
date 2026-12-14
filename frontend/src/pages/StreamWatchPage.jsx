import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { FiEye, FiHeart, FiSend, FiArrowLeft, FiPlay, FiEdit3 } from 'react-icons/fi';
import streamService from '../services/streamService';
import socketService from '../services/socketService';
import WhiteboardCanvas from '../components/WhiteboardCanvas';
import toast from 'react-hot-toast';

export default function StreamWatchPage() {
  const { streamId } = useParams();
  const [stream, setStream] = useState(null);
  const [viewerCount, setViewerCount] = useState(0);
  const [reactions, setReactions] = useState(0);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sharedBoardId, setSharedBoardId] = useState(null);
  const [viewMode, setViewMode] = useState('split'); // 'split' | 'board' | 'video'

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        setLoading(true);
        const data = await streamService.getStreamDetails(streamId);
        if (!active) return;
        setStream(data);
        setViewerCount(data.concurrentViewers || 0);
        setReactions(data.reactions || 0);
        socketService.emit('stream:join', { streamId: data.streamId });
      } catch (err) {
        toast.error(err.message || 'Stream not found');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();

    const onViewers = ({ streamId: sid, viewerCount: count }) => {
      if (sid === streamId || sid === stream?.streamId) setViewerCount(count);
    };
    const onChat = (msg) => {
      setChatMessages((prev) => [...prev, msg]);
    };
    const onReaction = ({ reactions: count }) => {
      if (typeof count === 'number') setReactions(count);
    };
    const onBoardShare = ({ boardId, active: isActive, sharedBy }) => {
      if (isActive && boardId) {
        setSharedBoardId(boardId);
        toast.success(`${sharedBy || 'Presenter'} shared a live teaching board!`);
      } else {
        setSharedBoardId(null);
        toast('Presenter closed the teaching board');
      }
    };

    socketService.on('stream:viewers', onViewers);
    socketService.on('chat:message', onChat);
    socketService.on('stream:reaction', onReaction);
    socketService.on('stream:board:share', onBoardShare);

    return () => {
      active = false;
      socketService.emit('stream:leave', { streamId });
      socketService.off('stream:viewers', onViewers);
      socketService.off('chat:message', onChat);
      socketService.off('stream:reaction', onReaction);
      socketService.off('stream:board:share', onBoardShare);
    };
  }, [streamId]);

  const handleLike = async () => {
    try {
      const res = await streamService.likeStream(stream.streamId || stream.id);
      setReactions(res.reactions);
    } catch (err) {
      toast.error(err.message || 'Failed to like stream');
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !stream) return;
    try {
      await streamService.addStreamComment(stream.streamId || stream.id, chatInput.trim());
      setChatInput('');
    } catch (err) {
      toast.error(err.message || 'Failed to send message');
    }
  };

  if (loading) {
    return <p className="text-gray-400 text-center py-12">Loading stream...</p>;
  }

  if (!stream) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-400 mb-4">Stream not found.</p>
        <Link to="/streams" className="text-purple-400 hover:underline">
          Back to Streams
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link to="/streams" className="inline-flex items-center space-x-2 text-sm text-gray-400 hover:text-white">
        <FiArrowLeft size={16} />
        <span>Back to Live Streams</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Player, Live Shared Teaching Board & Info */}
        <div className="lg:col-span-2 space-y-4">
          {sharedBoardId && (
            <div className="glass-pill rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-sky-500">
                <FiEdit3 size={16} />
                <span>Live Teaching Board is Active</span>
              </div>
              <div className="flex items-center gap-1">
                {['split', 'board', 'video'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize transition-all ${
                      viewMode === mode
                        ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/40 dark:hover:bg-white/10'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(!sharedBoardId || viewMode !== 'board') && (
            <div className="video-surface bg-black rounded-3xl overflow-hidden aspect-video border border-slate-700 flex flex-col items-center justify-center relative">
              <FiPlay size={56} className="text-purple-400 mb-3" />
              <p className="text-white font-semibold px-4 text-center">{stream.title}</p>
              <p className="text-xs text-gray-400 mt-1 px-4 text-center break-all">
                HLS Playback: {stream.hlsPlaybackUrl}
              </p>
              {stream.status === 'active' && (
                <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold">
                  LIVE
                </span>
              )}
            </div>
          )}

          {sharedBoardId && viewMode !== 'video' && (
            <div className="animate-scaleIn">
              <WhiteboardCanvas boardId={sharedBoardId} readOnly compact />
            </div>
          )}

          <div className="bg-slate-800/70 border border-slate-700 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">{stream.title}</h1>
              <p className="text-sm text-gray-400 mt-1">
                {stream.streamer?.displayName} (@{stream.streamer?.username}) &bull;{' '}
                <span className="capitalize">{stream.category}</span>
              </p>
              {stream.description && <p className="text-gray-300 text-sm mt-3">{stream.description}</p>}
            </div>
            <div className="flex items-center space-x-3 flex-shrink-0">
              <div className="px-3 py-2 rounded-xl bg-slate-700 text-gray-200 text-sm flex items-center space-x-1.5">
                <FiEye size={16} />
                <span>{viewerCount}</span>
              </div>
              <button
                onClick={handleLike}
                className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold flex items-center space-x-1.5 transition-colors"
              >
                <FiHeart size={16} />
                <span>{reactions}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Chat */}
        <div className="bg-slate-800/70 border border-slate-700 rounded-2xl flex flex-col h-[520px]">
          <div className="p-4 border-b border-slate-700">
            <h2 className="font-bold text-white">Live Chat</h2>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {chatMessages.length > 0 ? (
              chatMessages.map((m, idx) => (
                <div key={m.id || idx} className="text-sm">
                  <span className="font-semibold text-purple-400 mr-2">
                    {m.displayName || m.username}:
                  </span>
                  <span className="text-gray-200">{m.message || m.text}</span>
                </div>
              ))
            ) : (
              <p className="text-gray-500 text-sm text-center mt-8">No chat messages yet. Say hi!</p>
            )}
          </div>

          {stream.allowChat && (
            <form onSubmit={handleSendChat} className="p-3 border-t border-slate-700 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Send a chat message..."
                className="flex-1 px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-purple-500"
              />
              <button
                type="submit"
                className="p-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg"
              >
                <FiSend size={16} />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
