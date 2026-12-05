import { useMessagePolling } from './utils/useMessagePolling';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './context/AuthContext';
import { socketEnabled, useSocket } from './context/SocketContext';
import { User, Message, LastMessage, ActiveChat, NavigationTab, FriendRequest, OpenTab, LiveDraft, Channel } from './types';
import { CreateChannelModal } from './components/modals/CreateChannelModal';
import { channelToChat } from './utils/chatUtils';
import { ExplorerSidebar } from './components/vscode/ExplorerSidebar';
import { EditorMessageFeed, WallpaperMode, ChannelReader } from './components/vscode/EditorMessageFeed';
import { DualIdentityAvatar } from './components/vscode/DualIdentityAvatar';
import { EditorInputBar } from './components/vscode/EditorInputBar';
import { CommandPalette } from './components/vscode/CommandPalette';
import { SettingsEditor } from './components/vscode/SettingsEditor';
import { AddFriendDialog } from './components/vscode/AddFriendDialog';
import { EditMessageModal } from './components/chat/EditMessageModal';
import { LoginModal } from './components/modals/LoginModal';
import { DevBotComingSoon } from './components/vscode/DevBotComingSoon';
import { InviteToast } from './components/vscode/InviteToast';
import { UserProfileModal, ProfileModalUser } from './components/vscode/UserProfileModal';
import { WebRTCCallPane, ActiveCallState } from './components/vscode/WebRTCCallPane';
import { DeleteMessageModal } from './components/vscode/DeleteMessageModal';
import { ForwardMessageModal } from './components/vscode/ForwardMessageModal';
import { PollCreatorModal, PollCreatePayload } from './components/vscode/PollCreatorModal';
import { MediaLightboxModal, MediaLightboxItem } from './components/vscode/MediaLightboxModal';
import { DeepSearchModal, DeepSearchResult } from './components/vscode/DeepSearchModal';
import {
  getOrCreateIdentityKeyPair,
  deriveSharedSecretKey,
  encryptSecretText,
} from './utils/secretCrypto';
import {
  AlertCircle,
  Loader2,
  X,
  Hash,
  Pin,
  PanelRight,
  Menu,
  Search,
  Cpu,
  Code2,
  File,
  Link2,
  Grid,
  ChevronRight,
  Phone,
  Video,
  Radio,
  Lock,
  Shield,
  PanelLeft,
} from 'lucide-react';
import { applyTheme } from './utils/themeRegistry';
import {
  playIncomingChime,
  playMentionChime,
  sendDesktopNotification,
  requestNotificationPermission,
} from './utils/notifications';

const DEFAULT_TABS: OpenTab[] = [
  {
    id: 'general',
    name: 'general',
    displayName: 'general',
    type: 'channel',
    fileIcon: 'folder',
  },
];

type SendResult = { success: true; message: Message } | { success: true; cleared: true } | { success: false };
type UpdateMessages = React.Dispatch<React.SetStateAction<Message[]>>;
type SendAttachment = { url: string; type: string; name: string; size: number };

function mergeDeliveredMessage(messages: Message[], delivered: Message, localTempId?: string): Message[] {
  const pending = localTempId ? messages.findIndex((message) => message.id === localTempId) : -1;
  if (messages.some((message) => message.id === delivered.id)) {
    return pending < 0 ? messages : messages.filter((message) => message.id !== localTempId);
  }
  if (pending < 0) return [...messages, delivered];
  return messages.map((message, index) => index === pending ? delivered : message);
}

function preservePendingMessages(history: Message[], previous: Message[], chat: ActiveChat, userId: string) {
  return [...history, ...previous.filter((message) =>
    (message.status === 'pending' || message.status === 'failed') && message.sender_id === userId &&
    (chat.type === 'channel' ? message.channel_id === chat.id : message.dm_recipient_id === chat.id)
  )];
}

export const App: React.FC = () => {
  const { user, isLoading: isAuthLoading, logout, updateProfile } = useAuth();
  const { socket, isConnected, onlineUsers, onlineUserIds, channelMembers } = useSocket();

  // Navigation & Theme State
  const [navTab, setNavTab] = useState<NavigationTab>('explorer');
  const [isSidebarVisible, setIsSidebarVisible] = useState<boolean>(true);
  const [isExplorerOpen, setIsExplorerOpen] = useState<boolean>(true);
  const [colorTheme, setColorTheme] = useState<string>(() => {
    return localStorage.getItem('chitabit_theme') || 'dark-plus';
  });
  const [customAccentColor, setCustomAccentColor] = useState<string | null>(() => {
    return localStorage.getItem('chitabit_accent') || null;
  });
  const [isLightMode, setIsLightMode] = useState<boolean>(false);

  // Editor Tabs State
  const [openTabs, setOpenTabs] = useState<OpenTab[]>(DEFAULT_TABS);
  const [activeTabId, setActiveTabId] = useState<string | null>('general');
  // Latest open tab id, readable inside callbacks without re-creating them
  const activeTabIdRef = React.useRef<string | null>(activeTabId);
  activeTabIdRef.current = activeTabId;

  // Friends & Social Data
  const [friends, setFriends] = useState<User[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [channels, setChannels] = useState<Channel[]>([]);
  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
  const [lastMessages, setLastMessages] = useState<Record<string, LastMessage>>({});

  // Telegram-style Right Info Drawer, Search-in-chat, Wallpaper & Pinned Filter State
  const [isRightDrawerOpen, setIsRightDrawerOpen] = useState<boolean>(false);
  const [showPinnedOnly, setShowPinnedOnly] = useState<boolean>(false);
  const [isChatSearchOpen, setIsChatSearchOpen] = useState<boolean>(false);
  const [chatSearchQuery, setChatSearchQuery] = useState<string>('');
  const [wallpaperMode, setWallpaperMode] = useState<WallpaperMode>(() => {
    const saved = localStorage.getItem('chitabit_wallpaper') as WallpaperMode | null;
    return saved || 'dots';
  });
  const [infoDrawerTab, setInfoDrawerTab] = useState<'snippets' | 'files' | 'links'>('snippets');
  const [pinnedByChat, setPinnedByChat] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem('chitabit_pinned_by_chat');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Split Editor State
  const [splitTabId, setSplitTabId] = useState<string | null>(null);
  const [splitMessages, setSplitMessages] = useState<Message[]>([]);
  const [splitHasMoreOlderMessages, setSplitHasMoreOlderMessages] = useState<boolean>(false);
  const [splitReplyingTo, setSplitReplyingTo] = useState<Message | null>(null);

  // Chat Feed State
  const [messages, setMessages] = useState<Message[]>([]);
  const [channelReaders, setChannelReaders] = useState<ChannelReader[]>([]);
  const [hasMoreOlderMessages, setHasMoreOlderMessages] = useState(false);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [isBotTyping, setIsBotTyping] = useState<boolean>(false);
  const [liveDrafts, setLiveDrafts] = useState<LiveDraft[]>([]);
  const [rateLimitNotice, setRateLimitNotice] = useState<string | null>(null);

  // Modals
  const [isAddFriendOpen, setIsAddFriendOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [editingMessage, setEditingMessage] = useState<{ id: string; content: string } | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [highlightMessageId, setHighlightMessageId] = useState<string | null>(null);
  const [profileModalUser, setProfileModalUser] = useState<ProfileModalUser | null>(null);

  // WebRTC Calls & Live Streams
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [incomingCall, setIncomingCall] = useState<{
    roomId: string;
    fromUserId: string;
    fromUsername: string;
    mode: 'audio' | 'video' | 'stream';
  } | null>(null);

  // Secret Chat E2EE & Self-Destruct Timer
  const [isSecretMode, setIsSecretMode] = useState(false);
  const [selfDestructSec, setSelfDestructSec] = useState<number>(0);

  // Delete for me (local hidden message IDs)
  const [hiddenMessageIds, setHiddenMessageIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('chitabit_hidden_messages');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  // App Lock Passcode Gate
  const [isAppUnlocked, setIsAppUnlocked] = useState<boolean>(() => {
    try {
      return !localStorage.getItem('chitabit_app_lock_passcode');
    } catch {
      return true;
    }
  });
  const [appLockInput, setAppLockInput] = useState('');
  const [appLockError, setAppLockError] = useState('');

  // Telegram Engine Modals & Controls
  const [deleteModalMsg, setDeleteModalMsg] = useState<Message | null>(null);
  const [forwardModalMsg, setForwardModalMsg] = useState<Message | null>(null);
  const [isPollCreatorOpen, setIsPollCreatorOpen] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<MediaLightboxItem | null>(null);
  const [isDeepSearchOpen, setIsDeepSearchOpen] = useState(false);
  const [pinnedCycleIndex, setPinnedCycleIndex] = useState(0);
  const [reminderToast, setReminderToast] = useState<{ id: string; content: string } | null>(null);
  const [isWindowBlurred, setIsWindowBlurred] = useState(false);

  // Ctrl+Shift+F shortcut for Deep Search & blur-on-unfocus for Secret Chats
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setIsDeepSearchOpen((prev) => !prev);
      }
    };
    const onBlur = () => setIsWindowBlurred(true);
    const onFocus = () => setIsWindowBlurred(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const handleOpenUserProfile = useCallback((targetUser: ProfileModalUser) => {
    setProfileModalUser(targetUser);
  }, []);

  // Request desktop notification permission on mount
  useEffect(() => {
    if (user) {
      requestNotificationPermission().catch(() => {});
    }
  }, [user]);

  // Sync user profile theme preferences
  useEffect(() => {
    if (user?.colorTheme && user.colorTheme !== colorTheme) {
      setColorTheme(user.colorTheme);
    }
    if (user?.customAccentColor !== undefined && user.customAccentColor !== customAccentColor) {
      setCustomAccentColor(user.customAccentColor);
    }
  }, [user?.colorTheme, user?.customAccentColor]);

  // Sync Theme with DOM CSS variables and localStorage
  useEffect(() => {
    const themeDef = applyTheme(colorTheme, customAccentColor);
    localStorage.setItem('chitabit_theme', themeDef.id);
    if (customAccentColor) {
      localStorage.setItem('chitabit_accent', customAccentColor);
    } else {
      localStorage.removeItem('chitabit_accent');
    }
    setIsLightMode(themeDef.type === 'light');
  }, [colorTheme, customAccentColor]);

  const handleSelectTheme = useCallback(
    (themeId: string) => {
      setColorTheme(themeId);
      const themeDef = applyTheme(themeId, customAccentColor);
      localStorage.setItem('chitabit_theme', themeDef.id);
      setIsLightMode(themeDef.type === 'light');
      if (user) {
        updateProfile({ colorTheme: themeDef.id });
      }
    },
    [customAccentColor, user, updateProfile]
  );

  const handlePreviewTheme = useCallback(
    (themeId: string) => {
      applyTheme(themeId, customAccentColor);
    },
    [customAccentColor]
  );

  const handleCancelPreviewTheme = useCallback(() => {
    applyTheme(colorTheme, customAccentColor);
  }, [colorTheme, customAccentColor]);

  const handleSetCustomAccent = useCallback(
    (color: string | null) => {
      setCustomAccentColor(color);
      applyTheme(colorTheme, color);
      if (color) {
        localStorage.setItem('chitabit_accent', color);
      } else {
        localStorage.removeItem('chitabit_accent');
      }
      if (user) {
        updateProfile({ customAccentColor: color });
      }
    },
    [colorTheme, user, updateProfile]
  );

  const toggleTheme = useCallback(() => {
    const nextTheme = colorTheme === 'light-plus' ? 'dark-plus' : 'light-plus';
    handleSelectTheme(nextTheme);
  }, [colorTheme, handleSelectTheme]);

  // Compute Active Chat from activeTabId
  const activeTab = useMemo(() => {
    return openTabs.find((t) => t.id === activeTabId) || null;
  }, [openTabs, activeTabId]);

  const activeChat: ActiveChat | null = useMemo(() => {
    if (!activeTab || activeTab.type === 'settings') return null;
    return {
      type: activeTab.type,
      id: activeTab.id,
      name: activeTab.name,
      displayName: activeTab.displayName,
      fileIcon: activeTab.fileIcon,
      isBot: activeTab.isBot,
    };
  }, [activeTab]);

  // Compute Split Chat from splitTabId
  const splitTab = useMemo(() => {
    return openTabs.find((t) => t.id === splitTabId) || null;
  }, [openTabs, splitTabId]);

  const splitChat: ActiveChat | null = useMemo(() => {
    if (!splitTab || splitTab.type === 'settings') return null;
    return {
      type: splitTab.type,
      id: splitTab.id,
      name: splitTab.name,
      displayName: splitTab.displayName,
      fileIcon: splitTab.fileIcon,
      isBot: splitTab.isBot,
    };
  }, [splitTab]);

  // Total unreads
  const totalUnreads = useMemo(() => {
    return Object.values(unreadCounts).reduce((acc, count) => acc + count, 0);
  }, [unreadCounts]);

  // Fetch real friends from database
  const fetchFriends = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/friends?userId=${user.id}`);
      const data = await res.json();
      if (data.friends) setFriends(data.friends);
    } catch (err) {
      console.error('Failed to load friends:', err);
    }
  }, [user]);

  // Fetch pending friend requests
  const fetchFriendRequests = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/friends/requests?userId=${user.id}`);
      const data = await res.json();
      if (data.incoming) setFriendRequests(data.incoming);
    } catch (err) {
      console.error('Failed to load friend requests:', err);
    }
  }, [user]);

  // Fetch all channels
  const generalChannel = channels.find((channel) => channel.name.toLowerCase() === 'general');
  const generalChat = generalChannel ? channelToChat(generalChannel) : DEFAULT_TABS[0] as ActiveChat;

  const fetchChannels = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/channels');
      const data = await res.json();
      const fetchedChannels = Array.isArray(data) ? data : data.channels;
      if (Array.isArray(fetchedChannels)) {
        setChannels(fetchedChannels);
        const general = fetchedChannels.find((channel: Channel) => channel.name.toLowerCase() === 'general');
        if (general && general.id !== 'general') {
          setOpenTabs((previous) => previous.map((tab) => tab.id === 'general' ? { ...tab, id: general.id } : tab));
          setActiveTabId((previous) => previous === 'general' ? general.id : previous);
        }
      }
    } catch (err) {
      console.error('Failed to load channels:', err);
    }
  }, [user]);

  // Unread counts are stored on the server, so badges survive a refresh.
  // The chat that is open right now is never shown as unread.
  const fetchUnreadCounts = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/messages/unread');
      const data = await res.json();
      if (data.unreadCounts) {
        const counts: Record<string, number> = { ...data.unreadCounts };
        if (activeTabIdRef.current) delete counts[activeTabIdRef.current];
        setUnreadCounts(counts);
      }
    } catch (err) {
      console.error('Failed to load unread counts:', err);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchFriends();
      fetchFriendRequests();
      fetchChannels();
      fetchUnreadCounts();
    }
  }, [user, fetchFriends, fetchFriendRequests, fetchChannels, fetchUnreadCounts]);

  // After a reconnect we may have missed messages: resync channels, badges, and catchup active chat messages
  useEffect(() => {
    if (!socket) return;
    const resync = async () => {
      fetchChannels();
      fetchUnreadCounts();

      if (activeChat && messages.length > 0) {
        const lastTimestamp = messages.reduce((latest, message) =>
          message.status === 'pending' || message.status === 'failed' ? latest : Math.max(latest, message.created_at),
        0);
        try {
          let url = `/api/messages/sync?since=${lastTimestamp}`;
          if (activeChat.type === 'channel') {
            url += `&channelId=${activeChat.id}`;
          } else {
            url += `&dmUserId=${activeChat.id}`;
          }
          const res = await fetch(url);
          const data = await res.json();
          if (Array.isArray(data.messages) && data.messages.length > 0) {
            setMessages((prev) => {
              const existingIds = new Set(prev.map((m) => m.id));
              const newMsgs = data.messages.filter((m: Message) => !existingIds.has(m.id));
              return [...prev, ...newMsgs];
            });
          }
        } catch (err) {
          console.error('Catchup sync error:', err);
        }
      }
    };
    socket.on('connect', resync);
    return () => {
      socket.off('connect', resync);
    };
  }, [socket, activeChat, messages, fetchChannels, fetchUnreadCounts]);

  // Create a channel on the server, then open it
  const handleCreateChannel = useCallback(
    async (name: string, description: string): Promise<{ success: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/channels', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, description }),
        });
        const data = await res.json();
        if (!res.ok) return { success: false, error: data.error || 'Failed to create channel' };

        const channel: Channel = data.channel;
        setChannels((prev) => (prev.some((c) => c.id === channel.id) ? prev : [...prev, channel]));
        handleSelectChat(channelToChat(channel));
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Network error' };
      }
    },
    // handleSelectChat is declared below; it is only called later, when the user submits
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Tab management handlers: switch active conversation without indefinitely spawning new tabs
  const handleSelectChat = useCallback((chat: ActiveChat) => {
    setOpenTabs((prev) => {
      const exists = prev.find((t) => t.id === chat.id);
      if (exists) return prev;

      const newTab: OpenTab = {
        id: chat.id,
        name: chat.name,
        displayName: chat.displayName || chat.name,
        type: chat.type,
        fileIcon: chat.fileIcon,
        isBot: chat.isBot,
      };

      // Retain up to 6 open tabs in the VS Code editor tab bar
      return [...prev.slice(-5), newTab];
    });
    setActiveTabId(chat.id);
  }, []);

  const handleJumpToMessage = useCallback(
    (chat: ActiveChat, messageId: string) => {
      handleSelectChat(chat);
      setHighlightMessageId(messageId);
      setTimeout(() => {
        setHighlightMessageId(null);
      }, 4000);
    },
    [handleSelectChat]
  );

  const handleMessageUser = useCallback(
    (userId: string, username: string) => {
      handleSelectChat({
        type: 'dm',
        id: userId,
        name: username,
        displayName: `@${username}`,
        fileIcon: 'ts',
      });
    },
    [handleSelectChat]
  );

  const handleOpenSettingsTab = useCallback(() => {
    setOpenTabs((prev) => {
      const exists = prev.find((t) => t.id === 'settings');
      if (exists) return prev;
      const settingsTab: OpenTab = {
        id: 'settings',
        name: 'settings',
        displayName: 'Settings',
        type: 'settings',
        fileIcon: 'json',
      };
      return [...prev, settingsTab];
    });
    setActiveTabId('settings');
  }, []);

  const handleCloseTab = useCallback((tabId: string) => {
    if (tabId === splitTabId) {
      setSplitTabId(null);
    }
    setOpenTabs((prev) => {
      const index = prev.findIndex((t) => t.id === tabId);
      if (index === -1) return prev;
      const nextTabs = prev.filter((t) => t.id !== tabId);

      // If closing active tab, switch to adjacent tab
      if (activeTabId === tabId) {
        if (nextTabs.length > 0) {
          const nextActive = nextTabs[Math.max(0, index - 1)];
          setActiveTabId(nextActive.id);
        } else {
          setActiveTabId(null);
        }
      }
      return nextTabs;
    });
  }, [activeTabId, splitTabId]);

  const handleToggleSplit = useCallback(() => {
    setSplitTabId((prev) => {
      if (prev) return null;
      const otherTab = openTabs.find((t) => t.id !== activeTabId && t.type !== 'settings');
      if (otherTab) return otherTab.id;
      return activeTabId === 'devbot' ? 'general' : 'devbot';
    });
  }, [openTabs, activeTabId]);

  const handleOpenSplitWithChat = useCallback((chat: ActiveChat) => {
    setOpenTabs((prev) => {
      const exists = prev.find((t) => t.id === chat.id);
      if (exists) return prev;
      return [
        ...prev,
        {
          id: chat.id,
          name: chat.name,
          displayName: chat.displayName || chat.name,
          type: chat.type,
          fileIcon: chat.fileIcon,
          isBot: chat.isBot,
        },
      ];
    });
    setSplitTabId(chat.id);
  }, []);

  const handleNextTab = useCallback(() => {
    setOpenTabs((prev) => {
      if (prev.length <= 1) return prev;
      const currentIndex = prev.findIndex((t) => t.id === activeTabId);
      const nextIndex = (currentIndex + 1) % prev.length;
      setActiveTabId(prev[nextIndex].id);
      return prev;
    });
  }, [activeTabId]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. Toggle Side Bar: Ctrl+B
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setIsSidebarVisible((prev) => !prev);
        return;
      }

      // 1b. Search: Ctrl+Shift+F or Ctrl+K
      if ((e.ctrlKey || e.metaKey) && ((e.shiftKey && e.key.toLowerCase() === 'f') || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
        return;
      }

      // 2. Toggle Optional Right Drawer (DevBot / Thread): Ctrl+J
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setIsRightDrawerOpen((prev) => !prev);
        return;
      }

      // 3. Split Editor: Ctrl+\
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        handleToggleSplit();
        return;
      }

      // 4. Close Active Tab: Ctrl+W
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        if (activeTabId) {
          handleCloseTab(activeTabId);
        }
        return;
      }

      // 3. Next Tab: Ctrl+Tab
      if (e.ctrlKey && e.key === 'Tab') {
        e.preventDefault();
        handleNextTab();
        return;
      }

      // 4. Command Palette: Ctrl+Shift+P, Ctrl+P, Ctrl+K
      if (
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      // 5. Esc closes modal or palette
      if (e.key === 'Escape') {
        if (isCommandPaletteOpen) setIsCommandPaletteOpen(false);
        if (isAddFriendOpen) setIsAddFriendOpen(false);
        if (replyingTo) setReplyingTo(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTabId, handleCloseTab, handleNextTab, isCommandPaletteOpen, isAddFriendOpen, replyingTo]);

  // Fetch messages when activeChat changes
  const fetchMessages = useCallback(async () => {
    if (!user || !activeChat || activeChat.id === 'devbot') {
      setMessages([]);
      return;
    }

    try {
      if (activeChat.type === 'channel') {
        const res = await fetch(`/api/channels/${activeChat.id}/messages?limit=40`);
        const data = await res.json();
        const msgList = Array.isArray(data) ? data : (data.messages || []);
        setMessages((previous) => preservePendingMessages(msgList, previous, activeChat, user.id));
        setHasMoreOlderMessages(msgList.length >= 40);
        setUnreadCounts((prev) => ({ ...prev, [activeChat.id]: 0 }));

        if (msgList.length > 0) {
          const latest = msgList[msgList.length - 1];
          setLastMessages((prev) => ({
            ...prev,
            [`channel_${activeChat.id}`]: {
              content: latest.content,
              timestamp: latest.created_at,
              senderId: latest.sender_id,
              senderUsername: latest.sender_username,
            },
          }));
        }
      } else if (activeChat.type === 'dm') {
        const res = await fetch(`/api/messages/dm/${user.id}/${activeChat.id}?limit=40`);
        const data = await res.json();
        const msgList = Array.isArray(data) ? data : (data.messages || []);
        setMessages((previous) => preservePendingMessages(msgList, previous, activeChat, user.id));
        setHasMoreOlderMessages(msgList.length >= 40);
        setUnreadCounts((prev) => ({ ...prev, [activeChat.id]: 0 }));

        if (msgList.length > 0) {
          const latest = msgList[msgList.length - 1];
          setLastMessages((prev) => ({
            ...prev,
            [`dm_${activeChat.id}`]: {
              content: latest.content,
              timestamp: latest.created_at,
              senderId: latest.sender_id,
              senderUsername: latest.sender_username,
            },
          }));
        }

        // Mark this DM as read on the server (DevBot too, so its unread badge clears)
        if (socket) {
          socket.emit('message:read', {
            dmSenderId: activeChat.id,
            currentUserId: user.id,
          });
        }
      }
    } catch (err) {
      console.error('Failed to load messages:', err);
    }
  }, [user, activeChat, socket]);

  useEffect(() => {
    if (!socketEnabled) return;
    fetchMessages();
    // In Edge/Serverless environments (Cloudflare Workers) where Socket.IO daemon
    // is offline, poll every 3.5s so messages update in real time
    if (!socket?.connected) {
      const interval = setInterval(() => {
        fetchMessages();
      }, 3500);
      return () => clearInterval(interval);
    }
  }, [fetchMessages, socket?.connected]);

  // Fetch messages when splitChat changes
  const fetchSplitMessages = useCallback(async () => {
    if (!user || !splitChat || splitChat.id === 'devbot') {
      setSplitMessages([]);
      return;
    }

    try {
      if (splitChat.type === 'channel') {
        const res = await fetch(`/api/channels/${splitChat.id}/messages?limit=40`);
        const data = await res.json();
        const msgList = data.messages || [];
        setSplitMessages((previous) => preservePendingMessages(msgList, previous, splitChat, user.id));
        setSplitHasMoreOlderMessages(msgList.length >= 40);
        setUnreadCounts((prev) => ({ ...prev, [splitChat.id]: 0 }));
      } else if (splitChat.type === 'dm') {
        const res = await fetch(`/api/messages/dm/${user.id}/${splitChat.id}?limit=40`);
        const data = await res.json();
        const msgList = data.messages || [];
        setSplitMessages((previous) => preservePendingMessages(msgList, previous, splitChat, user.id));
        setSplitHasMoreOlderMessages(msgList.length >= 40);
        setUnreadCounts((prev) => ({ ...prev, [splitChat.id]: 0 }));
      }
    } catch (err) {
      console.error('Failed to load split messages:', err);
    }
  }, [user, splitChat]);

  useEffect(() => {
    if (!socketEnabled) return;
    fetchSplitMessages();
  }, [fetchSplitMessages]);

  const primaryPollingChat = !socketEnabled && user && activeChat?.id !== 'devbot' ? activeChat : null;
  const splitPollingChat = !socketEnabled && user && splitChat?.id !== 'devbot' ? splitChat : null;

  const applyPolledPage = useCallback((
    chat: ActiveChat, userId: string, update: UpdateMessages,
    setHasOlder: React.Dispatch<React.SetStateAction<boolean>>, page: Message[], initial: boolean,
  ) => {
    update((previous) => initial
      ? preservePendingMessages(page, previous, chat, userId)
      : page.reduce<Message[]>((merged, message) => mergeDeliveredMessage(merged, message), previous));
    if (initial) {
      setHasOlder(page.length >= 40);
      setUnreadCounts((previous) => ({ ...previous, [chat.id]: 0 }));
    }
    const latest = page.at(-1);
    if (latest) {
      setLastMessages((previous) => ({
        ...previous,
        [`${chat.type}_${chat.id}`]: {
          content: latest.content,
          timestamp: latest.created_at,
          senderId: latest.sender_id,
          senderUsername: latest.sender_username,
        },
      }));
    }
  }, []);

  const applyPrimaryPage = useCallback((page: Message[], initial: boolean) => {
    if (user && primaryPollingChat) {
      applyPolledPage(primaryPollingChat, user.id, setMessages, setHasMoreOlderMessages, page, initial);
    }
  }, [applyPolledPage, primaryPollingChat, user]);
  const applySplitPage = useCallback((page: Message[], initial: boolean) => {
    if (user && splitPollingChat) {
      applyPolledPage(splitPollingChat, user.id, setSplitMessages, setSplitHasMoreOlderMessages, page, initial);
    }
  }, [applyPolledPage, splitPollingChat, user]);
  const pollPath = (chat: ActiveChat | null) => chat && user
    ? chat.type === 'channel' ? `/api/channels/${chat.id}/messages` : `/api/messages/dm/${user.id}/${chat.id}`
    : undefined;
  useMessagePolling(pollPath(primaryPollingChat), applyPrimaryPage);
  useMessagePolling(pollPath(splitPollingChat), applySplitPage);

  // Tell the server which chat is open (live drafts, and unread tracking:
  // messages in the open chat are not counted as unread)
  const announceOpenChat = useCallback(() => {
    if (!socket || !user || !activeChat) return;
    if (activeChat.type === 'channel') {
      socket.emit('channel:switch', { channelId: activeChat.id });
    } else if (activeChat.type === 'dm') {
      // Also for DevBot, so the server knows we left the channel
      socket.emit('dm:switch', { recipientId: activeChat.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, user, activeChat?.type, activeChat?.id]);

  useEffect(() => {
    announceOpenChat();
  }, [announceOpenChat]);

  useEffect(() => {
    if (!user || !activeChat || activeChat.type !== 'channel') {
      setChannelReaders([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/messages/channel/${activeChat.id}/readers`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { readers?: ChannelReader[] } | null) => {
        if (!cancelled && d?.readers) setChannelReaders(d.readers);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, activeChat?.type, activeChat?.id]);

  // After a (re)connect the server starts fresh at #general: re-send the open chat.
  // SocketContext's own 'connect' handler (user:join) runs first.
  useEffect(() => {
    if (!socket) return;
    socket.on('connect', announceOpenChat);
    return () => {
      socket.off('connect', announceOpenChat);
    };
  }, [socket, announceOpenChat]);

  // Load older messages (infinite scroll upward)
  const handleLoadOlderMessages = async () => {
    if (!user || !activeChat || messages.length === 0) return;
    const oldestTimestamp = messages[0].created_at;

    try {
      let url = '';
      if (activeChat.type === 'channel') {
        url = `/api/channels/${activeChat.id}/messages?limit=30&before=${oldestTimestamp}`;
      } else {
        url = `/api/messages/dm/${user.id}/${activeChat.id}?limit=30&before=${oldestTimestamp}`;
      }

      const res = await fetch(url);
      const data = await res.json();
      const older = data.messages || [];

      if (older.length > 0) {
        setMessages((prev) => [...older, ...prev]);
        setHasMoreOlderMessages(older.length >= 30);
      } else {
        setHasMoreOlderMessages(false);
      }
    } catch (err) {
      console.error('Failed to load older messages:', err);
    }
  };

  // Socket Event Handlers
  useEffect(() => {
    if (!socket || !user) return;

    // 1. `user:join` is sent once per connection by SocketContext. It must not be
    //    re-sent on every chat change: it used to reset the server's idea of which
    //    chat is open to #general, which broke unread tracking while in a DM.

    // 2. Incoming New Message
    const handleNewMessage = (msg: Message) => {
      // Immediately remove any active live draft from sender to prevent duplicates/flicker
      setLiveDrafts((prev) =>
        prev.filter((d) => {
          if (d.senderId !== msg.sender_id) return true;
          if (msg.channel_id && d.channelId === msg.channel_id) return false;
          if (
            msg.dm_recipient_id &&
            (d.dmRecipientId === msg.dm_recipient_id || d.dmRecipientId === user.id)
          )
            return false;
          return false;
        })
      );
      setTypingUsers((prev) => prev.filter((u) => u !== msg.sender_username));

      const isForCurrentChannel =
        activeChat?.type === 'channel' && msg.channel_id === activeChat.id;
      const isForCurrentDM =
        activeChat?.type === 'dm' &&
        (msg.sender_id === activeChat.id ||
          (msg.sender_id === user.id && msg.dm_recipient_id === activeChat.id));

      if (isForCurrentChannel || isForCurrentDM) {
        setMessages((previous) => mergeDeliveredMessage(
          previous,
          { ...msg, status: 'delivered' },
          msg.sender_id === user.id ? msg.localTempId : undefined,
        ));

        // Mark read immediately if viewing this DM
        if (activeChat?.type === 'dm' && msg.sender_id === activeChat.id) {
          socket.emit('message:read', {
            dmSenderId: activeChat.id,
            currentUserId: user.id,
          });
        }
      } else {
        // Increment unread count
        const key = msg.channel_id || msg.sender_id;
        if (msg.sender_id !== user.id) {
          setUnreadCounts((prev) => ({
            ...prev,
            [key]: (prev[key] || 0) + 1,
          }));
        }
      }

      // Audio notification and desktop push
      if (msg.sender_id !== user.id) {
        const isMentioned =
          msg.content.includes(`@${user.username}`) ||
          (user.displayName && msg.content.includes(`@${user.displayName}`));
        if (isMentioned) {
          playMentionChime();
          sendDesktopNotification(`@${msg.sender_username} mentioned you`, msg.content);
        } else {
          playIncomingChime();
          if (document.hidden) {
            sendDesktopNotification(msg.sender_username, msg.content);
          }
        }
      }

      // Update split view messages if open
      if (splitChat) {
        const isForSplitChannel =
          splitChat.type === 'channel' && msg.channel_id === splitChat.id;
        const isForSplitDM =
          splitChat.type === 'dm' &&
          (msg.sender_id === splitChat.id ||
            (msg.sender_id === user.id && msg.dm_recipient_id === splitChat.id));

        if (isForSplitChannel || isForSplitDM) {
          setSplitMessages((previous) => mergeDeliveredMessage(
            previous,
            { ...msg, status: 'delivered' },
            msg.sender_id === user.id ? msg.localTempId : undefined,
          ));
        }
      }

      // Update last message preview
      const threadKey = msg.channel_id
        ? `channel_${msg.channel_id}`
        : `dm_${msg.sender_id === user.id ? msg.dm_recipient_id : msg.sender_id}`;

      setLastMessages((prev) => ({
        ...prev,
        [threadKey]: {
          content: msg.content,
          timestamp: msg.created_at,
          senderId: msg.sender_id,
          senderUsername: msg.sender_username,
        },
      }));
    };

    // 3. Read receipt received from peer
    const handleReadReceipt = (data: { readerId: string; readAt: number }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.sender_id === user.id && (!m.read_at || m.read_at < data.readAt)
            ? { ...m, read_at: data.readAt }
            : m
        )
      );
    };

    // 4. DevBot stream chunks
    const handleBotChunk = (data: {
      tempId: string;
      chunk: string;
      accumulated: string;
      channelId?: string | null;
      dmRecipientId?: string | null;
      senderId: string;
      senderUsername: string;
      senderDisplayName: string;
      senderAvatarColor: string;
      senderFileIcon?: string;
    }) => {
      const isRelevant =
        (activeChat?.type === 'channel' && data.channelId === activeChat.id) ||
        (activeChat?.type === 'dm' && activeChat.id === 'devbot');

      if (isRelevant) {
        setMessages((prev) => {
          const index = prev.findIndex((m) => m.id === data.tempId);
          if (index !== -1) {
            const next = [...prev];
            next[index] = {
              ...next[index],
              content: data.accumulated,
              isStreaming: true,
            };
            return next;
          } else {
            const botMessage: Message = {
              id: data.tempId,
              channel_id: data.channelId || null,
              dm_recipient_id: data.dmRecipientId || null,
              sender_id: data.senderId,
              sender_username: data.senderUsername,
              sender_display_name: data.senderDisplayName,
              sender_avatar_color: data.senderAvatarColor,
              sender_file_icon: data.senderFileIcon || 'bot',
              sender_is_bot: true,
              content: data.accumulated,
              edited_at: null,
              deleted_at: null,
              created_at: Date.now(),
              reactions: [],
              isStreaming: true,
            };
            return [...prev, botMessage];
          }
        });
      }
    };

    // 5. DevBot stream done
    const handleBotDone = (data: { tempId: string; message: Message }) => {
      setMessages((prev) => {
        const index = prev.findIndex((m) => m.id === data.tempId);
        if (index !== -1) {
          const next = [...prev];
          next[index] = { ...data.message, isStreaming: false };
          return next;
        }
        return [...prev, { ...data.message, isStreaming: false }];
      });
      setIsBotTyping(false);
    };

    // 6. Bot typing indicator
    const handleBotTyping = (data: { channelId?: string; dmRecipientId?: string; isTyping: boolean }) => {
      const isRelevant =
        (activeChat?.type === 'channel' && data.channelId === activeChat.id) ||
        (activeChat?.type === 'dm' && activeChat.id === 'devbot');
      if (isRelevant) {
        setIsBotTyping(data.isTyping);
      }
    };

    // 7. Message Edited
    const handleMessageEdited = (updatedMsg: Message) => {
      setMessages((prev) => prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m)));
      setSplitMessages((prev) => prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m)));
    };

    // 8. Message Deleted
    const handleMessageDeleted = (data: { id: string }) => {
      setMessages((prev) => prev.filter((m) => m.id !== data.id));
      setSplitMessages((prev) => prev.filter((m) => m.id !== data.id));
    };

    // 9. Reaction Updated
    const handleReactionUpdated = (data: { messageId: string; reactions: any[] }) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === data.messageId ? { ...m, reactions: data.reactions } : m))
      );
      setSplitMessages((prev) =>
        prev.map((m) => (m.id === data.messageId ? { ...m, reactions: data.reactions } : m))
      );
    };

    // 10. Typing Status
    const handleTypingStatus = (data: { channelId?: string; dmRecipientId?: string; username: string; isTyping: boolean }) => {
      const isRelevant =
        (activeChat?.type === 'channel' && data.channelId === activeChat.id) ||
        (activeChat?.type === 'dm' && activeChat.id !== 'devbot');

      if (isRelevant && data.username !== user.username) {
        if (data.isTyping) {
          setTypingUsers((prev) => (prev.includes(data.username) ? prev : [...prev, data.username]));
        } else {
          setTypingUsers((prev) => prev.filter((u) => u !== data.username));
        }
      }
    };

    // 11. Rate limit notice
    const handleRateLimit = (data: { message: string }) => {
      setRateLimitNotice(data.message);
      setTimeout(() => setRateLimitNotice(null), 4000);
    };

    // 11b. Server rejected something (unknown channel, message too long, ...): show it
    const handleServerError = (data: { message?: string }) => {
      handleRateLimit({ message: data?.message || 'Something went wrong' });
    };

    // 11c. `/clear` only clears this user's screen
    const handleChatClear = () => {
      setMessages([]);
      setHasMoreOlderMessages(false);
    };

    // 11d. Someone created a channel: add it to the sidebar
    const handleChannelCreated = (channel: Channel) => {
      setChannels((prev) => (prev.some((c) => c.id === channel.id) ? prev : [...prev, channel]));
    };

    // 12. Real-time friend alerts
    const handleFriendRequestReceived = () => {
      fetchFriendRequests();
    };

    const handleFriendRequestAccepted = () => {
      fetchFriends();
      fetchFriendRequests();
    };

    // 13. Live Draft update
    const handleDraftUpdate = (draft: LiveDraft) => {
      if (draft.senderId === user.id) return;
      setLiveDrafts((prev) => {
        const index = prev.findIndex(
          (d) =>
            d.senderId === draft.senderId &&
            d.channelId === draft.channelId &&
            d.dmRecipientId === draft.dmRecipientId
        );
        if (index !== -1) {
          const next = [...prev];
          next[index] = draft;
          return next;
        }
        return [...prev, draft];
      });
    };

    // 14. Live Draft cleared
    const handleDraftCleared = (data: {
      senderId: string;
      channelId?: string | null;
      dmRecipientId?: string | null;
    }) => {
      setLiveDrafts((prev) =>
        prev.filter((d) => {
          if (d.senderId !== data.senderId) return true;
          if (data.channelId && d.channelId === data.channelId) return false;
          if (data.dmRecipientId && d.dmRecipientId === data.dmRecipientId) return false;
          if (!data.channelId && !data.dmRecipientId) return false;
          return true;
        })
      );
    };

    // 15. Live Draft sync on join/switch
    const handleDraftSync = (data: { drafts: LiveDraft[] }) => {
      if (!data?.drafts) return;
      setLiveDrafts((prev) => {
        const incomingKeys = new Set(
          data.drafts.map(
            (d) => `${d.senderId}:${d.channelId || ''}:${d.dmRecipientId || ''}`
          )
        );
        const remaining = prev.filter(
          (d) =>
            !incomingKeys.has(
              `${d.senderId}:${d.channelId || ''}:${d.dmRecipientId || ''}`
            )
        );
        return [...remaining, ...data.drafts];
      });
    };

    const handleMessagePinned = (data: { messageId: string; pinned: boolean }) => {
      if (!activeChat) return;
      const key = `${activeChat.type}:${activeChat.id}`;
      setPinnedByChat((prev) => {
        const list = prev[key] || [];
        const nextList = data.pinned
          ? list.includes(data.messageId)
            ? list
            : [...list, data.messageId]
          : list.filter((id) => id !== data.messageId);
        const next = { ...prev, [key]: nextList };
        try {
          localStorage.setItem('chitabit_pinned_by_chat', JSON.stringify(next));
        } catch {}
        return next;
      });
    };

    const handleIncomingCall = (data: {
      roomId: string;
      fromUserId: string;
      fromUsername: string;
      mode: 'audio' | 'video' | 'stream';
    }) => {
      if (data.fromUserId === user.id) return;
      setIncomingCall(data);
    };

    const handleReminderTriggered = (data: { id: string; content: string }) => {
      setReminderToast(data);
      playIncomingChime();
    };

    const handleChannelReadUpdate = (data: { channelId: string; readers: ChannelReader[] }) => {
      if (activeChat?.type === 'channel' && data.channelId === activeChat.id) {
        setChannelReaders(data.readers || []);
      }
    };

    socket.on('channel:read_update', handleChannelReadUpdate);
    socket.on('reminder:triggered', handleReminderTriggered);
    socket.on('webrtc:incoming-call', handleIncomingCall);
    socket.on('message:new', handleNewMessage);
    socket.on('message:read_receipt', handleReadReceipt);
    socket.on('bot:stream:chunk', handleBotChunk);
    socket.on('bot:stream:end', handleBotDone);
    socket.on('bot:typing', handleBotTyping);
    socket.on('message:edited', handleMessageEdited);
    socket.on('message:deleted', handleMessageDeleted);
    socket.on('reaction:updated', handleReactionUpdated);
    socket.on('typing:status', handleTypingStatus);
    socket.on('draft:update', handleDraftUpdate);
    socket.on('draft:cleared', handleDraftCleared);
    socket.on('draft:sync', handleDraftSync);
    socket.on('message:rate_limit', handleRateLimit);
    socket.on('friend_request:received', handleFriendRequestReceived);
    socket.on('friend_request:accepted', handleFriendRequestAccepted);
    socket.on('error', handleServerError);
    socket.on('chat:clear', handleChatClear);
    socket.on('channel:created', handleChannelCreated);
    socket.on('message:pinned', handleMessagePinned);

    return () => {
      socket.off('channel:read_update', handleChannelReadUpdate);
      socket.off('reminder:triggered', handleReminderTriggered);
      socket.off('webrtc:incoming-call', handleIncomingCall);
      socket.off('error', handleServerError);
      socket.off('chat:clear', handleChatClear);
      socket.off('message:pinned', handleMessagePinned);
      socket.off('channel:created', handleChannelCreated);
      socket.off('message:new', handleNewMessage);
      socket.off('message:read_receipt', handleReadReceipt);
      socket.off('bot:stream:chunk', handleBotChunk);
      socket.off('bot:stream:end', handleBotDone);
      socket.off('bot:typing', handleBotTyping);
      socket.off('message:edited', handleMessageEdited);
      socket.off('message:deleted', handleMessageDeleted);
      socket.off('reaction:updated', handleReactionUpdated);
      socket.off('typing:status', handleTypingStatus);
      socket.off('draft:update', handleDraftUpdate);
      socket.off('draft:cleared', handleDraftCleared);
      socket.off('draft:sync', handleDraftSync);
      socket.off('message:rate_limit', handleRateLimit);
      socket.off('friend_request:received', handleFriendRequestReceived);
      socket.off('friend_request:accepted', handleFriendRequestAccepted);
    };
  }, [socket, user, activeChat, fetchFriendRequests, fetchFriends]);

  // Friend actions
  const handleRespondFriendRequest = async (requestId: string, action: 'accept' | 'decline') => {
    if (!user) return;
    try {
      const res = await fetch('/api/friends/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, receiverId: user.id, action }),
      });
      if (res.ok) {
        await fetchFriendRequests();
        await fetchFriends();
      }
    } catch (err) {
      console.error('Failed to respond to friend request:', err);
    }
  };

  const handleRemoveFriend = async (friendId: string) => {
    if (!user) return;
    try {
      const res = await fetch(`/api/friends/${friendId}?userId=${user.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchFriends();
        handleCloseTab(friendId);
      }
    } catch (err) {
      console.error('Failed to remove friend:', err);
    }
  };

  const submitMessage = async (message: Message, update: UpdateMessages) => {
    const localTempId = message.localTempId ?? message.id;
    const payload = {
      channelId: message.channel_id,
      dmRecipientId: message.dm_recipient_id,
      content: message.content,
      messageLanguage: message.message_language,
      attachmentUrl: message.attachment_url,
      attachmentType: message.attachment_type,
      attachmentName: message.attachment_name,
      attachmentSize: message.attachment_size,
      localTempId,
    };
    let result: SendResult | undefined;
    if (socket?.connected) {
      try {
        result = await socket.timeout(5000).emitWithAck('message:send', payload);
      } catch {
        // The server may have saved the message before the acknowledgement was lost.
      }
    }
    if (!result) {
      try {
        const response = await fetch('/api/messages/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(8000),
        });
        result = await response.json();
      } catch {
        result = { success: false };
      }
    }
    const outcome = result;
    update((previous) => {
      if (!previous.some((item) => item.id === localTempId)) return previous;
      if (outcome?.success && 'message' in outcome) {
        return mergeDeliveredMessage(previous, { ...outcome.message, status: 'delivered' }, localTempId);
      }
      if (outcome?.success && 'cleared' in outcome) {
        return previous.filter((item) => item.id !== localTempId);
      }
      return previous.map((item) => item.id === localTempId ? { ...item, status: 'failed' } : item);
    });
  };

  const queueMessage = (chat: ActiveChat, content: string, update: UpdateMessages, attachment?: SendAttachment) => {
    if (!user) return;
    const tempId = `temp_${crypto.randomUUID()}`;
    const optimisticMsg: Message = {
      id: tempId,
      channel_id: chat.type === 'channel' ? chat.id : null,
      dm_recipient_id: chat.type === 'dm' ? chat.id : null,
      sender_id: user.id,
      sender_username: user.username,
      sender_display_name: user.displayName || user.username,
      sender_avatar_color: user.avatarColor,
      sender_avatar_url: user.avatarUrl,
      sender_file_icon: user.fileIcon || 'ts',
      sender_message_language: user.messageLanguage || 'typescript',
      message_language: user.messageLanguage || 'typescript',
      content,
      attachment_url: attachment?.url || null,
      attachment_type: attachment?.type || null,
      attachment_name: attachment?.name || null,
      attachment_size: attachment?.size || null,
      created_at: Date.now(),
      edited_at: null,
      deleted_at: null,
      reactions: [],
      status: 'pending',
      localTempId: tempId,
    };

    update((previous) => [...previous, optimisticMsg]);
    void submitMessage(optimisticMsg, update);
  };

  const handleSendMessage = async (content: string, attachment?: SendAttachment) => {
    if (!activeChat) return;
    let finalContent = content;
    if (isSecretMode && activeChat.type === 'dm' && content.trim()) {
      try {
        const myKeys = await getOrCreateIdentityKeyPair();
        // Derive symmetric key using peer public key if available, else own key for local demo/self-chat
        const peerPublicJwkStr = localStorage.getItem(`chitabit_peer_pk_${activeChat.id}`);
        const peerJwk = peerPublicJwkStr ? JSON.parse(peerPublicJwkStr) : myKeys.publicKeyJwk;
        const sharedKey = await deriveSharedSecretKey(myKeys.privateKeyJwk, peerJwk);
        finalContent = await encryptSecretText(content, sharedKey);
      } catch (err) {
        console.error('Secret encryption failed, sending plaintext fallback:', err);
      }
    }
    queueMessage(activeChat, finalContent, setMessages, attachment);
    if (selfDestructSec > 0 && activeChat.type === 'dm') {
      const ttlMs = selfDestructSec * 1000;
      const targetSnapshot = content;
      setTimeout(() => {
        setMessages((prev) =>
          prev.filter((m) => !(m.sender_id === user?.id && (m.content === targetSnapshot || m.content === finalContent)))
        );
      }, ttlMs);
    }
  };

  const handleScheduleMessage = async (content: string, sendAt: number, isSilent: boolean) => {
    if (!activeChat || !user) return;
    const finalText = isSilent ? `__SILENT__:${content}` : content;
    await fetch('/api/platform/scheduled', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        channelId: activeChat.type === 'channel' ? activeChat.id : null,
        dmRecipientId: activeChat.type === 'dm' ? activeChat.id : null,
        content: finalText,
        sendAt,
        isSilent,
      }),
    });
  };

  const handleDeleteForMe = (messageId: string) => {
    setHiddenMessageIds((prev) => {
      const next = new Set(prev);
      next.add(messageId);
      try {
        localStorage.setItem('chitabit_hidden_messages', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const handleCreatePoll = async (payload: PollCreatePayload) => {
    if (!activeChat) return;
    const res = await fetch('/api/platform/polls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        channelId: activeChat.type === 'channel' ? activeChat.id : null,
        dmRecipientId: activeChat.type === 'dm' ? activeChat.id : null,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { poll?: { id: string } };
      if (data.poll?.id) {
        queueMessage(activeChat, `__POLL__:${data.poll.id}`, setMessages);
      }
    }
  };

  const handleForwardMessage = (
    target: { type: 'channel' | 'dm'; id: string },
    hideSender: boolean
  ) => {
    if (!forwardModalMsg) return;
    const content = hideSender
      ? forwardModalMsg.content
      : `__FWD__:@${forwardModalMsg.sender_username}|${forwardModalMsg.content}`;
    const targetChat: ActiveChat =
      target.type === 'channel'
        ? { type: 'channel', id: target.id, name: target.id, displayName: `#${target.id}` }
        : { type: 'dm', id: target.id, name: target.id, displayName: `@${target.id}` };
    queueMessage(targetChat, content, setMessages, forwardModalMsg.attachment_url
      ? {
          url: forwardModalMsg.attachment_url,
          type: forwardModalMsg.attachment_type || 'file',
          name: forwardModalMsg.attachment_name || 'file',
          size: forwardModalMsg.attachment_size || 0,
        }
      : undefined);
  };

  const startCall = (mode: 'audio' | 'video' | 'stream') => {
    if (!activeChat || !user) return;
    const roomId = `room_${activeChat.type}_${activeChat.id}`;
    setActiveCall({
      roomId,
      mode,
      targetUserId: activeChat.type === 'dm' ? activeChat.id : undefined,
      targetName: activeChat.displayName || activeChat.name,
      isIncoming: false,
      isGroupOrChannel: activeChat.type !== 'dm',
    });
    if (socket?.connected && activeChat.type === 'dm') {
      socket.emit('webrtc:call-start', {
        targetUserId: activeChat.id,
        roomId,
        mode,
        fromUsername: user.username,
      });
    }
  };

  const retryMessage = (message: Message, update: UpdateMessages) => {
    update((previous) => previous.map((item) => item.id === message.id ? { ...item, status: 'pending' } : item));
    void submitMessage(message, update);
  };

  const handleRetryMessage = (message: Message) => retryMessage(message, setMessages);

  const activePinnedIds = useMemo(() => {
    if (!activeChat) return new Set<string>();
    const key = `${activeChat.type}:${activeChat.id}`;
    return new Set(pinnedByChat[key] || []);
  }, [activeChat, pinnedByChat]);

  const activePinnedMessage = useMemo(() => {
    if (activePinnedIds.size === 0) return null;
    const pinnedList = messages.filter((m) => activePinnedIds.has(m.id) && !m.deleted_at);
    return pinnedList.length > 0 ? pinnedList[pinnedList.length - 1] : null;
  }, [messages, activePinnedIds]);

  const handleTogglePin = useCallback(
    (msg: Message) => {
      if (!activeChat) return;
      const key = `${activeChat.type}:${activeChat.id}`;
      const isCurrentlyPinned = (pinnedByChat[key] || []).includes(msg.id);
      const nextPinned = !isCurrentlyPinned;

      setPinnedByChat((prev) => {
        const list = prev[key] || [];
        const nextList = nextPinned
          ? list.includes(msg.id)
            ? list
            : [...list, msg.id]
          : list.filter((id) => id !== msg.id);
        const next = { ...prev, [key]: nextList };
        try {
          localStorage.setItem('chitabit_pinned_by_chat', JSON.stringify(next));
        } catch {}
        return next;
      });

      socket?.emit('message:pin', { messageId: msg.id, pinned: nextPinned });
    },
    [activeChat, pinnedByChat, socket]
  );

  const handleTyping = (isTyping: boolean) => {
    if (!socket || !user || !activeChat) return;
    const event = isTyping ? 'typing:start' : 'typing:stop';
    socket.emit(event, {
      channelId: activeChat.type === 'channel' ? activeChat.id : undefined,
      dmRecipientId: activeChat.type === 'dm' ? activeChat.id : undefined,
      username: user.username,
    });
  };

  const handleSendSplitMessage = (content: string, attachment?: SendAttachment) => {
    if (splitChat) queueMessage(splitChat, content, setSplitMessages, attachment);
  };

  const handleSplitTyping = (isTyping: boolean) => {
    if (!socket || !user || !splitChat) return;
    const event = isTyping ? 'typing:start' : 'typing:stop';
    socket.emit(event, {
      channelId: splitChat.type === 'channel' ? splitChat.id : undefined,
      dmRecipientId: splitChat.type === 'dm' ? splitChat.id : undefined,
      username: user.username,
    });
  };

  const handleUpdateDraft = useCallback(
    (text: string, cursorPos?: number) => {
      if (!socket || !user || !activeChat) return;
      if (user.shareLiveTyping === false) return;
      if (activeChat.id === 'devbot' || activeChat.isBot) return;
      if (text.startsWith('/')) {
        socket.emit('draft:clear', {
          channelId: activeChat.type === 'channel' ? activeChat.id : null,
          dmRecipientId: activeChat.type === 'dm' ? activeChat.id : null,
        });
        return;
      }

      socket.emit('draft:update', {
        channelId: activeChat.type === 'channel' ? activeChat.id : null,
        dmRecipientId: activeChat.type === 'dm' ? activeChat.id : null,
        text,
        cursorPos,
        messageLanguage: user.messageLanguage || 'typescript',
      });
    },
    [socket, user, activeChat]
  );

  const handleClearDraft = useCallback(() => {
    if (!socket || !activeChat) return;
    socket.emit('draft:clear', {
      channelId: activeChat.type === 'channel' ? activeChat.id : null,
      dmRecipientId: activeChat.type === 'dm' ? activeChat.id : null,
    });
  }, [socket, activeChat]);

  // Compute live typing indicators for Explorer Sidebar
  const { typingUserIdsSet, typingChannelIdsSet } = useMemo(() => {
    const ids = new Set<string>();
    const channelIds = new Set<string>(); // channels where someone is typing

    // Normal typing indicator users
    for (const u of typingUsers) {
      ids.add(u);
      const friend = friends.find((f) => f.username === u);
      if (friend) ids.add(friend.id);
      if (activeChat?.type === 'channel') {
        channelIds.add(activeChat.id);
      }
    }

    // Live draft typers
    for (const d of liveDrafts) {
      if (d.senderId === user?.id) continue;
      if (!d.text || d.text.length === 0) continue;
      if (d.channelId) channelIds.add(d.channelId);
      ids.add(d.senderId);
      ids.add(d.senderUsername);
    }

    return { typingUserIdsSet: ids, typingChannelIdsSet: channelIds };
  }, [typingUsers, friends, activeChat, liveDrafts, user?.id]);

  const handleEditMessage = (messageId: string, content: string) => {
    if (!socket || !user) return;
    socket.emit('message:edit', {
      messageId,
      senderId: user.id,
      content,
    });
  };

  const handleDeleteMessage = (messageId: string) => {
    if (!socket || !user) return;
    if (confirm('Delete this message for everyone?')) {
      socket.emit('message:delete', {
        messageId,
        senderId: user.id,
      });
    }
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    if (!socket || !user) return;
    socket.emit('reaction:toggle', {
      messageId,
      userId: user.id,
      emoji,
    });
  };

  const activeLanguageMode = useMemo(() => {
    if (!activeChat) return 'Plain Text';
    if (activeChat.id === 'javascript') return 'JavaScript';
    if (activeChat.id === 'python') return 'Python';
    if (activeChat.id === 'devops') return 'Shell / YAML';
    if (activeChat.id === user?.id) return 'Markdown (Saved)';
    if (activeChat.id === 'devbot') return 'AI Copilot';
    return 'TypeScript';
  }, [activeChat, user?.id]);

  if (isAuthLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#1e1e1e] text-[#cccccc] font-mono">
        <div className="flex items-center gap-3">
          <Loader2 className="w-5 h-5 animate-spin text-[#007acc]" />
          <span className="text-xs">Loading ChatAbit workspace...</span>
        </div>
      </div>
    );
  }

  // Not logged in: Show LoginModal
  if (!user) {
    return <LoginModal />;
  }

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#1e1e1e] text-[#cccccc] font-vscode-ui antialiased select-none">
      <div className="flex-1 flex overflow-hidden relative">
      {/* Mobile backdrop for drawer sidebar */}
      {isSidebarVisible && (
        <div
          className="md:hidden fixed inset-0 bg-black/60 z-20 backdrop-blur-xs"
          onClick={() => setIsSidebarVisible(false)}
        />
      )}

      {/* 1. LEFT CONVERSATION SIDEBAR (280px, #252526) */}
      {isSidebarVisible && (
        <ExplorerSidebar
          currentUser={user}
          friends={friends}
          friendRequests={friendRequests}
          onlineUsers={onlineUsers}
          activeChat={activeChat}
          unreadCounts={unreadCounts}
          lastMessages={lastMessages}
          typingUserIds={typingUserIdsSet}
          channels={channels}
          typingChannelIds={typingChannelIdsSet}
          isBotTyping={isBotTyping}
          isConnected={Boolean(socket?.connected) || !socketEnabled}
          isSettingsOpen={activeTab?.type === 'settings'}
          isExplorerOpen={isExplorerOpen}
          onToggleExplorer={() => setIsExplorerOpen((prev) => !prev)}
          onCreateChannel={() => setIsCreateChannelOpen(true)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenDeepSearch={() => setIsDeepSearchOpen(true)}
          onSelectChat={(chat) => {
            handleSelectChat(chat);
            setShowPinnedOnly(false);
            setIsChatSearchOpen(false);
            setChatSearchQuery('');
            if (window.innerWidth < 768) {
              setIsSidebarVisible(false);
            }
          }}
          onOpenAddFriend={() => setIsAddFriendOpen(true)}
          onRespondFriendRequest={handleRespondFriendRequest}
          onRemoveFriend={handleRemoveFriend}
          onOpenUserProfile={handleOpenUserProfile}
          onOpenSettings={handleOpenSettingsTab}
        />
      )}

      {/* 2. CENTER CHAT STAGE (#1e1e1e) */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-[#1e1e1e] relative min-w-0">
        {/* Rate limit warning banner */}
        {rateLimitNotice && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-amber-500 text-[#050507] font-semibold px-4 py-1.5 rounded-full shadow-xl flex items-center gap-2 text-xs animate-bounce">
            <AlertCircle className="w-4 h-4" />
            <span>{rateLimitNotice}</span>
          </div>
        )}

        {activeTab?.type === 'settings' ? (
          <>
            <header className="h-14 px-5 bg-[#090A0E]/90 backdrop-blur-md border-b border-white/[0.07] flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                {(!isExplorerOpen || !isSidebarVisible) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isSidebarVisible) setIsSidebarVisible(true);
                      if (!isExplorerOpen) setIsExplorerOpen(true);
                    }}
                    className="p-1.5 rounded-lg text-[#8B919E] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                    title="Open Explorer"
                  >
                    <PanelLeft className="w-4 h-4" />
                  </button>
                )}
                <h1 className="text-[15px] font-semibold text-white">Settings</h1>
                <span className="text-[12px] text-[#6B7280] hidden sm:inline">
                  Profile, appearance & preferences
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleSelectChat(generalChat)}
                className="px-3 py-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-[#E5E7EB] cursor-pointer transition-colors"
              >
                Back to #general
              </button>
            </header>

            <SettingsEditor
              currentUser={user}
              channels={channels}
              onUpdateProfile={updateProfile}
              currentColorTheme={colorTheme}
              onSelectTheme={handleSelectTheme}
              customAccentColor={customAccentColor}
              onSetCustomAccent={handleSetCustomAccent}
              onLogout={logout}
              onOpenProfile={handleOpenUserProfile}
            />
          </>
        ) : activeChat ? (
          <div className="flex-1 flex flex-col h-full overflow-hidden">
            {/* Compact VS Code Editor Tab Bar (h-9 bg-[#252526] border-b border-[#3c3c3c]) */}
            <div className="h-9 bg-[#252526] border-b border-[#3c3c3c] flex items-center justify-between px-2 gap-2 flex-shrink-0">
              <div className="flex items-center h-full overflow-x-auto no-scrollbar gap-0.5 min-w-0">
                {(!isExplorerOpen || !isSidebarVisible) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isSidebarVisible) setIsSidebarVisible(true);
                      if (!isExplorerOpen) setIsExplorerOpen(true);
                    }}
                    className="p-1.5 rounded text-[#9d9d9d] hover:text-[#cccccc] hover:bg-[#3c3c3c]/50 cursor-pointer flex-shrink-0"
                    title="Open Explorer"
                  >
                    <PanelLeft className="w-4 h-4" />
                  </button>
                )}

                {openTabs.map((tab) => {
                  const isActive = tab.id === activeTabId;
                  const tabLabel =
                    tab.type === 'settings'
                      ? 'settings.json'
                      : tab.id === user.id
                      ? 'Saved Messages.md'
                      : tab.type === 'channel'
                      ? `#${tab.name}.chat`
                      : `@${tab.name}.dm`;

                  return (
                    <div
                      key={tab.id}
                      onClick={() => setActiveTabId(tab.id)}
                      className={`group h-full flex items-center gap-2 px-3 text-[12px] font-vscode-code cursor-pointer border-r border-[#3c3c3c]/70 transition-colors flex-shrink-0 ${
                        isActive
                          ? 'bg-[#1e1e1e] text-[#cccccc] border-t-2 border-t-[#007acc]'
                          : 'bg-[#252526] text-[#858585] hover:text-[#9d9d9d] hover:bg-[#1e1e1e]/50 border-t-2 border-t-transparent'
                      }`}
                    >
                      <span className="truncate max-w-[140px]">{tabLabel}</span>
                      {openTabs.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCloseTab(tab.id);
                          }}
                          title="Close Tab"
                          className="p-0.5 rounded opacity-60 group-hover:opacity-100 hover:bg-[#3c3c3c] text-[#9d9d9d] hover:text-[#cccccc] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Top-Right Actions: Calls, Live Stream, Secret Chat, Search, Wallpaper, Pinned, Right Info Drawer */}
              <div className="flex items-center gap-1 flex-shrink-0">
                {activeChat.id !== 'devbot' && (
                  <>
                    <button
                      type="button"
                      onClick={() => startCall('audio')}
                      title="Start Voice Call"
                      className="p-1.5 rounded-lg text-[#9d9d9d] hover:text-[#89d185] hover:bg-[#3c3c3c]/50 transition-colors cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall('video')}
                      title="Start Video Call"
                      className="p-1.5 rounded-lg text-[#9d9d9d] hover:text-[#3794ff] hover:bg-[#3c3c3c]/50 transition-colors cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" />
                    </button>
                    {activeChat.type === 'channel' && (
                      <button
                        type="button"
                        onClick={() => startCall('stream')}
                        title="Start Channel Live Stream"
                        className="p-1.5 rounded-lg text-[#9d9d9d] hover:text-[#007acc] hover:bg-[#3c3c3c]/50 transition-colors cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {activeChat.type === 'dm' && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setIsSecretMode((prev) => !prev)}
                          title={isSecretMode ? 'Disable Secret E2EE Chat' : 'Enable Secret E2EE Chat'}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            isSecretMode
                              ? 'bg-[#89d185]/20 text-[#89d185]'
                              : 'text-[#9d9d9d] hover:text-[#cccccc] hover:bg-[#3c3c3c]/50'
                          }`}
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </button>
                        {isSecretMode && (
                          <select
                            value={selfDestructSec}
                            onChange={(e) => setSelfDestructSec(Number(e.target.value))}
                            title="Self-destruct timer"
                            className="bg-[#181818] border border-[#3c3c3c] rounded px-1 py-0.5 text-[10px] font-vscode-code text-[#89d185] outline-none"
                          >
                            <option value={0}>TTL: Off</option>
                            <option value={5}>5s</option>
                            <option value={60}>1m</option>
                            <option value={3600}>1h</option>
                            <option value={86400}>1d</option>
                          </select>
                        )}
                      </div>
                    )}
                    <div className="w-px h-4 bg-[#3c3c3c] mx-0.5" />
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsChatSearchOpen((prev) => !prev);
                    if (isChatSearchOpen) setChatSearchQuery('');
                  }}
                  title="Search in chat"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isChatSearchOpen
                      ? 'bg-[#007acc]/20 text-[#007acc]'
                      : 'text-[#9d9d9d] hover:text-[#cccccc] hover:bg-[#3c3c3c]/50'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next: WallpaperMode =
                      wallpaperMode === 'dots' ? 'grid' : wallpaperMode === 'grid' ? 'void' : 'dots';
                    setWallpaperMode(next);
                    localStorage.setItem('chitabit_wallpaper', next);
                  }}
                  title={`Wallpaper: ${wallpaperMode}`}
                  className="p-1.5 rounded-lg text-[#9d9d9d] hover:text-[#cccccc] hover:bg-[#3c3c3c]/50 transition-colors cursor-pointer"
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowPinnedOnly((prev) => !prev)}
                  title={showPinnedOnly ? 'Show all messages' : 'Show pinned / bookmarked messages'}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    showPinnedOnly
                      ? 'bg-[#cca700]/20 text-[#cca700]'
                      : 'text-[#9d9d9d] hover:text-[#cccccc] hover:bg-[#3c3c3c]/50'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsRightDrawerOpen((prev) => !prev)}
                  title="Toggle Info Drawer (Ctrl+J)"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isRightDrawerOpen
                      ? 'bg-[#3c3c3c] text-[#007acc]'
                      : 'text-[#9d9d9d] hover:text-[#cccccc] hover:bg-[#3c3c3c]/50'
                  }`}
                >
                  <PanelRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 28px VS Code Breadcrumb Strip */}
            <div className="h-7 px-4 bg-[#1e1e1e] border-b border-[#3c3c3c] flex items-center justify-between gap-3 text-[12px] font-vscode-ui flex-shrink-0 select-none">
              <div className="flex items-center gap-1 min-w-0 text-[#9d9d9d]">
                <span className="hover:text-[#cccccc] cursor-default">chitAbit</span>
                <ChevronRight className="w-3.5 h-3.5 text-[#858585] flex-shrink-0" />
                <span className="hover:text-[#cccccc] cursor-default">
                  {activeChat.id === user.id
                    ? 'workspace'
                    : activeChat.id === 'devbot'
                    ? 'ai'
                    : activeChat.type === 'channel'
                    ? 'channels'
                    : 'direct'}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[#858585] flex-shrink-0" />
                <button
                  type="button"
                  onClick={() => setIsRightDrawerOpen((prev) => !prev)}
                  className="flex items-center gap-1 text-[#cccccc] hover:text-[#007acc] font-vscode-code truncate cursor-pointer transition-colors"
                  title="Toggle Chat Info Drawer"
                >
                  <span>
                    {activeChat.id === user.id
                      ? 'Saved Messages.md'
                      : activeChat.id === 'devbot'
                      ? 'devbot.ai'
                      : activeChat.type === 'channel'
                      ? `#${activeChat.name}.chat`
                      : `@${activeChat.name}.dm`}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsRightDrawerOpen((prev) => !prev)}
                className="text-[11px] text-[#858585] hover:text-[#cccccc] flex-shrink-0 cursor-pointer transition-colors"
                title="Toggle Chat Info Drawer"
              >
                {typingUsers.length > 0 ? (
                  <span className="text-[#89d185]">@{typingUsers[0]} typing...</span>
                ) : activeChat.id === user.id ? (
                  <span>Personal notes & snippets</span>
                ) : activeChat.id === 'devbot' ? (
                  <span className="text-[#89d185]">AI Copilot • Ready</span>
                ) : activeChat.type === 'channel' ? (() => {
                  const totalMembers = channelMembers.length > 0 ? channelMembers.length : friends.length + 1;
                  const onlineCount =
                    channelMembers.length > 0
                      ? channelMembers.filter((m) => onlineUserIds.has(m.id)).length
                      : onlineUserIds.size > 0
                      ? onlineUserIds.size
                      : isConnected
                      ? 1
                      : 0;
                  return (
                    <span>
                      {totalMembers} {totalMembers === 1 ? 'member' : 'members'} • {onlineCount} online
                    </span>
                  );
                })() : (
                  <span className={onlineUserIds.has(activeChat.id) ? 'text-[#89d185]' : 'text-[#858585]'}>
                    {onlineUserIds.has(activeChat.id) ? 'Online' : 'Offline'}
                  </span>
                )}
              </button>
            </div>

            {/* Top Channel Pinned Banner (cycles through multiple pinned messages) */}
            {activePinnedIds.size > 0 && (() => {
              const pinnedList = messages.filter((m) => activePinnedIds.has(m.id) && !m.deleted_at);
              if (pinnedList.length === 0) return null;
              const currentPinned = pinnedList[pinnedCycleIndex % pinnedList.length];
              return (
                <div className="px-4 py-1.5 bg-[#252526] border-b border-[#3c3c3c] flex items-center justify-between gap-3 text-xs flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(`msg-${currentPinned.id}`);
                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      setHighlightMessageId(currentPinned.id);
                      if (pinnedList.length > 1) {
                        setPinnedCycleIndex((prev) => (prev + 1) % pinnedList.length);
                      }
                    }}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <Pin className="w-3.5 h-3.5 text-[#007acc] flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <span className="text-[#007acc] font-semibold mr-1.5">
                        Pinned {pinnedList.length > 1 ? `(${(pinnedCycleIndex % pinnedList.length) + 1}/${pinnedList.length})` : ''}:
                      </span>
                      <span className="text-[#cccccc] group-hover:underline truncate">
                        {currentPinned.content.replace(/\n/g, ' ').slice(0, 90)}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePin(currentPinned)}
                    title="Unpin"
                    className="p-1 rounded text-[#858585] hover:text-[#cccccc] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })()}

            {/* Optional Search-in-chat Strip */}
            {isChatSearchOpen && (
              <div className="px-4 py-2 bg-[#090A0E] border-b border-white/[0.07] flex items-center gap-2 flex-shrink-0">
                <Search className="w-3.5 h-3.5 text-[#6B7280]" />
                <input
                  type="text"
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                  placeholder="Filter messages in this chat..."
                  autoFocus
                  className="flex-1 bg-transparent text-xs text-white placeholder-[#6B7280] outline-none"
                />
                {chatSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setChatSearchQuery('')}
                    className="text-[#6B7280] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Pinned Message Strip below header when pinned filter is active */}
            {showPinnedOnly && (
              <div className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between text-xs text-amber-300 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <Pin className="w-3.5 h-3.5" />
                  <span>Showing pinned & bookmarked messages</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPinnedOnly(false)}
                  className="text-amber-300 hover:text-white underline cursor-pointer text-[11px]"
                >
                  Show all
                </button>
              </div>
            )}

            {/* Chat Feed + Unified Composer + Slide-over Right Info Drawer */}
            <div className="flex-1 flex overflow-hidden relative">
              <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
                {activeChat.id === 'devbot' ? (
                  <DevBotComingSoon onBackToGeneral={() => handleSelectChat(generalChat)} />
                ) : (
                  <>
                    <EditorMessageFeed
                      activeChat={activeChat}
                      messages={messages.filter((m) => {
                        if (hiddenMessageIds.has(m.id)) return false;
                        if (showPinnedOnly) {
                          try {
                            const saved = localStorage.getItem('chatabit_bookmarks');
                            const set = saved ? new Set(JSON.parse(saved)) : new Set();
                            if (!set.has(m.id)) return false;
                          } catch {
                            return false;
                          }
                        }
                        if (chatSearchQuery.trim()) {
                          const q = chatSearchQuery.toLowerCase();
                          return (
                            m.content.toLowerCase().includes(q) ||
                            m.sender_username.toLowerCase().includes(q)
                          );
                        }
                        return true;
                      })}
                      currentUser={user}
                      typingUsers={typingUsers}
                      isBotTyping={isBotTyping && activeChat.id === 'devbot'}
                      isLightMode={isLightMode}
                      colorTheme={colorTheme}
                      highlightAllMessages={user.highlightAllMessages !== false}
                      liveDrafts={liveDrafts}
                      shareLiveTyping={user.shareLiveTyping !== false}
                      unreadCount={activeChat ? unreadCounts[activeChat.id] || 0 : 0}
                      highlightMessageId={highlightMessageId}
                      wallpaperMode={wallpaperMode}
                      pinnedMessageIds={activePinnedIds}
                      onTogglePin={handleTogglePin}
                      onHighlightMessage={setHighlightMessageId}
                      onEdit={(id, content) => setEditingMessage({ id, content })}
                      onDelete={handleDeleteMessage}
                      onDeleteForMe={handleDeleteForMe}
                      onRequestDeleteModal={(msg) => setDeleteModalMsg(msg)}
                      onForward={isSecretMode ? undefined : (msg) => setForwardModalMsg(msg)}
                      onPartialQuote={(msg, snippet) =>
                        setReplyingTo({ ...msg, content: snippet })
                      }
                      onOpenMediaLightbox={(item) => setLightboxItem(item)}
                      onHashtagClick={(tag) => {
                        setIsChatSearchOpen(true);
                        setChatSearchQuery(tag);
                      }}
                      socket={socket}
                      channelReaders={channelReaders}
                      onToggleReaction={handleToggleReaction}
                      onAskBot={(prompt) => handleSendMessage(`/ask ${prompt}`)}
                      onReply={(msg) => setReplyingTo(msg)}
                      onRetryMessage={handleRetryMessage}
                      onLoadOlderMessages={handleLoadOlderMessages}
                      hasMoreOlderMessages={hasMoreOlderMessages}
                      onOpenUserProfile={handleOpenUserProfile}
                    />

                    {/* Single Unified Telegram-Dev Composer (or Friend Request Gate for non-friends) */}
                    {(() => {
                      const isDmNonFriend =
                        activeChat.type === 'dm' &&
                        activeChat.id !== 'devbot' &&
                        activeChat.id !== user.id &&
                        !friends.some((f) => f.id === activeChat.id);

                      if (!isDmNonFriend) {
                        return (
                          <EditorInputBar
                            onSendMessage={handleSendMessage}
                            onScheduleMessage={handleScheduleMessage}
                            onOpenPollModal={() => setIsPollCreatorOpen(true)}
                            mentionUsers={friends}
                            onTyping={handleTyping}
                            onUpdateDraft={handleUpdateDraft}
                            onClearDraft={handleClearDraft}
                            shareLiveTyping={user.shareLiveTyping !== false}
                            targetId={activeChat.id}
                            targetName={activeChat.displayName || activeChat.name}
                            replyingTo={replyingTo}
                            onCancelReply={() => setReplyingTo(null)}
                            socketConnected={Boolean(socket?.connected)}
                          />
                        );
                      }

                      const incomingReq = friendRequests.find(
                        (r) =>
                          r.sender_id === activeChat.id &&
                          r.receiver_id === user.id &&
                          r.status === 'pending'
                      );
                      const outgoingReq = friendRequests.find(
                        (r) =>
                          r.sender_id === user.id &&
                          r.receiver_id === activeChat.id &&
                          r.status === 'pending'
                      );

                      return (
                        <div className="px-4 pb-4 pt-2 border-t border-[#3c3c3c] bg-[#1e1e1e]">
                          <div className="max-w-3xl mx-auto rounded-lg bg-[#252526] border border-[#3c3c3c] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                            {incomingReq ? (
                              <>
                                <div className="text-xs text-[#cccccc] font-vscode-ui">
                                  <span className="font-semibold text-white">@{activeChat.name}</span> sent you a friend request. Accept to start messaging.
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleRespondFriendRequest(incomingReq.id, 'accept')}
                                    className="px-3 py-1.5 rounded bg-[#007acc] hover:bg-[#0062a3] text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Accept Request
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleRespondFriendRequest(incomingReq.id, 'decline')}
                                    className="px-3 py-1.5 rounded bg-[#3c3c3c] hover:bg-[#474747] text-[#cccccc] text-xs cursor-pointer"
                                  >
                                    Decline
                                  </button>
                                </div>
                              </>
                            ) : outgoingReq ? (
                              <div className="text-xs text-[#9d9d9d] font-vscode-ui flex items-center justify-between w-full">
                                <span>
                                  Friend request sent to <span className="text-[#cccccc] font-semibold">@{activeChat.name}</span>. You can message once they accept.
                                </span>
                                <span className="px-2.5 py-1 rounded bg-[#3c3c3c] text-[#cca700] text-[11px] font-vscode-code">
                                  Pending
                                </span>
                              </div>
                            ) : (
                              <>
                                <div className="text-xs text-[#9d9d9d] font-vscode-ui">
                                  You are not friends with <span className="text-[#cccccc] font-semibold">@{activeChat.name}</span> yet. Send a friend request to message.
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await fetch('/api/friends/request', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({ receiverId: activeChat.id }),
                                    });
                                    if (res.ok) {
                                      await fetchFriendRequests();
                                    }
                                  }}
                                  className="px-3.5 py-1.5 rounded bg-[#007acc] hover:bg-[#0062a3] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Send Friend Request
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>

              {/* WebRTC Split-Editor Media Pane */}
              {activeCall && (
                <WebRTCCallPane
                  call={activeCall}
                  socket={socket}
                  currentUserId={user.id}
                  onClose={() => setActiveCall(null)}
                />
              )}

              {/* 3. SLIDE-OVER RIGHT INFO DRAWER (300px, hidden by default) */}
              {isRightDrawerOpen && (
                <aside className="w-[300px] border-l border-white/[0.07] bg-[#090A0E] flex flex-col h-full flex-shrink-0">
                  <div className="h-14 px-4 border-b border-white/[0.07] flex items-center justify-between">
                    <span className="text-[13.5px] font-semibold text-white">
                      {activeChat.type === 'channel' ? 'Channel Info' : 'Chat Info'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsRightDrawerOpen(false)}
                      className="p-1.5 rounded-lg text-[#6B7280] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-5">
                    {/* Header Identity Card */}
                    <div className="flex flex-col items-center text-center p-4 rounded-2xl bg-[#111318] border border-white/[0.07]">
                      {activeChat.id === 'devbot' ? (
                        <div className="w-14 h-14 rounded-full bg-[#00F0FF]/10 border border-[#00F0FF]/30 flex items-center justify-center text-[#00F0FF] mb-2.5">
                          <Cpu className="w-6 h-6" />
                        </div>
                      ) : activeChat.type === 'channel' ? (
                        <div className="w-14 h-14 rounded-full bg-[#161922] border border-white/10 flex items-center justify-center text-[#00F0FF] mb-2.5">
                          <Hash className="w-6 h-6" />
                        </div>
                      ) : (
                        <div className="mb-2.5">
                          <DualIdentityAvatar
                            avatarUrl={activeChat.avatarUrl || null}
                            fileIcon={activeChat.fileIcon || 'ts'}
                            size={56}
                            alt={activeChat.name}
                          />
                        </div>
                      )}
                      <div className="text-[15px] font-semibold text-white">
                        {activeChat.type === 'channel'
                          ? `#${activeChat.name}`
                          : activeChat.displayName || activeChat.name}
                      </div>
                      <p className="text-[12px] text-[#8B919E] mt-1 leading-relaxed">
                        {activeChat.description ||
                          (activeChat.type === 'dm'
                            ? activeChat.bio || `Direct message with @${activeChat.name}`
                            : 'Developer channel in chitAbit')}
                      </p>
                    </div>

                    {/* Members List */}
                    {(() => {
                      const drawerMembers =
                        channelMembers.length > 0
                          ? channelMembers
                          : [
                              {
                                id: user.id,
                                username: user.username,
                                displayName: user.displayName || user.username,
                                avatarColor: user.avatarColor,
                                avatarUrl: user.avatarUrl,
                                fileIcon: user.fileIcon || 'ts',
                                status: isConnected ? 'Online' : 'Offline',
                                bio: user.bio || '',
                              },
                              ...friends.map((f) => ({
                                id: f.id,
                                username: f.username,
                                displayName: f.displayName || f.username,
                                avatarColor: f.avatarColor,
                                avatarUrl: f.avatarUrl,
                                fileIcon: f.fileIcon || 'ts',
                                status: onlineUserIds.has(f.id) ? 'Online' : 'Offline',
                                bio: f.bio || '',
                              })),
                            ];

                      return (
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-2 px-1">
                            Members ({drawerMembers.length})
                          </div>
                          <div className="space-y-1">
                            {drawerMembers.map((member) => {
                              const isSelf = member.id === user.id;
                              const isOnline = isSelf
                                ? isConnected || onlineUserIds.has(member.id)
                                : onlineUserIds.has(member.id);
                              return (
                                <button
                                  key={member.id}
                                  type="button"
                                  onClick={() =>
                                    handleOpenUserProfile({
                                      id: member.id,
                                      username: member.username,
                                      displayName: member.displayName,
                                      avatarUrl: member.avatarUrl,
                                      fileIcon: member.fileIcon,
                                      status: isOnline ? 'Online' : 'Offline',
                                      bio: member.bio,
                                    })
                                  }
                                  className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/[0.04] text-left cursor-pointer"
                                >
                                  <DualIdentityAvatar
                                    avatarUrl={member.avatarUrl}
                                    fileIcon={member.fileIcon || 'ts'}
                                    size={28}
                                    alt={member.username}
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-medium text-white truncate">
                                      @{member.username}
                                      {isSelf ? ' (you)' : ''}
                                    </div>
                                  </div>
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      isOnline ? 'bg-[#10B981]' : 'bg-[#525866]'
                                    }`}
                                  />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Tabbed Shared Media: Code Snippets, Files, Links */}
                    <div>
                      <div className="flex items-center gap-1 bg-[#12141B] p-1 rounded-xl border border-white/[0.06] mb-2.5">
                        {(
                          [
                            { id: 'snippets', label: 'Code', icon: <Code2 className="w-3 h-3" /> },
                            { id: 'files', label: 'Files', icon: <File className="w-3 h-3" /> },
                            { id: 'links', label: 'Links', icon: <Link2 className="w-3 h-3" /> },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setInfoDrawerTab(t.id)}
                            className={`flex-1 flex items-center justify-center gap-1 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                              infoDrawerTab === t.id
                                ? 'bg-[#1C202B] text-white'
                                : 'text-[#6B7280] hover:text-white'
                            }`}
                          >
                            {t.icon}
                            <span>{t.label}</span>
                          </button>
                        ))}
                      </div>

                      <div className="space-y-1.5 text-xs">
                        {infoDrawerTab === 'snippets' && (() => {
                          const snippets = messages.filter((m) => m.content.includes('```'));
                          return snippets.length === 0 ? (
                            <div className="text-[#6B7280] text-center py-4">No code snippets shared yet</div>
                          ) : (
                            snippets.slice(-6).reverse().map((m) => (
                              <div
                                key={`snip-${m.id}`}
                                onClick={() => setHighlightMessageId(m.id)}
                                className="p-2.5 rounded-xl bg-[#111318] border border-white/[0.06] hover:border-[#00F0FF]/40 cursor-pointer"
                              >
                                <div className="text-[11px] text-[#00F0FF] font-mono mb-0.5">
                                  @{m.sender_username}
                                </div>
                                <div className="text-[#9CA3AF] truncate font-mono text-[11px]">
                                  {m.content.replace(/```[\w]*\n?/g, '').slice(0, 60)}
                                </div>
                              </div>
                            ))
                          );
                        })()}

                        {infoDrawerTab === 'files' && (() => {
                          const files = messages.filter((m) => Boolean(m.attachment_url));
                          return files.length === 0 ? (
                            <div className="text-[#6B7280] text-center py-4">No files shared yet</div>
                          ) : (
                            files.slice(-6).reverse().map((m) => (
                              <div
                                key={`file-${m.id}`}
                                onClick={() => setHighlightMessageId(m.id)}
                                className="p-2.5 rounded-xl bg-[#111318] border border-white/[0.06] hover:border-[#00F0FF]/40 flex items-center gap-2 cursor-pointer"
                              >
                                <File className="w-3.5 h-3.5 text-[#00F0FF] flex-shrink-0" />
                                <span className="truncate text-[#E5E7EB]">
                                  {m.attachment_name || 'Attachment'}
                                </span>
                              </div>
                            ))
                          );
                        })()}

                        {infoDrawerTab === 'links' && (() => {
                          const links = messages.filter((m) => /https?:\/\/[^\s]+/i.test(m.content));
                          return links.length === 0 ? (
                            <div className="text-[#6B7280] text-center py-4">No links shared yet</div>
                          ) : (
                            links.slice(-6).reverse().map((m) => {
                              const match = m.content.match(/https?:\/\/[^\s<>"'`)]+/i);
                              const href = match ? match[0] : '';
                              return (
                                <a
                                  key={`link-${m.id}`}
                                  href={href}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block p-2.5 rounded-xl bg-[#111318] border border-white/[0.06] hover:border-[#00F0FF]/40 truncate text-[#38BDF8]"
                                >
                                  {href}
                                </a>
                              );
                            })
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </aside>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center select-none bg-[#050507]">
            <h2 className="text-lg font-semibold text-white mb-2">Welcome to chitAbit</h2>
            <p className="text-sm text-[#6B7280] mb-4">Select a channel or direct message from the sidebar.</p>
            <button
              type="button"
              onClick={() => handleSelectChat(generalChat)}
              className="px-4 py-2 rounded-xl bg-[#007acc] text-white text-xs font-semibold cursor-pointer"
            >
              Open #general
            </button>
          </div>
        )}
      </main>
      </div>

      {/* 3. 22px BOTTOM VS CODE STATUS BAR (#181818) */}
      <footer className="h-[22px] px-3 bg-[#181818] border-t border-[#3c3c3c] flex items-center justify-between text-[11px] font-vscode-code text-[#9d9d9d] flex-shrink-0 select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                socket?.connected ? 'bg-[#89d185]' : 'bg-[#cca700]'
              }`}
            />
            <span className={socket?.connected ? 'text-[#89d185]' : 'text-[#cca700]'}>
              {socket?.connected ? 'Socket.IO Connected' : 'Reconnecting...'}
            </span>
          </div>
          <span className="text-[#474747]">|</span>
          <span>
            {activeChat
              ? activeChat.id === user.id
                ? 'Saved Messages'
                : activeChat.type === 'channel'
                ? `#${activeChat.name}`
                : `@${activeChat.name}`
              : 'Idle'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span>{activeLanguageMode}</span>
          <span className="text-[#474747]">|</span>
          <span className="text-[#007acc]">Catppuccin Mocha</span>
        </div>
      </footer>

      {/* Actionable Bottom-Right Notification Toast */}
      <InviteToast
        friendRequests={friendRequests}
        onRespondFriendRequest={handleRespondFriendRequest}
      />

      {/* 3. Command Palette Dialog (Ctrl+Shift+P / Ctrl+P) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        friends={friends}
        channels={channels}
        onCreateChannel={() => setIsCreateChannelOpen(true)}
        onSelectChat={handleSelectChat}
        onToggleTheme={toggleTheme}
        onOpenAddFriend={() => setIsAddFriendOpen(true)}
        onOpenSettings={handleOpenSettingsTab}
        onToggleSidebar={() => setIsSidebarVisible((prev) => !prev)}
        onCloseActiveTab={() => activeTabId && handleCloseTab(activeTabId)}
        onLogout={logout}
        isLightMode={isLightMode}
        currentColorTheme={colorTheme}
        onSelectColorTheme={handleSelectTheme}
        onPreviewColorTheme={handlePreviewTheme}
        onCancelPreviewColorTheme={handleCancelPreviewTheme}
      />

      {/* 4. Add Friend Dialog */}
      <AddFriendDialog
        isOpen={isAddFriendOpen}
        onClose={() => setIsAddFriendOpen(false)}
        currentUserId={user.id}
        onFriendAdded={() => {
          fetchFriends();
          fetchFriendRequests();
        }}
      />

      {/* 4b. Create Channel Dialog */}
      <CreateChannelModal
        isOpen={isCreateChannelOpen}
        onClose={() => setIsCreateChannelOpen(false)}
        onCreateChannel={handleCreateChannel}
      />

      {/* 5. Edit Message Modal */}
      {editingMessage && (
        <EditMessageModal
          isOpen={Boolean(editingMessage)}
          messageId={editingMessage.id}
          initialContent={editingMessage.content}
          onSave={handleEditMessage}
          onClose={() => setEditingMessage(null)}
        />
      )}

      {/* 6. Centered User Profile Modal */}
      <UserProfileModal
        isOpen={Boolean(profileModalUser)}
        user={profileModalUser}
        currentUserId={user?.id}
        onClose={() => setProfileModalUser(null)}
        onEditProfile={handleOpenSettingsTab}
        onOpenMessage={handleMessageUser}
      />

      {/* 7. Incoming Call Toast Banner */}
      {incomingCall && (
        <div className="fixed bottom-10 right-6 z-50 w-72 rounded-xl bg-[#252526] border border-[#007acc]/50 shadow-2xl p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#007acc]/20 text-[#007acc] flex items-center justify-center animate-pulse">
              {incomingCall.mode === 'audio' ? <Phone className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold text-[#cccccc] truncate">
                @{incomingCall.fromUsername}
              </div>
              <div className="text-[11px] text-[#9d9d9d] font-vscode-code">
                Incoming {incomingCall.mode} call
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveCall({
                  roomId: incomingCall.roomId,
                  mode: incomingCall.mode,
                  targetUserId: incomingCall.fromUserId,
                  targetName: `@${incomingCall.fromUsername}`,
                  isIncoming: true,
                  isGroupOrChannel: false,
                });
                setIncomingCall(null);
              }}
              className="flex-1 py-1.5 rounded-lg bg-[#89d185] text-[#181818] text-[12px] font-semibold cursor-pointer hover:opacity-90"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => setIncomingCall(null)}
              className="flex-1 py-1.5 rounded-lg bg-[#f48771]/20 text-[#f48771] text-[12px] font-semibold cursor-pointer hover:bg-[#f48771]/30"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* 8. App Lock Passcode Gate */}
      {!isAppUnlocked && (
        <div className="fixed inset-0 z-[100] bg-[#181818]/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#252526] border border-[#3c3c3c] p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#007acc]/15 text-[#007acc] flex items-center justify-center mx-auto">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#cccccc]">chitAbit Locked</h2>
              <p className="text-xs text-[#858585] mt-1">Enter your App Lock passcode to unlock</p>
            </div>
            <input
              type="password"
              value={appLockInput}
              onChange={(e) => {
                setAppLockInput(e.target.value);
                setAppLockError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const saved = localStorage.getItem('chitabit_app_lock_passcode');
                  if (!saved || appLockInput === saved) {
                    setIsAppUnlocked(true);
                    setAppLockInput('');
                  } else {
                    setAppLockError('Incorrect passcode');
                  }
                }
              }}
              placeholder="Passcode..."
              autoFocus
              className="w-full px-3 py-2 rounded-lg bg-[#181818] border border-[#3c3c3c] text-sm text-[#cccccc] text-center font-vscode-code outline-none focus:border-[#007acc]"
            />
            {appLockError && <div className="text-xs text-[#f48771]">{appLockError}</div>}
            <button
              type="button"
              onClick={() => {
                const saved = localStorage.getItem('chitabit_app_lock_passcode');
                if (!saved || appLockInput === saved) {
                  setIsAppUnlocked(true);
                  setAppLockInput('');
                } else {
                  setAppLockError('Incorrect passcode');
                }
              }}
              className="w-full py-2 rounded-lg bg-[#007acc] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
            >
              Unlock Workspace
            </button>
          </div>
        </div>
      )}
      {/* 9. Telegram Engine Modals */}
      <DeleteMessageModal
        isOpen={Boolean(deleteModalMsg)}
        canDeleteForEveryone={deleteModalMsg?.sender_id === user?.id}
        messagePreview={deleteModalMsg?.content || ''}
        onDeleteForMe={() => {
          if (deleteModalMsg) handleDeleteForMe(deleteModalMsg.id);
        }}
        onDeleteForEveryone={() => {
          if (deleteModalMsg && socket && user) {
            socket.emit('message:delete', {
              messageId: deleteModalMsg.id,
              senderId: user.id,
            });
          }
        }}
        onClose={() => setDeleteModalMsg(null)}
      />

      <ForwardMessageModal
        isOpen={Boolean(forwardModalMsg)}
        message={forwardModalMsg}
        channels={channels}
        friends={friends}
        onForward={handleForwardMessage}
        onClose={() => setForwardModalMsg(null)}
      />

      <PollCreatorModal
        isOpen={isPollCreatorOpen}
        onCreatePoll={handleCreatePoll}
        onClose={() => setIsPollCreatorOpen(false)}
      />

      <MediaLightboxModal item={lightboxItem} onClose={() => setLightboxItem(null)} />

      <DeepSearchModal
        isOpen={isDeepSearchOpen}
        onSelectResult={(r: DeepSearchResult) => {
          if (r.channel_id) {
            handleSelectChat({
              type: 'channel',
              id: r.channel_id,
              name: r.channel_id,
              displayName: `#${r.channel_id}`,
            });
          } else if (r.dm_recipient_id) {
            const peerId = r.sender_id === user?.id ? r.dm_recipient_id : r.sender_id;
            handleSelectChat({
              type: 'dm',
              id: peerId,
              name: r.sender_username,
              displayName: `@${r.sender_username}`,
            });
          }
          setTimeout(() => setHighlightMessageId(r.id), 300);
        }}
        onClose={() => setIsDeepSearchOpen(false)}
      />

      {/* Saved Messages Reminder Alert */}
      {reminderToast && (
        <div className="fixed top-12 right-6 z-50 w-72 rounded-xl bg-[#252526] border border-[#cca700]/60 shadow-2xl p-3 flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-[#cca700]">Saved Messages Reminder</div>
            <div className="text-xs text-[#cccccc] mt-0.5 font-vscode-code">
              {reminderToast.content}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReminderToast(null)}
            className="text-[#858585] hover:text-[#cccccc] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Secret Chat Blur-on-Unfocus Protection */}
      {isSecretMode && isWindowBlurred && (
        <div className="fixed inset-0 z-[98] bg-[#181818]/80 backdrop-blur-xl flex items-center justify-center pointer-events-none">
          <div className="px-4 py-2 rounded-xl bg-[#252526] border border-[#89d185]/40 text-xs font-vscode-code text-[#89d185] flex items-center gap-2">
            <Lock className="w-4 h-4" />
            <span>Secret Chat hidden while window is unfocused</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
