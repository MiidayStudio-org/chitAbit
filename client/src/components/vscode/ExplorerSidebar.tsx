import React, { useMemo, useState } from 'react';
import { User, ActiveChat, FriendRequest, Channel, OnlineUser, LastMessage } from '../../types';
import { DualIdentityAvatar } from './DualIdentityAvatar';
import { ProfileModalUser } from './UserProfileModal';
import {
  Files,
  Search,
  Bookmark,
  Settings,
  ChevronDown,
  ChevronRight,
  UserPlus,
  Hash,
  Cpu,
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

const FIXED_CHANNELS: { id: string; name: string; description: string }[] = [
  {
    id: 'general',
    name: 'general',
    description: 'Team updates, quick questions, and daily builds',
  },
  {
    id: 'javascript',
    name: 'javascript',
    description: 'TypeScript, React, Node.js, and frontend architecture',
  },
  {
    id: 'python',
    name: 'python',
    description: 'FastAPI, AI/ML pipelines, and scripting',
  },
  {
    id: 'devops',
    name: 'devops',
    description: 'CI/CD, Docker, Cloudflare Workers, and infra',
  },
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
  onOpenCommandPalette,
  onOpenAddFriend,
  onRespondFriendRequest,
  onOpenUserProfile,
  onOpenSettings,
}) => {
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(true);
  const [isChannelsOpen, setIsChannelsOpen] = useState(true);
  const [isDmsOpen, setIsDmsOpen] = useState(true);
  const [isBotsOpen, setIsBotsOpen] = useState(true);

  const onlineUserIds = useMemo(
    () => new Set(onlineUsers.map((u) => u.id)),
    [onlineUsers]
  );

  // Merge strictly the 4 channels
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

  // Direct Messages: @syntaxcoder13, @vikrant-choudhary + real friends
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

  const incomingRequests = friendRequests.filter((r) => r.status === 'pending');

  const isSavedMessagesActive =
    !isSettingsOpen && Boolean(currentUser && activeChat?.id === currentUser.id);
  const isExplorerActive = !isSettingsOpen && !isSavedMessagesActive;

  const handleOpenSavedMessages = () => {
    if (!currentUser) return;
    onSelectChat({
      type: 'dm',
      id: currentUser.id,
      name: 'Saved Messages',
      displayName: 'Saved Messages',
      fileIcon: 'md',
      status: 'Online',
      bio: 'Your private space for notes, links, and code snippets',
    });
  };

  return (
    <div
      aria-label="VS Code Left Panel"
      className="flex h-full flex-shrink-0 select-none fixed md:relative left-0 top-0 bottom-0 z-30 md:z-auto shadow-2xl md:shadow-none"
    >
      {/* 1. FAR-LEFT ACTIVITY BAR (48px, #11111b) */}
      <nav
        aria-label="Activity Bar"
        className="w-12 flex-shrink-0 bg-[#11111b] border-r border-[#313244] flex flex-col items-center justify-between py-2"
      >
        <div className="flex flex-col items-center w-full gap-1">
          {/* App Brand Logo */}
          <div className="py-1.5 mb-1 flex items-center justify-center" title="chitAbit">
            <img
              src="/logo.jpg"
              alt="chitAbit"
              className="w-7 h-7 rounded-md object-cover border border-[#313244]"
            />
          </div>

          {/* Explorer (Files) */}
          <button
            type="button"
            title="Explorer"
            onClick={() => {
              if (isSettingsOpen || isSavedMessagesActive) {
                onSelectChat({
                  type: 'channel',
                  id: 'general',
                  name: 'general',
                  displayName: '#general',
                  fileIcon: 'ts',
                });
              }
            }}
            className={`w-full h-11 flex items-center justify-center transition-colors cursor-pointer border-l-2 ${
              isExplorerActive
                ? 'border-[#cba6f7] text-[#cdd6f4]'
                : 'border-transparent text-[#6c7086] hover:text-[#cdd6f4]'
            }`}
          >
            <Files className="w-5 h-5" />
          </button>

          {/* Global Search (Search) */}
          <button
            type="button"
            title="Global Search (Ctrl+K)"
            onClick={onOpenCommandPalette}
            className="w-full h-11 flex items-center justify-center border-l-2 border-transparent text-[#6c7086] hover:text-[#cdd6f4] transition-colors cursor-pointer"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Saved Messages (Bookmark) */}
          <button
            type="button"
            title="Saved Messages"
            onClick={handleOpenSavedMessages}
            className={`w-full h-11 flex items-center justify-center transition-colors cursor-pointer border-l-2 ${
              isSavedMessagesActive
                ? 'border-[#cba6f7] text-[#cba6f7]'
                : 'border-transparent text-[#6c7086] hover:text-[#cdd6f4]'
            }`}
          >
            <Bookmark className="w-5 h-5" />
          </button>
        </div>

        {/* Bottom-Pinned User Avatar + Settings Gear */}
        <div className="flex flex-col items-center w-full gap-2 pb-1">
          {currentUser && (
            <button
              type="button"
              title={`@${currentUser.username} (Open Profile)`}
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
              className="p-1 rounded-full hover:bg-[#313244]/50 transition-colors cursor-pointer"
            >
              <DualIdentityAvatar
                avatarUrl={currentUser.avatarUrl}
                fileIcon={currentUser.fileIcon || 'ts'}
                size={28}
                alt={currentUser.username}
              />
            </button>
          )}

          <button
            type="button"
            title="Settings"
            onClick={onOpenSettings}
            className={`w-full h-11 flex items-center justify-center transition-colors cursor-pointer border-l-2 ${
              isSettingsOpen
                ? 'border-[#cba6f7] text-[#cdd6f4]'
                : 'border-transparent text-[#6c7086] hover:text-[#cdd6f4]'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </nav>

      {/* 2. EXPLORER TREE SIDEBAR (240px, #181825) */}
      <aside
        aria-label="Explorer Tree"
        className="w-[240px] flex-shrink-0 bg-[#181825] text-[#cdd6f4] border-r border-[#313244] flex flex-col h-full font-vscode-ui"
      >
        {/* Uppercase EXPLORER Header */}
        <div className="h-9 px-4 flex items-center justify-between border-b border-[#313244] flex-shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a6adc8]">
              EXPLORER
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isConnected ? 'bg-[#a6e3a1]' : 'bg-[#f9e2af]'
              }`}
              title={isConnected ? 'Socket.IO Connected' : 'Reconnecting'}
            />
          </div>

          <button
            type="button"
            onClick={onOpenAddFriend}
            title="Find / Add Registered User"
            className="p-1 text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244] rounded-sm transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Scrollable Workspace Tree */}
        <div className="flex-1 overflow-y-auto py-1">
          {/* Pending Friend Requests */}
          {incomingRequests.length > 0 && (
            <div className="mx-2 my-1.5 p-2 bg-[#11111b] border border-[#313244]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#f9e2af] mb-1.5">
                PENDING REQUESTS ({incomingRequests.length})
              </div>
              <div className="space-y-1">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between text-[12px] font-vscode-code"
                  >
                    <span className="truncate text-[#cdd6f4]">
                      @{req.sender_username || 'user'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onRespondFriendRequest(req.id, 'accept')}
                        className="p-0.5 text-[#a6e3a1] hover:bg-[#313244] cursor-pointer"
                        title="Accept"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondFriendRequest(req.id, 'decline')}
                        className="p-0.5 text-[#f38ba8] hover:bg-[#313244] cursor-pointer"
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

          {/* Collapsible CHITABIT-WORKSPACE Root */}
          <div>
            <button
              type="button"
              onClick={() => setIsWorkspaceOpen((prev) => !prev)}
              className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#cdd6f4] hover:bg-[#313244]/50 cursor-pointer"
            >
              {isWorkspaceOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-[#a6adc8]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-[#a6adc8]" />
              )}
              <span>CHITABIT-WORKSPACE</span>
            </button>

            {isWorkspaceOpen && (
              <div className="ml-3 border-l border-[#313244]">
                {/* Section 1: CHANNELS (4) */}
                <div>
                  <button
                    type="button"
                    onClick={() => setIsChannelsOpen((prev) => !prev)}
                    className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#a6adc8] hover:bg-[#313244]/40 cursor-pointer"
                  >
                    {isChannelsOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>CHANNELS ({displayChannels.length})</span>
                  </button>

                  {isChannelsOpen && (
                    <div className="ml-3 border-l border-[#313244]">
                      {displayChannels.map((ch) => {
                        const isSelected =
                          !isSettingsOpen &&
                          activeChat?.type === 'channel' &&
                          activeChat.id === ch.id;
                        const unread = unreadCounts[ch.id] || 0;
                        const isTyping = Boolean(typingChannelIds?.has(ch.id));

                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() =>
                              onSelectChat({
                                type: 'channel',
                                id: ch.id,
                                name: ch.name,
                                displayName: `#${ch.name}`,
                                description: ch.description || '',
                                fileIcon:
                                  ch.name === 'javascript'
                                    ? 'js'
                                    : ch.name === 'python'
                                    ? 'py'
                                    : ch.name === 'devops'
                                    ? 'sh'
                                    : 'ts',
                              })
                            }
                            className={`w-full px-2.5 py-1 flex items-center justify-between text-[12.5px] font-vscode-code transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#313244] text-[#cdd6f4]'
                                : 'text-[#a6adc8] hover:bg-[#313244]/50 hover:text-[#cdd6f4]'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <Hash
                                className={`w-3.5 h-3.5 flex-shrink-0 ${
                                  isSelected ? 'text-[#cba6f7]' : 'text-[#6c7086]'
                                }`}
                              />
                              <span className="truncate">{ch.name}.chat</span>
                            </span>

                            <span className="flex items-center gap-1 flex-shrink-0">
                              {isTyping && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#a6e3a1] animate-pulse" />
                              )}
                              {unread > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-[#cba6f7] text-[#11111b] text-[10px] font-bold">
                                  {unread}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Section 2: DIRECT MESSAGES */}
                <div className="mt-1">
                  <button
                    type="button"
                    onClick={() => setIsDmsOpen((prev) => !prev)}
                    className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#a6adc8] hover:bg-[#313244]/40 cursor-pointer"
                  >
                    {isDmsOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>DIRECT MESSAGES</span>
                  </button>

                  {isDmsOpen && (
                    <div className="ml-3 border-l border-[#313244]">
                      {displayDirectMessages.map((dm) => {
                        const isSelected =
                          !isSettingsOpen &&
                          activeChat?.type === 'dm' &&
                          activeChat.id === dm.id;
                        const unread = unreadCounts[dm.id] || 0;
                        const isTyping =
                          Boolean(typingUserIds?.has(dm.id)) ||
                          Boolean(typingUserIds?.has(dm.username));

                        return (
                          <div
                            key={dm.id}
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
                            className={`w-full px-2.5 py-1 flex items-center justify-between text-[12.5px] font-vscode-code transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#313244] text-[#cdd6f4]'
                                : 'text-[#a6adc8] hover:bg-[#313244]/50 hover:text-[#cdd6f4]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {/* Clickable Avatar -> Opens Centered UserProfileModal */}
                              <div
                                className="relative flex-shrink-0"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenUserProfile?.({
                                    id: dm.id,
                                    username: dm.username,
                                    displayName: dm.displayName,
                                    avatarUrl: dm.avatarUrl,
                                    fileIcon: dm.fileIcon,
                                    status: dm.status === 'online' ? 'Online' : 'Offline',
                                    bio: dm.bio,
                                  });
                                }}
                                title={`View @${dm.username}'s profile`}
                              >
                                <DualIdentityAvatar
                                  avatarUrl={dm.avatarUrl}
                                  fileIcon={dm.fileIcon}
                                  size={20}
                                  alt={dm.username}
                                  showIndicatorDot={false}
                                />
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-[#181825] ${
                                    dm.status === 'online'
                                      ? 'bg-[#a6e3a1]'
                                      : 'bg-[#6c7086]'
                                  }`}
                                />
                              </div>

                              <span className="truncate">@{dm.username}</span>
                            </div>

                            <span className="flex items-center gap-1 flex-shrink-0">
                              {isTyping && (
                                <span className="text-[10px] text-[#a6e3a1]">...</span>
                              )}
                              {unread > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-[#cba6f7] text-[#11111b] text-[10px] font-bold">
                                  {unread}
                                </span>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Section 3: BOTS & AI */}
                <div className="mt-1">
                  <button
                    type="button"
                    onClick={() => setIsBotsOpen((prev) => !prev)}
                    className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#a6adc8] hover:bg-[#313244]/40 cursor-pointer"
                  >
                    {isBotsOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>BOTS & AI</span>
                  </button>

                  {isBotsOpen && (
                    <div className="ml-3 border-l border-[#313244]">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectChat({
                            type: 'dm',
                            id: 'devbot',
                            name: 'devbot',
                            displayName: 'DevBot',
                            fileIcon: 'bot',
                            isBot: true,
                            status: 'Online',
                            bio: 'Autonomous AI Pair Programmer & Code Assistant',
                          })
                        }
                        className={`w-full px-2.5 py-1 flex items-center justify-between text-[12.5px] font-vscode-code transition-colors cursor-pointer ${
                          !isSettingsOpen && activeChat?.id === 'devbot'
                            ? 'bg-[#313244] text-[#cdd6f4]'
                            : 'text-[#a6adc8] hover:bg-[#313244]/50 hover:text-[#cdd6f4]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Cpu className="w-3.5 h-3.5 text-[#89b4fa] flex-shrink-0" />
                          <span className="truncate">devbot.ai</span>
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-[#a6e3a1]/15 text-[#a6e3a1] text-[9px] font-bold">
                          {isBotTyping ? 'BUSY' : 'READY'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
