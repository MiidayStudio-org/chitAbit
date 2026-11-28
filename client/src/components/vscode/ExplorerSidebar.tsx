import React, { useMemo } from 'react';
import { User, ActiveChat, FriendRequest, Channel, OnlineUser } from '../../types';
import { DualIdentityAvatar } from './DualIdentityAvatar';
import { ProfileModalUser } from './UserProfileModal';
import {
  Hash,
  Search,
  Plus,
  UserPlus,
  Sparkles,
  Settings,
  Check,
  X,
} from 'lucide-react';

export interface ExplorerSidebarProps {
  currentUser: User | null;
  friends: User[];
  friendRequests: FriendRequest[];
  onlineUsers: OnlineUser[];
  activeChat: ActiveChat | null;
  unreadCounts: Record<string, number>;
  typingUserIds?: Set<string>;
  typingChannelIds?: Set<string>;
  channels?: Channel[];
  isBotTyping?: boolean;
  isConnected?: boolean;
  isSettingsOpen?: boolean;
  onSelectChat: (chat: ActiveChat) => void;
  onCreateChannel?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenAddFriend: () => void;
  onRespondFriendRequest: (requestId: string, action: 'accept' | 'decline') => void;
  onRemoveFriend: (friendId: string) => void;
  onOpenUserProfile?: (user: ProfileModalUser) => void;
  onOpenSettings?: () => void;
}

const FIXED_CHANNELS: { id: string; name: string; description: string }[] = [
  { id: 'general', name: 'general', description: 'Team updates, quick questions, and daily builds' },
  { id: 'javascript', name: 'javascript', description: 'TypeScript, React, Node.js, and frontend architecture' },
  { id: 'python', name: 'python', description: 'FastAPI, AI/ML pipelines, and scripting' },
  { id: 'devops', name: 'devops', description: 'CI/CD, Docker, Cloudflare Workers, and infra' },
];

export const ExplorerSidebar: React.FC<ExplorerSidebarProps> = ({
  currentUser,
  friends,
  friendRequests,
  onlineUsers,
  activeChat,
  unreadCounts,
  typingUserIds,
  typingChannelIds,
  channels = [],
  isBotTyping = false,
  isConnected = true,
  isSettingsOpen = false,
  onSelectChat,
  onCreateChannel,
  onOpenCommandPalette,
  onOpenAddFriend,
  onRespondFriendRequest,
  onOpenUserProfile,
  onOpenSettings,
}) => {
  const onlineUserIds = useMemo(
    () => new Set(onlineUsers.map((u) => u.id)),
    [onlineUsers]
  );

  // Merge fixed channels with any extra DB channels
  const displayChannels = useMemo(() => {
    const map = new Map<string, Channel>();
    FIXED_CHANNELS.forEach((fc) => {
      map.set(fc.id, {
        id: fc.id,
        name: fc.name,
        description: fc.description,
        created_by: 'system',
        created_at: 0,
      });
    });
    channels.forEach((ch) => {
      if (FIXED_CHANNELS.some((fc) => fc.id === ch.id || fc.name === ch.name)) {
        map.set(ch.id, ch);
      }
    });
    return Array.from(map.values());
  }, [channels]);

  // Direct Messages: @syntaxcoder13 (online), @vikrant-choudhary (offline ring) + real friends
  const displayDirectMessages = useMemo(() => {
    const list: {
      id: string;
      username: string;
      displayName: string;
      status: 'online' | 'idle' | 'offline';
      fileIcon: string;
      avatarUrl?: string | null;
      bio?: string;
    }[] = [
      {
        id: 'syntaxcoder13',
        username: 'syntaxcoder13',
        displayName: 'syntaxcoder13',
        status: 'online',
        fileIcon: 'ts',
        avatarUrl: null,
        bio: 'Full-stack TypeScript & Systems Engineer',
      },
      {
        id: 'vikrant-choudhary',
        username: 'vikrant-choudhary',
        displayName: 'vikrant-choudhary',
        status: 'offline',
        fileIcon: 'py',
        avatarUrl: null,
        bio: 'Backend & Distributed Architecture',
      },
    ];

    friends.forEach((f) => {
      if (f.username !== 'syntaxcoder13' && f.username !== 'vikrant-choudhary') {
        const isOnline = onlineUserIds.has(f.id) || f.status === 'Online';
        list.push({
          id: f.id,
          username: f.username,
          displayName: f.displayName || f.username,
          status: isOnline ? 'online' : 'offline',
          fileIcon: f.fileIcon || 'ts',
          avatarUrl: f.avatarUrl || null,
          bio: f.bio,
        });
      }
    });

    return list;
  }, [friends, onlineUserIds]);

  const devbotChat: ActiveChat = {
    type: 'dm',
    id: 'devbot',
    name: 'devbot',
    displayName: 'DevBot AI',
    fileIcon: 'bot',
    isBot: true,
    status: 'Online',
    bio: 'Autonomous AI Pair Programmer & Code Assistant',
  };

  const incomingRequests = friendRequests.filter((r) => r.status === 'pending');

  return (
    <aside
      aria-label="Workspace Navigation"
      className="w-[240px] flex-shrink-0 bg-[#0B0C10] text-[#E5E7EB] border-r border-white/[0.07] flex flex-col h-full select-none fixed md:relative left-0 top-0 bottom-0 z-30 md:z-auto shadow-2xl md:shadow-none"
    >
      {/* 1. Top Workspace Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/[0.07] flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#00F0FF]/20 to-[#10B981]/20 border border-white/10 flex items-center justify-center">
            <span className="text-[11px] font-bold font-mono text-[#00F0FF] tracking-tighter">
              cA
            </span>
          </div>
          <span className="font-semibold text-[14px] tracking-tight text-white">
            chitAbit
          </span>
          <span
            className={`w-2 h-2 rounded-full transition-all ${
              isConnected
                ? 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                : 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.5)]'
            }`}
            title={isConnected ? 'Connected' : 'Edge Sync Active'}
          />
        </div>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Quick Search (Ctrl+K)"
          className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-[11px] text-[#8B919E] hover:text-white transition-colors cursor-pointer"
        >
          <Search className="w-3 h-3" />
          <span className="font-mono text-[10px]">⌘K</span>
        </button>
      </div>

      {/* 2. Scrollable Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {/* CHANNELS */}
        <div>
          <div className="px-2 mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Channels
            </span>
            {onCreateChannel && (
              <button
                type="button"
                onClick={onCreateChannel}
                title="Create Channel"
                className="p-0.5 rounded text-[#6B7280] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="space-y-0.5">
            {displayChannels.map((ch) => {
              const isSelected = !isSettingsOpen && activeChat?.type === 'channel' && activeChat.id === ch.id;
              const unread = unreadCounts[ch.id] || 0;
              const isTyping = typingChannelIds?.has(ch.id);

              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() =>
                    onSelectChat({
                      type: 'channel',
                      id: ch.id,
                      name: ch.name,
                      displayName: `# ${ch.name}`,
                      description: ch.description || '',
                      fileIcon: ch.name === 'javascript' ? 'js' : ch.name === 'python' ? 'py' : ch.name === 'devops' ? 'sh' : 'ts',
                    })
                  }
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#16181F] text-white font-medium shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                      : 'text-[#8B919E] hover:text-[#E5E7EB] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Hash
                      className={`w-3.5 h-3.5 flex-shrink-0 ${
                        isSelected ? 'text-[#00F0FF]' : 'text-[#6B7280]'
                      }`}
                    />
                    <span className="truncate">{ch.name}</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {isTyping && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                    )}
                    {unread > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#00F0FF]/15 text-[#00F0FF] text-[10px] font-semibold font-mono">
                        {unread}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* DIRECT MESSAGES */}
        <div>
          <div className="px-2 mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Direct Messages
            </span>
            <button
              type="button"
              onClick={onOpenAddFriend}
              title="Find or Add Contact"
              className="p-0.5 rounded text-[#6B7280] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {displayDirectMessages.map((dm) => {
              const isSelected = !isSettingsOpen && activeChat?.type === 'dm' && activeChat.id === dm.id;
              const unread = unreadCounts[dm.id] || 0;
              const isTyping = typingUserIds?.has(dm.id) || typingUserIds?.has(dm.username);

              return (
                <button
                  key={dm.id}
                  type="button"
                  onClick={() =>
                    onSelectChat({
                      type: 'dm',
                      id: dm.id,
                      name: dm.username,
                      displayName: `@${dm.username}`,
                      fileIcon: dm.fileIcon,
                      avatarUrl: dm.avatarUrl,
                      status: dm.status === 'online' ? 'Online' : 'Offline',
                      bio: dm.bio,
                    })
                  }
                  className={`w-full group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#16181F] text-white font-medium shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                      : 'text-[#8B919E] hover:text-[#E5E7EB] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    {dm.status === 'online' ? (
                      <span
                        className="w-2 h-2 rounded-full bg-[#10B981] shadow-[0_0_6px_rgba(16,185,129,0.6)] flex-shrink-0"
                        title="Online"
                      />
                    ) : (
                      <span
                        className="w-2 h-2 rounded-full border border-[#525866] bg-transparent flex-shrink-0"
                        title="Offline"
                      />
                    )}
                    <span className="truncate">@{dm.username}</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {isTyping && (
                      <span className="text-[10px] text-[#10B981] font-mono">...</span>
                    )}
                    {unread > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#00F0FF]/15 text-[#00F0FF] text-[10px] font-semibold font-mono">
                        {unread}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pending Friend Requests (only shown if any exist) */}
        {incomingRequests.length > 0 && (
          <div className="px-2">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#F59E0B]">
              Requests ({incomingRequests.length})
            </div>
            <div className="space-y-1">
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#16181F] border border-white/[0.07] text-xs"
                >
                  <span className="truncate text-[#E5E7EB]">
                    @{req.sender_username || 'user'}
                  </span>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(req.id, 'accept')}
                      className="p-1 rounded bg-[#10B981]/20 text-[#10B981] hover:bg-[#10B981]/30 cursor-pointer"
                      title="Accept"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(req.id, 'decline')}
                      className="p-1 rounded bg-white/5 text-[#8B919E] hover:text-red-400 cursor-pointer"
                      title="Decline"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI ASSISTANT TRIGGER */}
        <div className="pt-1">
          <div className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            AI Assistant
          </div>
          <button
            type="button"
            onClick={() => onSelectChat(devbotChat)}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] border transition-all cursor-pointer ${
              !isSettingsOpen && activeChat?.id === 'devbot'
                ? 'bg-[#16181F] border-[#00F0FF]/30 text-white font-medium'
                : 'bg-white/[0.02] border-white/[0.06] text-[#9CA3AF] hover:text-white hover:bg-white/[0.05] hover:border-white/10'
            }`}
          >
            <div className="flex items-center gap-2 truncate">
              <Sparkles className="w-3.5 h-3.5 text-[#00F0FF] flex-shrink-0" />
              <span className="truncate">DevBot AI</span>
            </div>
            <span className="px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] text-[9px] font-bold tracking-wider font-mono">
              {isBotTyping ? 'BUSY' : 'READY'}
            </span>
          </button>
        </div>
      </div>

      {/* 3. Bottom User Profile Footer */}
      {currentUser && (
        <div className="p-2.5 border-t border-white/[0.07] bg-[#090A0D]/60 flex items-center justify-between gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() =>
              onOpenUserProfile?.({
                id: currentUser.id,
                username: currentUser.username,
                displayName: currentUser.displayName,
                avatarUrl: currentUser.avatarUrl,
                fileIcon: currentUser.fileIcon,
                status: currentUser.status,
                bio: currentUser.bio,
              })
            }
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left px-1.5 py-1 rounded-lg hover:bg-white/[0.05] transition-colors cursor-pointer"
            title="View Profile"
          >
            <DualIdentityAvatar
              avatarUrl={currentUser.avatarUrl}
              fileIcon={currentUser.fileIcon || 'ts'}
              size={28}
              alt={currentUser.username}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-medium text-white truncate">
                @{currentUser.username}
              </div>
              <div className="text-[10px] text-[#10B981] truncate flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] inline-block" />
                <span>{currentUser.status || 'Online'}</span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isSettingsOpen
                ? 'bg-[#16181F] text-white'
                : 'text-[#8B919E] hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      )}
    </aside>
  );
};
