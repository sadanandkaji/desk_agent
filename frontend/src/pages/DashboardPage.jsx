import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import {
  FiPhone,
  FiVideo,
  FiMessageSquare,
  FiUsers,
  FiClock,
  FiPlay,
  FiArrowRight,
} from 'react-icons/fi';
import userService from '../services/userService';
import streamService from '../services/streamService';
import callService from '../services/callService';

export default function DashboardPage() {
  const user = useSelector((state) => state.auth.user);
  const [stats, setStats] = useState(null);
  const [recentStreams, setRecentStreams] = useState([]);
  const [recentCalls, setRecentCalls] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        const [statsData, streamsData, callsData] = await Promise.all([
          userService.getUserStats(user.id).catch(() => null),
          streamService.getUserStreams(user.id, 6).catch(() => []),
          callService.getCallHistory({ limit: 5 }).catch(() => []),
        ]);

        if (!active) return;
        setStats(statsData);
        setRecentStreams(Array.isArray(streamsData) ? streamsData.slice(0, 6) : []);
        setRecentCalls(Array.isArray(callsData) ? callsData.slice(0, 5) : []);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchDashboardData();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const StatCard = ({ icon: Icon, label, value, color }) => (
    <div className="glass-card rounded-3xl p-5 sm:p-6 transition-all group hover:-translate-y-1">
      <div className="flex items-center justify-between mb-4">
        <div className={`p-3.5 rounded-2xl ${color} group-hover:scale-110 transition-transform shadow-md`}>
          <Icon size={24} className="text-white" />
        </div>
      </div>
      <p className="text-gray-400 text-xs sm:text-sm font-medium mb-1">{label}</p>
      <p className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">{value ?? 0}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 space-y-6 sm:space-y-8 rounded-2xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white mb-1 sm:mb-2">
            Welcome back, {user?.displayName || user?.username || 'Creator'}!
          </h1>
          <p className="text-sm sm:text-base text-gray-400">
            Here is what is happening with your streams and calls
          </p>
        </div>
        <div className="flex flex-wrap gap-3 w-full sm:w-auto">
          <Link
            to="/call/new"
            className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-xl transition-all shadow-lg"
          >
            <FiPhone size={20} />
            <span>Start Call</span>
          </Link>
          <Link
            to="/streams/new"
            className="flex items-center space-x-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-semibold py-3 px-6 rounded-xl transition-all shadow-lg"
          >
            <FiVideo size={20} />
            <span>Go Live</span>
          </Link>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          icon={FiPhone}
          label="Total Calls"
          value={stats?.totalCalls ?? user?.statistics?.totalCalls ?? 0}
          color="bg-blue-500/20 border border-blue-500/30"
        />
        <StatCard
          icon={FiVideo}
          label="Total Streams"
          value={stats?.totalStreams ?? user?.statistics?.totalStreams ?? 0}
          color="bg-purple-500/20 border border-purple-500/30"
        />
        <StatCard
          icon={FiUsers}
          label="Followers"
          value={stats?.totalFollowers ?? user?.statistics?.totalFollowers ?? 0}
          color="bg-green-500/20 border border-green-500/30"
        />
        <StatCard
          icon={FiClock}
          label="Hours Streamed"
          value={Math.floor(stats?.totalHoursStreamed ?? user?.statistics?.totalHoursStreamed ?? 0)}
          color="bg-orange-500/20 border border-orange-500/30"
        />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Link
          to="/call/new"
          className="bg-gradient-to-br from-sky-500/90 via-blue-600/90 to-indigo-600/90 backdrop-blur-xl rounded-3xl p-6 border border-white/30 transition-all group glass-droplet-btn"
        >
          <div className="flex items-start justify-between mb-4">
            <div className="p-3 bg-white/20 rounded-2xl group-hover:scale-110 transition-transform backdrop-blur-md">
              <FiPhone size={26} className="text-white" />
            </div>
            <FiArrowRight className="text-white/80 group-hover:translate-x-2 transition-transform" size={22} />
          </div>
          <h3 className="font-bold text-white text-lg mb-1">Make a Call</h3>
          <p className="text-blue-100 text-sm">1-to-1 &amp; group WebRTC calls with screen share</p>
        </Link>

        <Link
          to="/streams/new"
          className="bg-gradient-to-br from-purple-500/90 via-fuchsia-600/90 to-pink-600/90 backdrop-blur-xl rounded-3xl p-6 border border-white/30 transition-all group glass-droplet-btn"
        >
          <div className="flex items-start justify-between mb-4">
            <div className="p-3 bg-white/20 rounded-2xl group-hover:scale-110 transition-transform backdrop-blur-md">
              <FiVideo size={26} className="text-white" />
            </div>
            <FiArrowRight className="text-white/80 group-hover:translate-x-2 transition-transform" size={22} />
          </div>
          <h3 className="font-bold text-white text-lg mb-1">Go Live</h3>
          <p className="text-purple-100 text-sm">Broadcast live to your followers</p>
        </Link>

        <Link
          to="/messages"
          className="bg-gradient-to-br from-pink-500/90 via-rose-500/90 to-orange-500/90 backdrop-blur-xl rounded-3xl p-6 border border-white/30 transition-all group glass-droplet-btn"
        >
          <div className="flex items-start justify-between mb-4">
            <div className="p-3 bg-white/20 rounded-2xl group-hover:scale-110 transition-transform backdrop-blur-md">
              <FiMessageSquare size={26} className="text-white" />
            </div>
            <FiArrowRight className="text-white/80 group-hover:translate-x-2 transition-transform" size={22} />
          </div>
          <h3 className="font-bold text-white text-lg mb-1">Messages</h3>
          <p className="text-pink-100 text-sm">Real-time chat with your audience</p>
        </Link>
      </div>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Streams */}
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white flex items-center space-x-2">
              <div className="p-2 bg-purple-600/20 rounded-lg">
                <FiVideo size={24} className="text-purple-400" />
              </div>
              <span>Your Streams</span>
            </h2>
            <Link to="/streams" className="text-purple-400 hover:text-purple-300 font-medium text-sm">
              View all &rarr;
            </Link>
          </div>

          {loading ? (
            <p className="text-gray-400 py-8 text-center">Loading streams...</p>
          ) : recentStreams.length > 0 ? (
            <div className="space-y-3">
              {recentStreams.map((stream) => (
                <Link
                  key={stream.id}
                  to={`/streams/${stream.streamId || stream.id}`}
                  className="flex items-center justify-between p-4 bg-slate-700/50 hover:bg-slate-700 rounded-xl border border-slate-600 transition-all group"
                >
                  <div className="flex items-center space-x-4 flex-1 min-w-0">
                    <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center flex-shrink-0">
                      <FiPlay size={20} className="text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white truncate group-hover:text-purple-300 transition-colors">
                        {stream.title}
                      </p>
                      <p className="text-xs text-gray-400">{stream.concurrentViewers || 0} viewers</p>
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold flex-shrink-0 ${
                      stream.status === 'active'
                        ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                        : 'bg-gray-500/20 text-gray-300 border border-gray-500/30'
                    }`}
                  >
                    {stream.status === 'active' ? 'LIVE' : 'Ended'}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <FiVideo size={48} className="text-gray-600 mx-auto mb-3" />
              <p className="text-gray-400">No streams yet</p>
              <Link to="/streams/new" className="text-purple-400 hover:text-purple-300 text-sm mt-2 inline-block">
                Start streaming &rarr;
              </Link>
            </div>
          )}
        </div>

        {/* Recent Calls */}
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white flex items-center space-x-2">
              <div className="p-2 bg-blue-600/20 rounded-lg">
                <FiPhone size={24} className="text-blue-400" />
              </div>
              <span>Recent Calls</span>
            </h2>
            <Link to="/calls" className="text-blue-400 hover:text-blue-300 font-medium text-sm">
              View all &rarr;
            </Link>
          </div>

          {loading ? (
            <p className="text-gray-400 py-8 text-center">Loading calls...</p>
          ) : recentCalls.length > 0 ? (
            <div className="space-y-3">
              {recentCalls.map((call) => {
                const dur = call.durationSeconds || 0;
                const peerName =
                  call.participant?.displayName ||
                  call.recipientName ||
                  call.initiatorName ||
                  'Unknown';
                return (
                  <div
                    key={call.id}
                    className="flex items-center justify-between p-4 bg-slate-700/50 hover:bg-slate-700 rounded-xl border border-slate-600 transition-all"
                  >
                    <div className="flex items-center space-x-4 flex-1 min-w-0">
                      <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center flex-shrink-0">
                        <FiPhone size={20} className="text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-white truncate">{peerName}</p>
                        <p className="text-xs text-gray-400 flex items-center space-x-1">
                          <FiClock size={12} />
                          <span>
                            {Math.floor(dur / 60)}m {dur % 60}s
                          </span>
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        call.status === 'ended'
                          ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                          : 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30'
                      }`}
                    >
                      {call.status}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8">
              <FiPhone size={48} className="text-gray-600 mx-auto mb-3" />
              <p className="text-gray-400">No recent calls</p>
              <Link to="/call/new" className="text-blue-400 hover:text-blue-300 text-sm mt-2 inline-block">
                Start a call &rarr;
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
