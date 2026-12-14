import React, { useState, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import {
  FiEdit,
  FiMapPin,
  FiLink,
  FiCalendar,
  FiUsers,
  FiCopy,
  FiCheck,
  FiTrendingUp,
  FiAward,
  FiCamera,
  FiMessageSquare,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import userService from '../services/userService';
import messageService from '../services/messageService';
import { updateProfileSuccess } from '../redux/slices/authSlice';

export default function ProfilePage() {
  const { userId: paramUserId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth.user);

  const targetId = paramUserId || currentUser?.id;
  const isOwnProfile = !paramUserId || paramUserId === currentUser?.id || paramUserId === currentUser?.username;

  const [profile, setProfile] = useState(isOwnProfile ? currentUser : null);
  const [isEditing, setIsEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ displayName: '', bio: '', country: '', website: '' });
  const fileRef = useRef(null);

  useEffect(() => {
    if (!targetId) return;
    const loadProfile = async () => {
      try {
        const data = await userService.getUserProfile(targetId);
        setProfile(data);
        setForm({
          displayName: data.displayName || '',
          bio: data.bio || '',
          country: data.country || '',
          website: data.socialLinks?.website || '',
        });
      } catch (err) {
        toast.error(err.message || 'Failed to load profile');
      }
    };
    loadProfile();
  }, [targetId]);

  const handleSave = async () => {
    try {
      setSaving(true);
      const updated = await userService.updateUserProfile(profile.id, {
        displayName: form.displayName,
        bio: form.bio,
        country: form.country,
        website: form.website,
      });
      setProfile(updated);
      dispatch(updateProfileSuccess(updated));
      setIsEditing(false);
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    try {
      const res = await userService.uploadAvatar(profile.id, file);
      const updated = { ...profile, avatarUrl: res.avatarUrl, avatar: res.avatarUrl };
      setProfile(updated);
      dispatch(updateProfileSuccess({ avatarUrl: res.avatarUrl }));
      toast.success('Avatar updated!');
    } catch (err) {
      toast.error(err.message || 'Failed to upload avatar');
    }
  };

  const handleFollowToggle = async () => {
    if (!profile) return;
    try {
      if (profile.isFollowing) {
        await userService.unfollowUser(profile.id);
        setProfile((p) => ({
          ...p,
          isFollowing: false,
          statistics: {
            ...p.statistics,
            totalFollowers: Math.max(0, (p.statistics?.totalFollowers || 1) - 1),
          },
        }));
        toast.success('Unfollowed');
      } else {
        await userService.followUser(profile.id);
        setProfile((p) => ({
          ...p,
          isFollowing: true,
          statistics: {
            ...p.statistics,
            totalFollowers: (p.statistics?.totalFollowers || 0) + 1,
          },
        }));
        toast.success(`Following ${profile.displayName}`);
      }
    } catch (err) {
      toast.error(err.message || 'Action failed');
    }
  };

  const handleMessageUser = async () => {
    try {
      await messageService.startConversation(profile.id);
      navigate('/messages');
    } catch (err) {
      toast.error(err.message || 'Could not start message');
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(`${window.location.origin}/profile/${profile?.username || profile?.id}`);
    setCopied(true);
    toast.success('Profile link copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  if (!profile) {
    return <p className="text-gray-400 text-center py-12">Loading profile...</p>;
  }

  const stats = [
    { label: 'Followers', value: profile.statistics?.totalFollowers ?? 0, icon: FiUsers, color: 'from-blue-500 to-cyan-500' },
    { label: 'Streams', value: profile.statistics?.totalStreams ?? 0, icon: FiTrendingUp, color: 'from-purple-500 to-pink-500' },
    { label: 'Calls', value: profile.statistics?.totalCalls ?? 0, icon: FiAward, color: 'from-orange-500 to-red-500' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 rounded-2xl">
      <div className="mb-6">
        <div className="h-32 rounded-2xl bg-gradient-to-r from-purple-600 via-pink-600 to-red-600 relative overflow-hidden" />
      </div>

      <div className="max-w-4xl mx-auto">
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700 p-8 -mt-16 relative z-10">
          <div className="flex flex-col md:flex-row md:items-start gap-8">
            <div className="flex flex-col items-center md:items-start">
              <div className="relative mb-4">
                <div className="w-32 h-32 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white text-5xl font-bold border-4 border-slate-800 shadow-xl overflow-hidden">
                  {profile.avatarUrl ? (
                    <img src={profile.avatarUrl} alt={profile.displayName} className="w-full h-full object-cover" />
                  ) : (
                    (profile.displayName || profile.username || 'U').charAt(0).toUpperCase()
                  )}
                </div>
                {isOwnProfile && (
                  <>
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="absolute bottom-1 right-1 p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg"
                      title="Upload avatar"
                    >
                      <FiCamera size={16} />
                    </button>
                  </>
                )}
              </div>

              <div className="text-center md:text-left">
                <h1 className="text-3xl font-bold text-white mb-1">{profile.displayName}</h1>
                <p className="text-gray-400 mb-4">
                  @{profile.username} &bull;{' '}
                  <span className="uppercase text-xs px-2 py-0.5 rounded bg-purple-600/30 text-purple-300">
                    {profile.tier}
                  </span>
                </p>

                <div className="flex gap-2 justify-center md:justify-start mb-4">
                  {isOwnProfile ? (
                    isEditing ? (
                      <>
                        <button
                          onClick={handleSave}
                          disabled={saving}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition-colors"
                        >
                          {saving ? 'Saving...' : 'Save Changes'}
                        </button>
                        <button
                          onClick={() => setIsEditing(false)}
                          className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => setIsEditing(true)}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg flex items-center space-x-2"
                      >
                        <FiEdit size={16} />
                        <span>Edit Profile</span>
                      </button>
                    )
                  ) : (
                    <>
                      <button
                        onClick={handleFollowToggle}
                        className={`px-4 py-2 font-semibold rounded-lg transition-colors ${
                          profile.isFollowing
                            ? 'bg-slate-700 hover:bg-slate-600 text-white'
                            : 'bg-blue-600 hover:bg-blue-700 text-white'
                        }`}
                      >
                        {profile.isFollowing ? 'Following' : 'Follow'}
                      </button>
                      <button
                        onClick={handleMessageUser}
                        className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg flex items-center space-x-2"
                      >
                        <FiMessageSquare size={16} />
                        <span>Message</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex-1 grid grid-cols-3 gap-4 md:justify-items-end">
              {stats.map((stat, idx) => {
                const Icon = stat.icon;
                return (
                  <div key={idx} className="text-center">
                    <div
                      className={`w-12 h-12 rounded-xl bg-gradient-to-br ${stat.color} flex items-center justify-center mx-auto mb-2`}
                    >
                      <Icon size={24} className="text-white" />
                    </div>
                    <p className="text-2xl font-bold text-white">{stat.value}</p>
                    <p className="text-xs text-gray-400">{stat.label}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-8 pt-8 border-t border-slate-700 space-y-6">
            {isEditing ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Display Name</label>
                  <input
                    type="text"
                    value={form.displayName}
                    onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Country / Location</label>
                  <input
                    type="text"
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs text-gray-400 mb-1">Website</label>
                  <input
                    type="url"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    placeholder="https://example.com"
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs text-gray-400 mb-1">Bio</label>
                  <textarea
                    rows={3}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white"
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <h2 className="text-lg font-bold text-white mb-3">About</h2>
                  <p className="text-gray-300 leading-relaxed">
                    {profile.bio || 'No bio added yet.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    {profile.country && (
                      <div className="flex items-center space-x-3 text-gray-400">
                        <FiMapPin size={18} className="text-purple-400" />
                        <span>{profile.country}</span>
                      </div>
                    )}
                    {profile.socialLinks?.website && (
                      <div className="flex items-center space-x-3 text-gray-400">
                        <FiLink size={18} className="text-purple-400" />
                        <a
                          href={profile.socialLinks.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-purple-400 hover:text-purple-300"
                        >
                          {profile.socialLinks.website}
                        </a>
                      </div>
                    )}
                    {profile.createdAt && (
                      <div className="flex items-center space-x-3 text-gray-400">
                        <FiCalendar size={18} className="text-purple-400" />
                        <span>Joined {new Date(profile.createdAt).toLocaleDateString()}</span>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-700/50 rounded-xl p-4 border border-slate-600">
                    <p className="text-sm text-gray-400 mb-3">Share profile</p>
                    <button
                      onClick={handleCopyLink}
                      className="w-full flex items-center justify-between px-4 py-2 bg-slate-600 hover:bg-slate-500 text-white rounded-lg transition-colors"
                    >
                      <span className="text-sm font-medium">Copy profile link</span>
                      {copied ? (
                        <FiCheck size={18} className="text-green-400" />
                      ) : (
                        <FiCopy size={18} className="text-gray-300" />
                      )}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
