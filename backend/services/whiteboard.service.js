const { prisma } = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler.middleware');
const { generateBoardId } = require('../utils/ids');
const { sanitizeString } = require('../utils/validators');

const serializeBoard = (board) => {
  if (!board) return null;
  return {
    id: board.id,
    boardId: board.boardId,
    title: board.title,
    roomId: board.roomId || null,
    ownerId: board.ownerId,
    owner: board.owner
      ? {
          id: board.owner.id,
          userId: board.owner.id,
          username: board.owner.username,
          displayName: board.owner.displayName,
          avatarUrl: board.owner.avatarUrl || null,
        }
      : null,
    elements: Array.isArray(board.elements) ? board.elements : [],
    background: board.background || 'dots',
    isPublic: Boolean(board.isPublic),
    allowEditing: Boolean(board.allowEditing),
    createdAt: board.createdAt,
    updatedAt: board.updatedAt,
  };
};

const createBoard = async (ownerId, { title, roomId = null, background = 'dots', isPublic = true, allowEditing = false, elements = [] } = {}) => {
  const cleanTitle = sanitizeString(title || 'Untitled Teaching Board', 200) || 'Untitled Teaching Board';
  const validBg = ['dots', 'grid', 'blank', 'dark'].includes(background) ? background : 'dots';

  if (roomId) {
    const existing = await prisma.whiteboard.findUnique({
      where: { roomId: String(roomId) },
      include: { owner: true },
    });
    if (existing) {
      return serializeBoard(existing);
    }
  }

  const board = await prisma.whiteboard.create({
    data: {
      boardId: generateBoardId(),
      title: cleanTitle,
      roomId: roomId ? String(roomId).slice(0, 80) : null,
      ownerId,
      background: validBg,
      isPublic: Boolean(isPublic),
      allowEditing: Boolean(allowEditing),
      elements: Array.isArray(elements) ? elements : [],
    },
    include: { owner: true },
  });

  return serializeBoard(board);
};

const listBoards = async (userId, { limit = 30 } = {}) => {
  const take = Math.min(100, Math.max(1, Number(limit) || 30));
  const boards = await prisma.whiteboard.findMany({
    where: {
      OR: [{ ownerId: userId }, { isPublic: true }],
    },
    include: { owner: true },
    orderBy: { updatedAt: 'desc' },
    take,
  });

  return boards.map(serializeBoard);
};

const getBoardById = async (boardIdOrKey) => {
  const board = await prisma.whiteboard.findFirst({
    where: {
      OR: [{ id: boardIdOrKey }, { boardId: boardIdOrKey }, { roomId: boardIdOrKey }],
    },
    include: { owner: true },
  });

  if (!board) {
    throw new ApiError('Whiteboard not found', 404, 'NOT_FOUND');
  }
  return serializeBoard(board);
};

const getOrCreateRoomBoard = async (roomId, userId, { title = null, allowEditing = false } = {}) => {
  const cleanRoomId = String(roomId || '').trim().slice(0, 80);
  if (!cleanRoomId) {
    throw new ApiError('Room ID is required', 400, 'VALIDATION_001');
  }

  const existing = await prisma.whiteboard.findUnique({
    where: { roomId: cleanRoomId },
    include: { owner: true },
  });
  if (existing) {
    return serializeBoard(existing);
  }

  return createBoard(userId, {
    title: title || `Live Teaching Board (${cleanRoomId})`,
    roomId: cleanRoomId,
    isPublic: true,
    allowEditing,
  });
};

const updateBoard = async (boardIdOrKey, user, body = {}) => {
  const existing = await prisma.whiteboard.findFirst({
    where: {
      OR: [{ id: boardIdOrKey }, { boardId: boardIdOrKey }, { roomId: boardIdOrKey }],
    },
  });

  if (!existing) {
    throw new ApiError('Whiteboard not found', 404, 'NOT_FOUND');
  }

  const isOwner = existing.ownerId === user.id || user.role === 'admin';
  if (!isOwner && !existing.allowEditing) {
    throw new ApiError('Only the presenter can edit this board right now', 403, 'AUTH_009');
  }

  const data = {};
  if (Array.isArray(body.elements)) {
    data.elements = body.elements;
  }
  if (isOwner) {
    if (body.title !== undefined) {
      data.title = sanitizeString(body.title, 200) || existing.title;
    }
    if (body.background && ['dots', 'grid', 'blank', 'dark'].includes(body.background)) {
      data.background = body.background;
    }
    if (typeof body.isPublic === 'boolean') data.isPublic = body.isPublic;
    if (typeof body.allowEditing === 'boolean') data.allowEditing = body.allowEditing;
  }

  const updated = await prisma.whiteboard.update({
    where: { id: existing.id },
    data,
    include: { owner: true },
  });

  return serializeBoard(updated);
};

const deleteBoard = async (boardIdOrKey, user) => {
  const existing = await prisma.whiteboard.findFirst({
    where: {
      OR: [{ id: boardIdOrKey }, { boardId: boardIdOrKey }],
    },
  });

  if (!existing) {
    throw new ApiError('Whiteboard not found', 404, 'NOT_FOUND');
  }
  if (existing.ownerId !== user.id && user.role !== 'admin') {
    throw new ApiError('Only the board owner can delete this board', 403, 'AUTH_009');
  }

  await prisma.whiteboard.delete({ where: { id: existing.id } });
  return { boardId: existing.boardId, deleted: true };
};

module.exports = {
  createBoard,
  listBoards,
  getBoardById,
  getOrCreateRoomBoard,
  updateBoard,
  deleteBoard,
};
