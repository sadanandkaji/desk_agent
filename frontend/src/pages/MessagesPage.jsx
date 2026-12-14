import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { FiSend, FiPaperclip, FiPlus, FiSearch, FiX, FiTrash2, FiArrowLeft } from 'react-icons/fi';
import messageService from '../services/messageService';
import userService from '../services/userService';
import socketService from '../services/socketService';
import toast from 'react-hot-toast';

export default function MessagesPage() {
  const currentUser = useSelector((state) => state.auth.user);
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [typingUser, setTypingUser] = useState(null);

  // New conversation modal state
  const [showNewChat, setShowNewChat] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [foundUsers, setFoundUsers] = useState([]);

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    fetchConversations();
  }, []);

  useEffect(() => {
    if (!selectedConversation) return undefined;

    const convId = selectedConversation.id;
    socketService.emit('conversation:join', { conversationId: convId });

    const handleNewMessage = (msg) => {
      if (msg.conversationId === convId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, { ...msg, isOwn: msg.senderId === currentUser?.id }];
        });
      }
      fetchConversations(false);
    };

    const handleTyping = ({ conversationId, userId, username, isTyping }) => {
      if (conversationId === convId && userId !== currentUser?.id) {
        setTypingUser(isTyping ? username : null);
      }
    };

    socketService.on('message:new', handleNewMessage);
    socketService.on('message:typing', handleTyping);

    return () => {
      socketService.emit('conversation:leave', { conversationId: convId });
      socketService.off('message:new', handleNewMessage);
      socketService.off('message:typing', handleTyping);
      setTypingUser(null);
    };
  }, [selectedConversation?.id, currentUser?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!showNewChat) return;
    const loadUsers = async () => {
      try {
        const list = await userService.searchUsers(userSearch, 15);
        setFoundUsers(list.filter((u) => u.id !== currentUser?.id));
      } catch {
        setFoundUsers([]);
      }
    };
    loadUsers();
  }, [showNewChat, userSearch, currentUser?.id]);

  const fetchConversations = async (selectFirst = true) => {
    try {
      if (selectFirst) setLoading(true);
      const data = await messageService.getConversations(30);
      const list = Array.isArray(data) ? data : [];
      setConversations(list);
      if (selectFirst && list.length > 0 && !selectedConversation) {
        handleSelectConversation(list[0]);
      }
    } catch (error) {
      if (selectFirst) toast.error(error.message || 'Failed to load conversations');
    } finally {
      if (selectFirst) setLoading(false);
    }
  };

  const handleSelectConversation = async (conv) => {
    setSelectedConversation(conv);
    try {
      const data = await messageService.getMessages(conv.id, 50);
      setMessages(Array.isArray(data) ? data : []);
      if (conv.unreadCount > 0) {
        await messageService.markConversationAsRead(conv.id).catch(() => {});
        setConversations((prev) =>
          prev.map((c) => (c.id === conv.id ? { ...c, unreadCount: 0 } : c))
        );
      }
    } catch (error) {
      toast.error(error.message || 'Failed to load messages');
    }
  };

  const handleStartDirectChat = async (targetUser) => {
    try {
      const conv = await messageService.startConversation(targetUser.id);
      setShowNewChat(false);
      await fetchConversations(false);
      handleSelectConversation(conv);
    } catch (error) {
      toast.error(error.message || 'Could not start conversation');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageText.trim() || !selectedConversation) return;

    const text = messageText.trim();
    setMessageText('');
    try {
      const sent = await messageService.sendMessage(selectedConversation.id, { content: text });
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      fetchConversations(false);
    } catch (error) {
      toast.error(error.message || 'Failed to send message');
      setMessageText(text);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedConversation) return;
    try {
      const sent = await messageService.sendFile(selectedConversation.id, file);
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      toast.success('File uploaded');
    } catch (error) {
      toast.error(error.message || 'File upload failed');
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteMessage = async (msgId) => {
    try {
      await messageService.deleteMessage(msgId);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, content: '[Message deleted]', isDeleted: true } : m))
      );
    } catch (error) {
      toast.error(error.message || 'Failed to delete message');
    }
  };

  return (
    <div className="flex flex-col md:flex-row gap-4 md:gap-6 h-[calc(100dvh-160px)] md:h-[calc(100dvh-135px)]">
      {/* Conversations List (hidden on mobile when a chat is open) */}
      <div
        className={`${
          selectedConversation ? 'hidden md:flex' : 'flex'
        } w-full md:w-72 lg:w-80 bg-gray-800 rounded-xl border border-gray-700 overflow-hidden flex-col flex-shrink-0`}
      >
        <div className="p-4 border-b border-gray-700 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Messages</h2>
          <button
            onClick={() => setShowNewChat(true)}
            className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
            title="New conversation"
          >
            <FiPlus size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-gray-700">
          {loading ? (
            <p className="p-4 text-sm text-gray-400">Loading conversations...</p>
          ) : conversations.length > 0 ? (
            conversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => handleSelectConversation(conv)}
                className={`w-full text-left p-4 hover:bg-gray-700 transition-colors flex items-center justify-between gap-2 ${
                  selectedConversation?.id === conv.id
                    ? 'bg-blue-600/20 border-l-4 border-blue-500'
                    : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-white truncate">{conv.name || 'Direct Message'}</p>
                  <p className="text-sm text-gray-400 truncate">
                    {conv.lastMessageText || 'No messages yet'}
                  </p>
                </div>
                {conv.unreadCount > 0 && (
                  <span className="px-2 py-0.5 text-xs font-bold bg-blue-600 text-white rounded-full">
                    {conv.unreadCount}
                  </span>
                )}
              </button>
            ))
          ) : (
            <div className="p-6 text-center text-gray-400 text-sm">
              <p className="mb-3">No conversations yet</p>
              <button
                onClick={() => setShowNewChat(true)}
                className="text-blue-400 hover:text-blue-300 font-medium"
              >
                Start a conversation
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Chat Area (hidden on mobile when no chat is selected) */}
      <div
        className={`${
          selectedConversation ? 'flex' : 'hidden md:flex'
        } flex-1 bg-gray-800 rounded-xl border border-gray-700 flex-col min-w-0 overflow-hidden`}
      >
        {selectedConversation ? (
          <>
            <div className="p-3.5 sm:p-4 border-b border-gray-700 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedConversation(null)}
                  className="md:hidden p-1.5 rounded-lg text-gray-400 hover:bg-gray-700 hover:text-white"
                  aria-label="Back to conversations"
                >
                  <FiArrowLeft size={20} />
                </button>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-white truncate">
                    {selectedConversation.name}
                  </h2>
                  {typingUser && <p className="text-xs text-blue-400">{typingUser} is typing...</p>}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((msg) => {
                const isOwn = msg.isOwn ?? msg.senderId === currentUser?.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isOwn ? 'justify-end' : 'justify-start'} group`}
                  >
                    <div
                      className={`max-w-md px-4 py-2.5 rounded-2xl relative ${
                        isOwn ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-100'
                      }`}
                    >
                      {!isOwn && msg.sender && (
                        <p className="text-xs text-blue-300 font-semibold mb-0.5">
                          {msg.sender.displayName}
                        </p>
                      )}
                      <p className={msg.isDeleted ? 'italic opacity-60' : ''}>{msg.content}</p>
                      {Array.isArray(msg.attachments) &&
                        msg.attachments.map((att, idx) => (
                          <a
                            key={idx}
                            href={att.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block mt-2 text-xs underline text-blue-200"
                          >
                            Download {att.fileName}
                          </a>
                        ))}
                      <div className="flex items-center justify-between gap-3 mt-1">
                        <p className={`text-[11px] ${isOwn ? 'text-blue-100' : 'text-gray-400'}`}>
                          {new Date(msg.createdAt).toLocaleTimeString()}
                        </p>
                        {isOwn && !msg.isDeleted && (
                          <button
                            onClick={() => handleDeleteMessage(msg.id)}
                            className="opacity-0 group-hover:opacity-100 text-blue-200 hover:text-white transition-opacity"
                            title="Delete message"
                          >
                            <FiTrash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="p-4 border-t border-gray-700">
              <div className="flex items-center space-x-2 bg-gray-700 rounded-xl p-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-gray-400 hover:text-white p-2"
                  title="Attach file"
                >
                  <FiPaperclip size={18} />
                </button>
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => {
                    setMessageText(e.target.value);
                    socketService.emit('message:typing', {
                      conversationId: selectedConversation.id,
                      isTyping: e.target.value.length > 0,
                    });
                  }}
                  placeholder="Type a message..."
                  className="flex-1 bg-transparent text-white placeholder-gray-400 focus:outline-none px-2"
                />
                <button
                  type="submit"
                  className="bg-blue-600 hover:bg-blue-700 text-white p-2.5 rounded-lg transition-colors"
                >
                  <FiSend size={18} />
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400">
            <p>Select or start a conversation to begin messaging</p>
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      {showNewChat && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Start New Conversation</h3>
              <button onClick={() => setShowNewChat(false)} className="text-gray-400 hover:text-white">
                <FiX size={20} />
              </button>
            </div>
            <div className="relative">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users..."
                className="w-full pl-9 pr-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-700">
              {foundUsers.map((u) => (
                <button
                  key={u.id}
                  onClick={() => handleStartDirectChat(u)}
                  className="w-full text-left py-3 px-2 hover:bg-slate-700 rounded flex items-center justify-between"
                >
                  <div>
                    <p className="text-white font-medium text-sm">{u.displayName}</p>
                    <p className="text-xs text-gray-400">@{u.username}</p>
                  </div>
                  <span className="text-xs text-blue-400">Message</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
