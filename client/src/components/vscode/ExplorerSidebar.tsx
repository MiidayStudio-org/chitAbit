import React, { useMemo, useState, useEffect } from 'react';
import { User, ActiveChat, FriendRequest, Channel, OnlineUser, LastMessage } from '../../types';
import { DualIdentityAvatar } from './DualIdentityAvatar';
import { ProfileModalUser } from './UserProfileModal';
import { DeveloperDiscoverySidebar } from './DeveloperDiscoverySidebar';
import { useSocket } from '../../context/SocketContext';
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
  MapPin,
  Users,
  Plus,
  Radio,
  BellOff,
  Archive,
  PanelLeft,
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
  isExplorerOpen?: boolean;
  onToggleExplorer?: () => void;
  onSelectChat: (chat: ActiveChat) => void;
  onCreateChannel?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenDeepSearch?: () => void;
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
  isExplorerOpen: controlledExplorerOpen,
  onToggleExplorer,
  onSelectChat,
  onOpenCommandPalette,
  onOpenDeepSearch,
  onOpenAddFriend,
  onRespondFriendRequest,
  onOpenUserProfile,
  onOpenSettings,
}) => {
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(true);
  const [isChannelsOpen, setIsChannelsOpen] = useState(true);
  const [isDmsOpen, setIsDmsOpen] = useState(true);
  const [isBotsOpen, setIsBotsOpen] = useState(true);
  const [isGroupsOpen, setIsGroupsOpen] = useState(true);
  const [isArchivedOpen, setIsArchivedOpen] = useState(false);
  const [panelMode, setPanelMode] = useState<'explorer' | 'discovery'>('explorer');
  const [internalExplorerOpen, setInternalExplorerOpen] = useState(true);
  const isExplorerPanelOpen =
    controlledExplorerOpen !== undefined ? controlledExplorerOpen : internalExplorerOpen;
  const setIsExplorerPanelOpen = (updater: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof updater === 'function' ? updater(isExplorerPanelOpen) : updater;
    if (onToggleExplorer) {
      if (next !== isExplorerPanelOpen) onToggleExplorer();
    } else {
      setInternalExplorerOpen(next);
    }
  };
  const [chatFolder, setChatFolder] = useState<string>('channels');
  const [customFolders, setCustomFolders] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('chitabit_custom_folders');
      return saved ? (JSON.parse(saved) as string[]) : ['Work'];
    } catch {
      return ['Work'];
    }
  });
  const [mutedIds, setMutedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('chitabit_muted_chats');
      return saved ? new Set(JSON.parse(saved) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });
  const [archivedIds, setArchivedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('chitabit_archived_chats');
      return saved ? new Set(JSON.parse(saved) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });
  const [chatMenu, setChatMenu] = useState<{
    x: number;
    y: number;
    id: string;
    label: string;
    chat: ActiveChat;
  } | null>(null);

  useEffect(() => {
    if (!chatMenu) return;
    const close = () => setChatMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [chatMenu]);

  const toggleMuteChat = (id: string) => {
    setMutedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem('chitabit_muted_chats', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const toggleArchiveChat = (id: string) => {
    setArchivedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem('chitabit_archived_chats', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };
  const [groups, setGroups] = useState<
    Array<{
      id: string;
      name: string;
      description: string;
      invite_code: string;
      is_broadcast: boolean;
      member_count?: number;
    }>
  >([]);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupBroadcast, setNewGroupBroadcast] = useState(false);

  useEffect(() => {
    fetch('/api/platform/groups')
      .then((r) => r.json())
      .then((d: { groups?: typeof groups }) => {
        if (d.groups) setGroups(d.groups);
      })
      .catch(() => {});
  }, []);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    try {
      const res = await fetch('/api/platform/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newGroupName.trim(),
          isBroadcast: newGroupBroadcast,
        }),
      });
      const data = (await res.json()) as { group?: (typeof groups)[number] };
      if (res.ok && data.group) {
        setGroups((prev) => [data.group!, ...prev]);
        setNewGroupName('');
        setShowCreateGroup(false);
      }
    } catch {
      // Ignore network errors
    }
  };

  const { onlineUserIds: socketOnlineIds, channelMembers } = useSocket();
  const onlineUserIds = useMemo(() => {
    const merged = new Set(socketOnlineIds);
    onlineUsers.forEach((u) => merged.add(u.id));
    return merged;
  }, [socketOnlineIds, onlineUsers]);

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

  // Direct Messages: real registered members/friends + default handles synced to live presence
  const displayDirectMessages = useMemo(() => {
    const byUsername = new Map<
      string,
      {
        id: string;
        username: string;
        displayName: string;
        status: 'online' | 'offline';
        fileIcon: string;
        avatarUrl?: string | null;
        bio?: string;
      }
    >();

    channelMembers
      .filter((m) => m.id !== currentUser?.id)
      .forEach((m) => {
        byUsername.set(m.username, {
          id: m.id,
          username: m.username,
          displayName: m.displayName || m.username,
          status: onlineUserIds.has(m.id) ? 'online' : 'offline',
          fileIcon: m.fileIcon || 'ts',
          avatarUrl: m.avatarUrl || null,
          bio: m.bio,
        });
      });

    friends.forEach((f) => {
      if (f.id === currentUser?.id) return;
      byUsername.set(f.username, {
        id: f.id,
        username: f.username,
        displayName: f.displayName || f.username,
        status: onlineUserIds.has(f.id) ? 'online' : 'offline',
        fileIcon: f.fileIcon || 'ts',
        avatarUrl: f.avatarUrl || null,
        bio: f.bio,
      });
    });

    if (byUsername.size === 0) {
      byUsername.set('syntaxcoder13', {
        id: 'syntaxcoder13',
        username: 'syntaxcoder13',
        displayName: 'syntaxcoder13',
        status: onlineUserIds.has('syntaxcoder13') ? 'online' : 'offline',
        fileIcon: 'ts',
        avatarUrl: null,
        bio: 'Full-stack TypeScript & Systems Engineer',
      });
      byUsername.set('vikrant-choudhary', {
        id: 'vikrant-choudhary',
        username: 'vikrant-choudhary',
        displayName: 'vikrant-choudhary',
        status: onlineUserIds.has('vikrant-choudhary') ? 'online' : 'offline',
        fileIcon: 'py',
        avatarUrl: null,
        bio: 'Backend & Distributed Architecture',
      });
    }

    return Array.from(byUsername.values());
  }, [channelMembers, friends, currentUser?.id, onlineUserIds]);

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
      {/* 1. FAR-LEFT ACTIVITY BAR (48px, #181818) */}
      <nav
        aria-label="Activity Bar"
        className="w-12 flex-shrink-0 bg-[#181818] border-r border-[#3c3c3c] flex flex-col items-center justify-between py-2"
      >
        <div className="flex flex-col items-center w-full gap-1">
          {/* App Brand Logo */}
          <div className="py-1.5 mb-1 flex items-center justify-center" title="chitAbit">
            <img
              src="/logo.jpg"
              alt="chitAbit"
              className="w-7 h-7 rounded-md object-cover"
            />
          </div>

          {/* Explorer (Files) */}
          <button
            type="button"
            title="Toggle Explorer Sidebar"
            onClick={() => {
              if (panelMode === 'discovery') {
                setPanelMode('explorer');
                setIsExplorerPanelOpen(true);
              } else {
                setIsExplorerPanelOpen((prev) => !prev);
              }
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
              panelMode === 'explorer' && isExplorerActive
                ? 'border-[#007acc] text-[#cccccc]'
                : 'border-transparent text-[#858585] hover:text-[#cccccc]'
            }`}
          >
            <Files className="w-5 h-5" />
          </button>

          {/* Deep Search (Search) */}
          <button
            type="button"
            title="Deep Search (Ctrl+Shift+F)"
            onClick={onOpenDeepSearch || onOpenCommandPalette}
            className="w-full h-11 flex items-center justify-center border-l-2 border-transparent text-[#858585] hover:text-[#cccccc] transition-colors cursor-pointer"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Saved Messages (Bookmark) */}
          <button
            type="button"
            title="Saved Messages"
            onClick={() => {
              setPanelMode('explorer');
              handleOpenSavedMessages();
            }}
            className={`w-full h-11 flex items-center justify-center transition-colors cursor-pointer border-l-2 ${
              isSavedMessagesActive
                ? 'border-[#007acc] text-[#007acc]'
                : 'border-transparent text-[#858585] hover:text-[#cccccc]'
            }`}
          >
            <Bookmark className="w-5 h-5" />
          </button>

          {/* Developer Discovery (MapPin) */}
          <button
            type="button"
            title="Developer Discovery (By City)"
            onClick={() => {
              setIsExplorerPanelOpen(true);
              setPanelMode((prev) => (prev === 'discovery' ? 'explorer' : 'discovery'));
            }}
            className={`w-full h-11 flex items-center justify-center transition-colors cursor-pointer border-l-2 ${
              panelMode === 'discovery'
                ? 'border-[#007acc] text-[#007acc]'
                : 'border-transparent text-[#858585] hover:text-[#cccccc]'
            }`}
          >
            <MapPin className="w-5 h-5" />
          </button>

          {/* Add Friend (UserPlus) */}
          <button
            type="button"
            title="Find / Add Friend"
            onClick={onOpenAddFriend}
            className="w-full h-11 flex items-center justify-center border-l-2 border-transparent text-[#858585] hover:text-[#cccccc] transition-colors cursor-pointer"
          >
            <UserPlus className="w-5 h-5" />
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
              className="p-1 rounded-full hover:bg-[#3c3c3c]/50 transition-colors cursor-pointer"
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
                ? 'border-[#007acc] text-[#cccccc]'
                : 'border-transparent text-[#858585] hover:text-[#cccccc]'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </nav>

      {/* 2. EXPLORER TREE SIDEBAR OR DEVELOPER DISCOVERY (240px, #252526) */}
      {isExplorerPanelOpen && (panelMode === 'discovery' ? (
        <DeveloperDiscoverySidebar
          onSelectChat={onSelectChat}
          onOpenUserProfile={(u) => onOpenUserProfile?.(u)}
        />
      ) : (
      <aside
        aria-label="Explorer Tree"
        className="w-[240px] flex-shrink-0 bg-[#252526] text-[#cccccc] border-r border-[#3c3c3c] flex flex-col h-full font-vscode-ui"
      >
        {/* Uppercase EXPLORER Header */}
        <div className="h-9 px-4 flex items-center justify-between border-b border-[#3c3c3c] flex-shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9d9d9d]">
              EXPLORER
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isConnected ? 'bg-[#89d185]' : 'bg-[#cca700]'
              }`}
              title={isConnected ? 'Socket.IO Connected' : 'Reconnecting'}
            />
          </div>

          <button
            type="button"
            onClick={() => setIsExplorerPanelOpen(false)}
            title="Close Explorer"
            className="p-1 text-[#9d9d9d] hover:text-[#cccccc] hover:bg-[#3c3c3c] rounded-sm transition-colors cursor-pointer"
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Custom Chat Folders Filter Strip */}
        <div className="px-2 py-1.5 border-b border-[#3c3c3c] flex items-center gap-1 overflow-x-auto no-scrollbar bg-[#181818]/60">
          {[
            { id: 'channels', label: 'Channels' },
            { id: 'dms', label: 'DMs' },
            { id: 'groups', label: 'Groups' },
            ...customFolders.map((cf) => ({ id: `custom:${cf}`, label: cf })),
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setChatFolder(f.id)}
              className={`px-2 py-0.5 rounded text-[10.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                chatFolder === f.id
                  ? 'bg-[#3c3c3c] text-[#007acc]'
                  : 'text-[#858585] hover:text-[#cccccc]'
              }`}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            title="Add Custom Folder"
            onClick={() => {
              const name = window.prompt('New folder name:');
              if (name && name.trim()) {
                const next = [...customFolders, name.trim().slice(0, 12)];
                setCustomFolders(next);
                try {
                  localStorage.setItem('chitabit_custom_folders', JSON.stringify(next));
                } catch {}
              }
            }}
            className="p-0.5 rounded text-[#858585] hover:text-[#007acc] cursor-pointer flex-shrink-0"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {/* Scrollable Workspace Tree */}
        <div className="flex-1 overflow-y-auto py-1">
          {/* Pending Friend Requests */}
          {incomingRequests.length > 0 && (
            <div className="mx-2 my-1.5 p-2 bg-[#181818] border border-[#3c3c3c]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#cca700] mb-1.5">
                PENDING REQUESTS ({incomingRequests.length})
              </div>
              <div className="space-y-1">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between text-[12px] font-vscode-code"
                  >
                    <span className="truncate text-[#cccccc]">
                      @{req.sender_username || 'user'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onRespondFriendRequest(req.id, 'accept')}
                        className="p-0.5 text-[#89d185] hover:bg-[#3c3c3c] cursor-pointer"
                        title="Accept"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondFriendRequest(req.id, 'decline')}
                        className="p-0.5 text-[#f48771] hover:bg-[#3c3c3c] cursor-pointer"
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
              className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#cccccc] hover:bg-[#3c3c3c]/50 cursor-pointer"
            >
              {isWorkspaceOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-[#9d9d9d]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-[#9d9d9d]" />
              )}
              <span>CHITABIT-WORKSPACE</span>
            </button>

            {isWorkspaceOpen && (
              <div className="ml-3 border-l border-[#3c3c3c]">
                {/* Section 1: CHANNELS (4) */}
                {(chatFolder === 'all' || chatFolder === 'channels') && (
                <div>
                  <button
                    type="button"
                    onClick={() => setIsChannelsOpen((prev) => !prev)}
                    className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#9d9d9d] hover:bg-[#3c3c3c]/40 cursor-pointer"
                  >
                    {isChannelsOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>CHANNELS ({displayChannels.length})</span>
                  </button>

                  {isChannelsOpen && (
                    <div className="ml-3 border-l border-[#3c3c3c]">
                      {displayChannels
                        .filter((ch) => !archivedIds.has(`channel:${ch.id}`))
                        .map((ch) => {
                        const isSelected =
                          !isSettingsOpen &&
                          activeChat?.type === 'channel' &&
                          activeChat.id === ch.id;
                        const unread = unreadCounts[ch.id] || 0;
                        const isTyping = Boolean(typingChannelIds?.has(ch.id));
                        const isMuted = mutedIds.has(`channel:${ch.id}`);

                        return (
                          <button
                            key={ch.id}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setChatMenu({
                                x: e.clientX,
                                y: e.clientY,
                                id: `channel:${ch.id}`,
                                label: `#${ch.name}.chat`,
                                chat: {
                                  type: 'channel',
                                  id: ch.id,
                                  name: ch.name,
                                  displayName: `#${ch.name}`,
                                  description: ch.description || undefined,
                                  fileIcon: 'ts',
                                },
                              });
                            }}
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
                                ? 'bg-[#3c3c3c] text-[#cccccc]'
                                : 'text-[#9d9d9d] hover:bg-[#3c3c3c]/50 hover:text-[#cccccc]'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <Hash
                                className={`w-3.5 h-3.5 flex-shrink-0 ${
                                  isSelected ? 'text-[#007acc]' : 'text-[#858585]'
                                }`}
                              />
                              <span className="truncate">{ch.name}.chat</span>
                            </span>

                            <span className="flex items-center gap-1 flex-shrink-0">
                              {isMuted && (
                                <BellOff className="w-3 h-3 text-[#858585]" />
                              )}
                              {isTyping && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#89d185] animate-pulse" />
                              )}
                              {unread > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-[#007acc] text-white text-[10px] font-bold">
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
                )}

                {/* Section 2: DIRECT MESSAGES */}
                {(chatFolder === 'all' || chatFolder === 'dms') && (
                <div className="mt-1">
                  <button
                    type="button"
                    onClick={() => setIsDmsOpen((prev) => !prev)}
                    className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#9d9d9d] hover:bg-[#3c3c3c]/40 cursor-pointer"
                  >
                    {isDmsOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>DIRECT MESSAGES</span>
                  </button>

                  {isDmsOpen && (
                    <div className="ml-3 border-l border-[#3c3c3c]">
                      {displayDirectMessages
                        .filter((dm) => !archivedIds.has(`dm:${dm.id}`))
                        .map((dm) => {
                        const isSelected =
                          !isSettingsOpen &&
                          activeChat?.type === 'dm' &&
                          activeChat.id === dm.id;
                        const unread = unreadCounts[dm.id] || 0;
                        const isTyping =
                          Boolean(typingUserIds?.has(dm.id)) ||
                          Boolean(typingUserIds?.has(dm.username));
                        const isMuted = mutedIds.has(`dm:${dm.id}`);

                        return (
                          <div
                            key={dm.id}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setChatMenu({
                                x: e.clientX,
                                y: e.clientY,
                                id: `dm:${dm.id}`,
                                label: `@${dm.username}`,
                                chat: {
                                  type: 'dm',
                                  id: dm.id,
                                  name: dm.username,
                                  displayName: `@${dm.username}`,
                                  fileIcon: dm.fileIcon,
                                  avatarUrl: dm.avatarUrl,
                                },
                              });
                            }}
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
                                ? 'bg-[#3c3c3c] text-[#cccccc]'
                                : 'text-[#9d9d9d] hover:bg-[#3c3c3c]/50 hover:text-[#cccccc]'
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
                                  className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-[#252526] ${
                                    dm.status === 'online'
                                      ? 'bg-[#89d185]'
                                      : 'bg-[#858585]'
                                  }`}
                                />
                              </div>

                              <span className="truncate">@{dm.username}</span>
                            </div>

                            <span className="flex items-center gap-1 flex-shrink-0">
                              {isMuted && (
                                <BellOff className="w-3 h-3 text-[#858585]" />
                              )}
                              {isTyping && (
                                <span className="text-[10px] text-[#89d185]">...</span>
                              )}
                              {unread > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-[#007acc] text-white text-[10px] font-bold">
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
                )}

                {/* Section 2b: GROUPS & BROADCAST CHANNELS */}
                {(chatFolder === 'all' || chatFolder === 'groups') && (
                  <div className="mt-1">
                    <div className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#9d9d9d] hover:bg-[#3c3c3c]/40">
                      <button
                        type="button"
                        onClick={() => setIsGroupsOpen((prev) => !prev)}
                        className="flex items-center gap-1 cursor-pointer flex-1 text-left"
                      >
                        {isGroupsOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                        <span>GROUPS ({groups.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCreateGroup((prev) => !prev)}
                        title="Create Group (up to 100) or Broadcast Channel"
                        className="p-0.5 hover:text-[#007acc] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {showCreateGroup && (
                      <form onSubmit={(e) => void handleCreateGroup(e)} className="mx-2 my-1 p-2 bg-[#181818] border border-[#3c3c3c] space-y-1.5">
                        <input
                          type="text"
                          value={newGroupName}
                          onChange={(e) => setNewGroupName(e.target.value)}
                          placeholder="Group / Broadcast name..."
                          className="w-full bg-[#252526] border border-[#3c3c3c] px-2 py-1 text-[11px] text-[#cccccc] outline-none focus:border-[#007acc]"
                        />
                        <label className="flex items-center gap-1.5 text-[10px] text-[#9d9d9d] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newGroupBroadcast}
                            onChange={(e) => setNewGroupBroadcast(e.target.checked)}
                            className="accent-[#007acc]"
                          />
                          <span>One-way Broadcast Channel</span>
                        </label>
                        <button
                          type="submit"
                          className="w-full py-1 bg-[#007acc] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Create
                        </button>
                      </form>
                    )}

                    {isGroupsOpen && (
                      <div className="ml-3 border-l border-[#3c3c3c]">
                        {groups.length === 0 ? (
                          <div className="px-2.5 py-1 text-[11px] text-[#858585] italic">
                            No groups yet (+ to create)
                          </div>
                        ) : (
                          groups.map((grp) => {
                            const isSelected = !isSettingsOpen && activeChat?.id === grp.id;
                            return (
                              <button
                                key={grp.id}
                                type="button"
                                onClick={() =>
                                  onSelectChat({
                                    type: 'channel',
                                    id: grp.id,
                                    name: grp.name,
                                    displayName: grp.name,
                                    description: `${grp.is_broadcast ? 'Broadcast Channel' : 'Group (max 100)'} • Invite: ${grp.invite_code}`,
                                    fileIcon: grp.is_broadcast ? 'md' : 'ts',
                                  })
                                }
                                className={`w-full px-2.5 py-1 flex items-center justify-between text-[12.5px] font-vscode-code cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#3c3c3c] text-[#cccccc]'
                                    : 'text-[#9d9d9d] hover:bg-[#3c3c3c]/50 hover:text-[#cccccc]'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 truncate">
                                  {grp.is_broadcast ? (
                                    <Radio className="w-3.5 h-3.5 text-[#cca700] flex-shrink-0" />
                                  ) : (
                                    <Users className="w-3.5 h-3.5 text-[#3794ff] flex-shrink-0" />
                                  )}
                                  <span className="truncate">{grp.name}</span>
                                </span>
                                <span className="text-[10px] text-[#858585]">
                                  {grp.member_count || 1}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Section 3: BOTS & AI */}
                <div className="mt-1">
                  <button
                    type="button"
                    onClick={() => setIsBotsOpen((prev) => !prev)}
                    className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#9d9d9d] hover:bg-[#3c3c3c]/40 cursor-pointer"
                  >
                    {isBotsOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>BOTS & AI</span>
                  </button>

                  {isBotsOpen && (
                    <div className="ml-3 border-l border-[#3c3c3c]">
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
                            ? 'bg-[#3c3c3c] text-[#cccccc]'
                            : 'text-[#9d9d9d] hover:bg-[#3c3c3c]/50 hover:text-[#cccccc]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Cpu className="w-3.5 h-3.5 text-[#3794ff] flex-shrink-0" />
                          <span className="truncate">devbot.ai</span>
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-[#89d185]/15 text-[#89d185] text-[9px] font-bold">
                          {isBotTyping ? 'BUSY' : 'READY'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* COLLAPSIBLE ARCHIVED FOLDER */}
                {archivedIds.size > 0 && (
                  <div className="mt-1">
                    <button
                      type="button"
                      onClick={() => setIsArchivedOpen((prev) => !prev)}
                      className="w-full px-2 py-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#858585] hover:text-[#cccccc] cursor-pointer"
                    >
                      {isArchivedOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <Archive className="w-3 h-3 mr-0.5" />
                      <span>ARCHIVED ({archivedIds.size})</span>
                    </button>
                    {isArchivedOpen && (
                      <div className="ml-3 border-l border-[#3c3c3c] space-y-0.5">
                        {Array.from(archivedIds).map((archId) => (
                          <div
                            key={`arch-${archId}`}
                            className="px-2.5 py-1 flex items-center justify-between text-[12px] font-vscode-code text-[#858585] hover:text-[#cccccc]"
                          >
                            <span className="truncate">{archId}</span>
                            <button
                              type="button"
                              onClick={() => toggleArchiveChat(archId)}
                              className="text-[10px] text-[#3794ff] hover:underline cursor-pointer"
                            >
                              Restore
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right-click Chat Context Menu (Mute / Archive) */}
        {chatMenu && (
          <div
            style={{ top: chatMenu.y, left: chatMenu.x }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 w-44 rounded-lg bg-[#252526] border border-[#3c3c3c] shadow-2xl py-1 text-xs text-[#cccccc]"
          >
            <div className="px-3 py-1 text-[10px] font-vscode-code text-[#858585] truncate border-b border-[#3c3c3c]">
              {chatMenu.label}
            </div>
            <button
              type="button"
              onClick={() => {
                toggleMuteChat(chatMenu.id);
                setChatMenu(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c] flex items-center gap-2 cursor-pointer"
            >
              <BellOff className="w-3.5 h-3.5 text-[#cca700]" />
              <span>{mutedIds.has(chatMenu.id) ? 'Unmute Notifications' : 'Mute Notifications'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                toggleArchiveChat(chatMenu.id);
                setChatMenu(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c] flex items-center gap-2 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-[#3794ff]" />
              <span>{archivedIds.has(chatMenu.id) ? 'Unarchive Chat' : 'Archive Chat'}</span>
            </button>
          </div>
        )}
      </aside>
      ))}
    </div>
  );
};
