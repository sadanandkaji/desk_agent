import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { FiPlus, FiTrash2, FiEdit3, FiFolder } from 'react-icons/fi';
import toast from 'react-hot-toast';
import WhiteboardCanvas from '../components/WhiteboardCanvas';
import whiteboardService from '../services/whiteboardService';

export default function WhiteboardPage() {
  const { boardId: routeBoardId } = useParams();
  const navigate = useNavigate();
  const currentUser = useSelector((state) => state.auth.user);

  const [boards, setBoards] = useState([]);
  const [selectedBoardId, setSelectedBoardId] = useState(routeBoardId || null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (routeBoardId) {
      setSelectedBoardId(routeBoardId);
    }
  }, [routeBoardId]);

  useEffect(() => {
    loadBoards();
  }, []);

  const loadBoards = async () => {
    try {
      setLoading(true);
      const list = await whiteboardService.listBoards(30);
      setBoards(list);

      if (!routeBoardId && list.length > 0 && !selectedBoardId) {
        setSelectedBoardId(list[0].boardId);
      } else if (!routeBoardId && list.length === 0) {
        const created = await whiteboardService.createBoard({
          title: 'My First Teaching Board',
          background: 'dots',
          isPublic: true,
          allowEditing: true,
        });
        setBoards([created]);
        setSelectedBoardId(created.boardId);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load teaching boards');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBoard = async () => {
    try {
      setCreating(true);
      const created = await whiteboardService.createBoard({
        title: `Lesson Board #${boards.length + 1}`,
        background: 'dots',
        isPublic: true,
        allowEditing: false,
      });
      setBoards((prev) => [created, ...prev]);
      setSelectedBoardId(created.boardId);
      navigate(`/board/${created.boardId}`);
      toast.success('New teaching board created!');
    } catch (err) {
      toast.error(err.message || 'Could not create board');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteBoard = async (bid, e) => {
    e.stopPropagation();
    try {
      await whiteboardService.deleteBoard(bid);
      const remaining = boards.filter((b) => b.boardId !== bid);
      setBoards(remaining);
      if (selectedBoardId === bid) {
        const nextId = remaining[0]?.boardId || null;
        setSelectedBoardId(nextId);
        navigate(nextId ? `/board/${nextId}` : '/board');
      }
      toast.success('Board deleted');
    } catch (err) {
      toast.error(err.message || 'Could not delete board');
    }
  };

  const selectedMeta = boards.find((b) => b.boardId === selectedBoardId);
  const isReadOnly =
    selectedMeta && currentUser?.id
      ? selectedMeta.ownerId !== currentUser.id && !selectedMeta.allowEditing
      : false;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="p-2 rounded-2xl bg-gradient-to-br from-sky-500 to-purple-600 text-white shadow-md">
              <FiEdit3 size={20} />
            </span>
            <span>Interactive Teaching Board</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Draw, write explanations, add shapes &amp; sticky notes, point with the laser, and share live
          </p>
        </div>

        <button
          type="button"
          onClick={handleCreateBoard}
          disabled={creating}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-sky-500 via-blue-600 to-purple-600 text-white font-bold text-sm glass-droplet-btn w-fit"
        >
          <FiPlus size={18} />
          <span>{creating ? 'Creating...' : 'New Board'}</span>
        </button>
      </div>

      {/* Saved Boards Strip */}
      {boards.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 flex-shrink-0 mr-1">
            <FiFolder size={14} /> Boards:
          </span>
          {boards.map((b) => {
            const active = selectedBoardId === b.boardId;
            const isOwner = b.ownerId === currentUser?.id;
            return (
              <div
                key={b.boardId}
                onClick={() => {
                  setSelectedBoardId(b.boardId);
                  navigate(`/board/${b.boardId}`);
                }}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                  active
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md'
                    : 'glass-pill text-slate-700 dark:text-slate-200 hover:scale-[1.02]'
                }`}
              >
                <span className="max-w-[160px] truncate">{b.title}</span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteBoard(b.boardId, e)}
                    className={`p-0.5 rounded-full hover:bg-black/20 ${
                      active ? 'text-white/80 hover:text-white' : 'text-slate-400 hover:text-red-500'
                    }`}
                    title="Delete board"
                  >
                    <FiTrash2 size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Active Interactive Canvas */}
      {loading && !selectedBoardId ? (
        <div className="glass-panel rounded-3xl p-12 text-center text-slate-500 dark:text-slate-400">
          Loading teaching board...
        </div>
      ) : selectedBoardId ? (
        <WhiteboardCanvas key={selectedBoardId} boardId={selectedBoardId} readOnly={isReadOnly} />
      ) : (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
          <p className="text-slate-600 dark:text-slate-300">No board selected yet.</p>
          <button
            type="button"
            onClick={handleCreateBoard}
            className="px-5 py-2.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm glass-droplet-btn"
          >
            Create Your First Teaching Board
          </button>
        </div>
      )}
    </div>
  );
}
