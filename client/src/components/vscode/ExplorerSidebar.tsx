import React, { useMemo, useState } from 'react';
import { User, ActiveChat, FriendRequest, Channel, OnlineUser, LastMessage } from '../../types';
import { DualIdentityAvatar } from './DualIdentityAvatar';
import { ProfileModalUser } from './UserProfileModal';
import { formatTime } from '../../utils/chatUtils';
import {
  Hash,
  Search,
  UserPlus,
  Cpu,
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
  lastMessages?: Record<string, LastMessage>;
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

type FilterTab = 'all' | 'channels' | 'dms';

const FIXED_CHANNELS: { id: string; name: string; description: string; preview: string }[] = [
  {
    id: 'general',
    name: 'general',
    description: 'Team updates, quick questions, and daily builds',
    preview: 'Daily builds & team updates',
  },
  {
    id: 'javascript',
    name: 'javascript',
    description: 'TypeScript, React, Node.js, and frontend architecture',
    preview: 'TS, React & Node discussions',
  },
  {
    id: 'python',
    name: 'python',
    description: 'FastAPI, AI/ML pipelines, and scripting',
    preview: 'Python, FastAPI & AI pipelines',
  },
  {
    id: 'devops',
    name: 'devops',
    description: 'CI/CD, Docker, Cloudflare Workers, and infra',
    preview: 'CI/CD, Workers & edge deploy',
  },
];

export const ExplorerSidebar: React.FC<ExplorerSidebarProps> = ({
  currentUser,
  friends,
  friendRequests,
  onlineUsers,
  activeChat,
  unreadCounts,
  lastMessages = {},
  typingUserIds,
  typingChannelIds,
  channels = [],
  isBotTyping = false,
  isConnected = true,
  isSettingsOpen = false,
  onSelectChat,
  onOpenCommandPalette,
  onOpenAddFriend,
  onRespondFriendRequest,
  onOpenUserProfile,
  onOpenSettings,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');

  const onlineUserIds = useMemo(
    () => new Set(onlineUsers.map((u) => u.id)),
    [onlineUsers]
  );

  // Merge strictly the 4 channels
  const displayChannels = useMemo(() => {
    const map = new Map<string, Channel & { preview?: string }>();
    FIXED_CHANNELS.forEach((fc) => {
      map.set(fc.id, {
        id: fc.id,
        name: fc.name,
        description: fc.description,
        created_by: 'system',
        created_at: 0,
        preview: fc.preview,
      });
    });
    channels.forEach((ch) => {
      if (FIXED_CHANNELS.some((fc) => fc.id === ch.id || fc.name === ch.name)) {
        const existing = map.get(ch.id);
        map.set(ch.id, { ...ch, preview: existing?.preview });
      }
    });
    return Array.from(map.values());
  }, [channels]);

  // Direct Messages: @syntaxcoder13 (online), @vikrant-choudhary (offline) + real friends
  const displayDirectMessages = useMemo(() => {
    const list: {
      id: string;
      username: string;
      displayName: string;
      status: 'online' | 'offline';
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
    displayName: 'DevBot',
    fileIcon: 'bot',
    isBot: true,
    status: 'Online',
    bio: 'Autonomous AI Pair Programmer & Code Assistant',
  };

  // Unified Telegram-style chat list items
  const unifiedItems = useMemo(() => {
    type ChatRow = {
      key: string;
      kind: 'channel' | 'dm' | 'bot';
      title: string;
      preview: string;
      timestamp?: number;
      unread: number;
      isTyping: boolean;
      isOnline?: boolean;
      fileIcon?: string;
      avatarUrl?: string | null;
      chat: ActiveChat;
    };

    const rows: ChatRow[] = [];

    if (filterTab === 'all' || filterTab === 'channels') {
      displayChannels.forEach((ch) => {
        const lm = lastMessages[`channel_${ch.id}`];
        rows.push({
          key: `ch-${ch.id}`,
          kind: 'channel',
          title: `#${ch.name}`,
          preview: lm ? `${lm.senderUsername}: ${lm.content}` : (ch.preview || ch.description || 'Channel'),
          timestamp: lm?.timestamp,
          unread: unreadCounts[ch.id] || 0,
          isTyping: Boolean(typingChannelIds?.has(ch.id)),
          fileIcon: ch.name === 'javascript' ? 'js' : ch.name === 'python' ? 'py' : ch.name === 'devops' ? 'sh' : 'ts',
          chat: {
            type: 'channel',
            id: ch.id,
            name: ch.name,
            displayName: `#${ch.name}`,
            description: ch.description || '',
            fileIcon: ch.name === 'javascript' ? 'js' : ch.name === 'python' ? 'py' : ch.name === 'devops' ? 'sh' : 'ts',
          },
        });
      });
    }

    if (filterTab === 'all' || filterTab === 'dms') {
      // DevBot pinned AI row
      rows.push({
        key: 'bot-devbot',
        kind: 'bot',
        title: 'DevBot',
        preview: isBotTyping ? 'Generating response...' : 'AI Pair Programmer • Ready',
        unread: unreadCounts['devbot'] || 0,
        isTyping: isBotTyping,
        isOnline: true,
        chat: devbotChat,
      });

      // Direct messages
      displayDirectMessages.forEach((dm) => {
        const lm = lastMessages[`dm_${dm.id}`];
        rows.push({
          key: `dm-${dm.id}`,
          kind: 'dm',
          title: `@${dm.username}`,
          preview: lm ? lm.content : (dm.status === 'online' ? 'Online' : 'Offline'),
          timestamp: lm?.timestamp,
          unread: unreadCounts[dm.id] || 0,
          isTyping: Boolean(typingUserIds?.has(dm.id) || typingUserIds?.has(dm.username)),
          isOnline: dm.status === 'online',
          fileIcon: dm.fileIcon,
          avatarUrl: dm.avatarUrl,
          chat: {
            type: 'dm',
            id: dm.id,
            name: dm.username,
            displayName: `@${dm.username}`,
            fileIcon: dm.fileIcon,
            avatarUrl: dm.avatarUrl,
            status: dm.status === 'online' ? 'Online' : 'Offline',
            bio: dm.bio,
          },
        });
      });
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.preview.toLowerCase().includes(q)
    );
  }, [
    filterTab,
    displayChannels,
    displayDirectMessages,
    lastMessages,
    unreadCounts,
    typingChannelIds,
    typingUserIds,
    isBotTyping,
    searchQuery,
  ]);

  const incomingRequests = friendRequests.filter((r) => r.status === 'pending');

  return (
    <aside
      aria-label="Conversation Sidebar"
      className="w-[280px] flex-shrink-0 bg-[#090A0E] text-[#E5E7EB] border-r border-white/[0.07] flex flex-col h-full select-none fixed md:relative left-0 top-0 bottom-0 z-30 md:z-auto shadow-2xl md:shadow-none"
    >
      {/* 1. Top Header: Brand + Search + Filter Tabs */}
      <div className="px-3.5 pt-3.5 pb-2.5 border-b border-white/[0.07] space-y-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#00F0FF]/20 to-[#10B981]/20 border border-white/10 flex items-center justify-center">
              <span className="text-[11px] font-bold font-mono text-[#00F0FF] tracking-tighter">
                cA
              </span>
            </div>
            <span className="font-semibold text-[15px] tracking-tight text-white">
              chitAbit
            </span>
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected
                  ? 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.8)]'
                  : 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.5)]'
              }`}
              title={isConnected ? 'Connected' : 'Edge Sync Active'}
            />
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenAddFriend}
              title="Add Contact / Find Registered User"
              className="p-1.5 rounded-lg text-[#8B919E] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith('/')) {
                setSearchQuery('');
                onOpenCommandPalette?.();
                return;
              }
              setSearchQuery(val);
            }}
            placeholder="Search chats or /commands..."
            className="w-full bg-[#12141B] text-[#E5E7EB] placeholder-[#6B7280] border border-white/[0.07] focus:border-[#00F0FF]/40 rounded-xl pl-8 pr-3 py-1.5 text-[12.5px] outline-none transition-colors"
          />
        </div>

        {/* Telegram-Style Filter Tabs */}
        <div className="flex items-center gap-1 bg-[#12141B] p-1 rounded-xl border border-white/[0.05]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'channels', label: 'Channels' },
              { id: 'dms', label: 'DMs' },
            ] as { id: FilterTab; label: string }[]
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`flex-1 py-1 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1C202B] text-white shadow-sm'
                    : 'text-[#6B7280] hover:text-[#E5E7EB]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Unified Chat List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {incomingRequests.length > 0 && (
          <div className="mb-2 px-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 mb-1 px-1">
              Pending Requests ({incomingRequests.length})
            </div>
            <div className="space-y-1">
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[#111318] border border-white/[0.07] text-xs"
                >
                  <span className="truncate text-[#E5E7EB]">@{req.sender_username || 'user'}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(req.id, 'accept')}
                      className="p-1 rounded-lg bg-[#10B981]/20 text-[#10B981] hover:bg-[#10B981]/30 cursor-pointer"
                      title="Accept"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(req.id, 'decline')}
                      className="p-1 rounded-lg bg-white/5 text-[#8B919E] hover:text-red-400 cursor-pointer"
                      title="Decline"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {unifiedItems.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#6B7280]">
            No matching conversations
          </div>
        ) : (
          unifiedItems.map((item) => {
            const isSelected =
              !isSettingsOpen &&
              activeChat?.id === item.chat.id &&
              activeChat?.type === item.chat.type;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectChat(item.chat)}
                className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#161922] ring-1 ring-white/[0.08]'
                    : 'hover:bg-white/[0.035]'
                }`}
              >
                {/* Left Avatar */}
                <div className="relative flex-shrink-0">
                  {item.kind === 'channel' ? (
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center border ${
                        isSelected
                          ? 'bg-[#00F0FF]/15 border-[#00F0FF]/40 text-[#00F0FF]'
                          : 'bg-[#111318] border-white/[0.08] text-[#8B919E]'
                      }`}
                    >
                      <Hash className="w-4 h-4" />
                    </div>
                  ) : item.kind === 'bot' ? (
                    <div className="w-10 h-10 rounded-full bg-[#00F0FF]/10 border border-[#00F0FF]/30 flex items-center justify-center text-[#00F0FF]">
                      <Cpu className="w-4.5 h-4.5" />
                    </div>
                  ) : (
                    <div className="relative">
                      <DualIdentityAvatar
                        avatarUrl={item.avatarUrl}
                        fileIcon={item.fileIcon || 'ts'}
                        size={40}
                        alt={item.title}
                        showIndicatorDot={false}
                      />
                      <span
                        className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#090A0E] ${
                          item.isOnline ? 'bg-[#10B981]' : 'bg-[#525866]'
                        }`}
                      />
                    </div>
                  )}
                </div>

                {/* Middle: Title + Truncated Preview */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[13.5px] font-semibold truncate ${
                        isSelected ? 'text-white' : 'text-[#E5E7EB]'
                      }`}
                    >
                      {item.title}
                    </span>

                    {item.timestamp && (
                      <span className="text-[10.5px] text-[#6B7280] flex-shrink-0">
                        {formatTime(item.timestamp)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span
                      className={`text-[12px] truncate ${
                        item.isTyping
                          ? 'text-[#10B981] font-medium'
                          : 'text-[#6B7280]'
                      }`}
                    >
                      {item.isTyping ? 'typing...' : item.preview}
                    </span>

                    {item.unread > 0 && (
                      <span className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-[#10B981] text-[#050507] text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                        {item.unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* 3. Bottom Own-Profile Strip */}
      {currentUser && (
        <div className="p-2.5 border-t border-white/[0.07] bg-[#07080B] flex items-center justify-between gap-2 flex-shrink-0">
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
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left px-1.5 py-1 rounded-xl hover:bg-white/[0.05] transition-colors cursor-pointer"
            title="View Profile"
          >
            <DualIdentityAvatar
              avatarUrl={currentUser.avatarUrl}
              fileIcon={currentUser.fileIcon || 'ts'}
              size={34}
              alt={currentUser.username}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-white truncate">
                @{currentUser.username}
              </div>
              <div className="text-[11px] text-[#10B981] truncate flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] inline-block" />
                <span>{currentUser.status || 'Online'}</span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings & Wallpaper"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              isSettingsOpen
                ? 'bg-[#161922] text-white'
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
