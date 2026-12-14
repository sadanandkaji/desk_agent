import React, { useEffect, useState } from 'react';
import { FiVideo, FiPlay, FiSearch, FiPlus, FiEye, FiHeart } from 'react-icons/fi';
import { Link, useSearchParams } from 'react-router-dom';
import streamService from '../services/streamService';
import toast from 'react-hot-toast';

export default function StreamsPage() {
  const [searchParams] = useSearchParams();
  const [streams, setStreams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState('all');
  const [sortBy, setSortBy] = useState('trending');

  const categories = ['all', 'gaming', 'creative', 'music', 'sports', 'just-chatting'];

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchStreams();
    }, 200);
    return () => clearTimeout(timer);
  }, [category, sortBy, searchQuery]);

  const fetchStreams = async () => {
    try {
      setLoading(true);
      const data = await streamService.getLiveStreams({
        category,
        sort: sortBy,
        search: searchQuery.trim() || null,
        limit: 30,
      });
      setStreams(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(error.message || 'Failed to load live streams');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 rounded-2xl">
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white mb-1 sm:mb-2">Live Streams</h1>
            <p className="text-gray-400">Watch live broadcasts from creators worldwide</p>
          </div>
          <Link
            to="/streams/new"
            className="inline-flex items-center space-x-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg w-fit"
          >
            <FiPlus size={20} />
            <span>Go Live</span>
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
              placeholder="Search streams or creators..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-purple-500"
          >
            <option value="trending">Trending</option>
            <option value="-viewers">Most Viewers</option>
            <option value="new">Newest</option>
          </select>
        </div>
      </div>

      {/* Category Filter */}
      <div className="mb-8 flex gap-2 overflow-x-auto pb-2">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-4 py-2 rounded-full font-medium whitespace-nowrap transition-all ${
              category === cat
                ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg'
                : 'bg-slate-800 text-gray-400 hover:text-white border border-slate-700'
            }`}
          >
            {cat.charAt(0).toUpperCase() + cat.slice(1).replace('-', ' ')}
          </button>
        ))}
      </div>

      {/* Streams Grid */}
      {loading ? (
        <div className="text-center py-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-purple-600/20 animate-pulse mb-4">
            <FiVideo size={32} className="text-purple-400" />
          </div>
          <p className="text-gray-400 text-lg">Loading live streams...</p>
        </div>
      ) : streams.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {streams.map((stream) => (
            <Link
              key={stream.id}
              to={`/streams/${stream.streamId || stream.id}`}
              className="bg-slate-800/60 border border-slate-700 hover:border-purple-500/60 rounded-2xl overflow-hidden transition-all group hover:shadow-xl flex flex-col"
            >
              <div className="relative h-44 bg-gradient-to-br from-purple-900 via-indigo-900 to-slate-900 flex items-center justify-center">
                {stream.thumbnailUrl ? (
                  <img
                    src={stream.thumbnailUrl}
                    alt={stream.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FiPlay size={42} className="text-white/70 group-hover:scale-110 transition-transform" />
                )}
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-bold bg-red-600 text-white">
                  LIVE
                </span>
                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full text-xs font-semibold bg-black/70 text-white flex items-center space-x-1">
                  <FiEye size={12} />
                  <span>{stream.concurrentViewers || 0}</span>
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-white text-lg truncate group-hover:text-purple-300 transition-colors">
                    {stream.title}
                  </h3>
                  <p className="text-sm text-gray-400 mt-1">
                    {stream.streamer?.displayName || stream.streamer?.username || 'Creator'}
                  </p>
                </div>

                <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-700 text-xs text-gray-400">
                  <span className="px-2.5 py-1 rounded-full bg-slate-700 text-gray-300 capitalize">
                    {stream.category}
                  </span>
                  <span className="flex items-center space-x-1">
                    <FiHeart size={13} className="text-pink-400" />
                    <span>{stream.reactions || 0}</span>
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 bg-slate-800/30 rounded-2xl border border-slate-700">
          <FiVideo size={40} className="text-gray-500 mx-auto mb-3" />
          <p className="text-gray-400 text-lg mb-4">No live streams right now</p>
          <Link
            to="/streams/new"
            className="inline-flex items-center space-x-2 bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-6 rounded-lg transition-all"
          >
            <FiPlus size={18} />
            <span>Be the First to Go Live</span>
          </Link>
        </div>
      )}
    </div>
  );
}
