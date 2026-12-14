import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiVideo, FiRadio, FiCopy, FiSquare, FiCircle, FiEye, FiEdit3 } from 'react-icons/fi';
import streamService from '../services/streamService';
import socketService from '../services/socketService';
import WhiteboardCanvas from '../components/WhiteboardCanvas';
import toast from 'react-hot-toast';

export default function StreamStudioPage() {
  const navigate = useNavigate();
  const previewRef = useRef(null);
  const mediaStreamRef = useRef(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'gaming',
    resolution: '1080p',
    isPublic: true,
    allowChat: true,
    recordStream: true,
  });

  const [activeStream, setActiveStream] = useState(null);
  const [viewerCount, setViewerCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [boardSharedLive, setBoardSharedLive] = useState(false);
  const [streamBoardId, setStreamBoardId] = useState(null);

  useEffect(() => {
    const onViewers = ({ streamId, viewerCount: count }) => {
      if (activeStream && streamId === activeStream.streamId) {
        setViewerCount(count);
      }
    };
    socketService.on('stream:viewers', onViewers);
    return () => {
      socketService.off('stream:viewers', onViewers);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [activeStream]);

  const handleStartStream = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Please enter a stream title');
      return;
    }

    setLoading(true);
    try {
      const data = await streamService.startStream(form);
      setActiveStream(data);
      socketService.emit('stream:join', { streamId: data.streamId });

      try {
        const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        mediaStreamRef.current = media;
        if (previewRef.current) previewRef.current.srcObject = media;
      } catch {
        // Preview optional if no webcam available
      }

      toast.success('You are now LIVE!');
    } catch (error) {
      toast.error(error.message || 'Failed to start stream');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleShareBoard = (boardKey = streamBoardId) => {
    if (!activeStream) return;
    const nextShared = !boardSharedLive;
    const targetBoardId = boardKey || activeStream.streamId;
    setBoardSharedLive(nextShared);
    socketService.emit('stream:board:share', {
      streamId: activeStream.streamId,
      boardId: targetBoardId,
      active: nextShared,
    });
    toast.success(
      nextShared
        ? 'Teaching board is now LIVE for all stream viewers!'
        : 'Stopped sharing teaching board with viewers'
    );
  };

  const handleEndStream = async () => {
    if (!activeStream) return;
    setLoading(true);
    try {
      if (boardSharedLive) {
        socketService.emit('stream:board:share', {
          streamId: activeStream.streamId,
          active: false,
        });
      }
      await streamService.endStream(activeStream.streamId || activeStream.id);
      socketService.emit('stream:leave', { streamId: activeStream.streamId });
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      toast.success('Stream ended');
      navigate('/streams');
    } catch (error) {
      toast.error(error.message || 'Failed to end stream');
    } finally {
      setLoading(false);
    }
  };

  const copyText = (label, text) => {
    navigator.clipboard.writeText(text || '');
    toast.success(`${label} copied`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Creator Stream Studio</h1>
          <p className="text-gray-400 text-sm">Broadcast live and share an interactive teaching board</p>
        </div>
        {activeStream && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const next = !showBoard;
                setShowBoard(next);
                if (next && !boardSharedLive && streamBoardId) {
                  handleToggleShareBoard(streamBoardId);
                }
              }}
              className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all ${
                showBoard
                  ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white glass-droplet-btn'
                  : 'glass-pill text-slate-800 dark:text-white'
              }`}
            >
              <FiEdit3 size={15} />
              <span>{showBoard ? 'Hide Teaching Board' : 'Open Teaching Board'}</span>
            </button>
            <span className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center space-x-1.5">
              <FiCircle size={10} className="animate-pulse fill-current" />
              <span>LIVE</span>
            </span>
            <span className="text-gray-300 text-sm flex items-center space-x-1">
              <FiEye size={16} />
              <span>{viewerCount} viewers</span>
            </span>
          </div>
        )}
      </div>

      {!activeStream ? (
        <form
          onSubmit={handleStartStream}
          className="bg-slate-800/70 border border-slate-700 rounded-2xl p-6 space-y-5"
        >
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Stream Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Live Architecture Session on Desk"
              className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-purple-500"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Tell viewers what this stream is about..."
              className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-purple-500"
              >
                <option value="gaming">Gaming</option>
                <option value="creative">Creative</option>
                <option value="music">Music</option>
                <option value="sports">Sports</option>
                <option value="just-chatting">Just Chatting</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Quality</label>
              <select
                value={form.resolution}
                onChange={(e) => setForm({ ...form, resolution: e.target.value })}
                className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-purple-500"
              >
                <option value="480p">480p</option>
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center space-x-2 text-gray-300 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
              />
              <span>Public Stream</span>
            </label>
            <label className="flex items-center space-x-2 text-gray-300 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.allowChat}
                onChange={(e) => setForm({ ...form, allowChat: e.target.checked })}
              />
              <span>Enable Live Chat</span>
            </label>
            <label className="flex items-center space-x-2 text-gray-300 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.recordStream}
                onChange={(e) => setForm({ ...form, recordStream: e.target.checked })}
              />
              <span>Save VOD Recording</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center space-x-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl shadow-lg transition-all"
          >
            <FiRadio size={20} />
            <span>{loading ? 'Starting Broadcast...' : 'Go Live Now'}</span>
          </button>
        </form>
      ) : (
        <div className="space-y-6">
          <div className={`grid grid-cols-1 ${showBoard ? 'xl:grid-cols-3' : ''} gap-5`}>
            <div className={`${showBoard ? 'xl:col-span-1' : ''} video-surface bg-black rounded-3xl overflow-hidden aspect-video border border-slate-700 relative`}>
              <video ref={previewRef} autoPlay muted playsInline className="w-full h-full object-cover" />
              <div className="absolute top-4 left-4 bg-black/70 text-white text-xs px-3 py-1.5 rounded-full flex items-center space-x-2">
                <FiVideo size={14} className="text-purple-400" />
                <span>{activeStream.title}</span>
              </div>
            </div>

            {showBoard && (
              <div className="xl:col-span-2 animate-scaleIn">
                <WhiteboardCanvas
                  roomId={activeStream.streamId}
                  initialTitle={`${activeStream.title} — Teaching Board`}
                  compact
                  isSharedLive={boardSharedLive}
                  onBoardReady={(b) => {
                    setStreamBoardId(b.boardId);
                    if (!boardSharedLive) {
                      setBoardSharedLive(true);
                      socketService.emit('stream:board:share', {
                        streamId: activeStream.streamId,
                        boardId: b.boardId,
                        active: true,
                      });
                      toast.success('Teaching board shared live with all viewers!');
                    }
                  }}
                  onShareToggle={handleToggleShareBoard}
                />
              </div>
            )}
          </div>

          <div className="bg-slate-800/70 border border-slate-700 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">OBS / RTMP Broadcast Details</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="bg-slate-900 p-3 rounded-xl border border-slate-700 flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-gray-400">RTMP Server URL</p>
                  <p className="text-white font-mono truncate">{activeStream.rtmpUrl}</p>
                </div>
                <button
                  onClick={() => copyText('RTMP URL', activeStream.rtmpUrl)}
                  className="text-gray-400 hover:text-white p-2"
                >
                  <FiCopy size={16} />
                </button>
              </div>
              <div className="bg-slate-900 p-3 rounded-xl border border-slate-700 flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-gray-400">Stream Key (keep private)</p>
                  <p className="text-white font-mono truncate">{activeStream.streamKey}</p>
                </div>
                <button
                  onClick={() => copyText('Stream Key', activeStream.streamKey)}
                  className="text-gray-400 hover:text-white p-2"
                >
                  <FiCopy size={16} />
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={handleEndStream}
                disabled={loading}
                className="flex items-center space-x-2 bg-red-600 hover:bg-red-700 text-white font-semibold py-2.5 px-6 rounded-xl transition-colors"
              >
                <FiSquare size={16} />
                <span>End Stream</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
