import React, { useEffect, useState } from 'react';
import {
  FiPhone,
  FiClock,
  FiUser,
  FiSearch,
  FiPlus,
  FiCheckCircle,
  FiXCircle,
} from 'react-icons/fi';
import { Link } from 'react-router-dom';
import callService from '../services/callService';
import toast from 'react-hot-toast';

export default function CallsPage() {
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  useEffect(() => {
    fetchCalls();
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
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 rounded-2xl">
      <div className="mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-4xl font-bold text-white mb-2">Your Calls</h1>
            <p className="text-gray-400">Manage and start WebRTC video calls</p>
          </div>
          <Link
            to="/call/new"
            className="inline-flex items-center space-x-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg w-fit"
          >
            <FiPlus size={20} />
            <span>New Call</span>
          </Link>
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
            <option value="ended">Completed</option>
            <option value="missed">Missed</option>
            <option value="rejected">Rejected</option>
            <option value="active">Active</option>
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
            const peerName = peer?.displayName || call.recipientName || call.initiatorName || 'Unknown';
            const peerId = peer?.id || call.recipientId;

            return (
              <div
                key={call.id}
                className="bg-slate-800/50 backdrop-blur-xl rounded-xl p-6 border border-slate-700 hover:border-slate-600 transition-all group hover:shadow-lg flex items-center justify-between"
              >
                <div className="flex items-center space-x-4 flex-1 min-w-0">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center flex-shrink-0">
                    <FiUser size={24} className="text-white" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 mb-1">
                      <h3 className="font-semibold text-white truncate group-hover:text-blue-300 transition-colors">
                        {peerName}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold border flex items-center space-x-1 flex-shrink-0 ${getStatusColor(
                          call.status
                        )}`}
                      >
                        {getStatusIcon(call.status)}
                        <span>{call.status.replace('_', ' ')}</span>
                      </span>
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

                <div className="flex items-center space-x-3 ml-4">
                  <div className="text-right hidden sm:block">
                    <p className="text-xs text-gray-500">
                      {new Date(call.createdAt).toLocaleDateString()}
                    </p>
                    <p className="text-xs text-gray-400">
                      {new Date(call.createdAt).toLocaleTimeString()}
                    </p>
                  </div>
                  {peerId && (
                    <Link
                      to={`/call/new?recipientId=${encodeURIComponent(peerId)}`}
                      className="p-2.5 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors text-white"
                      title="Call again"
                    >
                      <FiPhone size={18} />
                    </Link>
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
