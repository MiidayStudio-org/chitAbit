import { resolveUploadUrl } from '../../utils/authFetch';
import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Message, User, ActiveChat, LiveDraft } from '../../types';
import { DualIdentityAvatar } from './DualIdentityAvatar';
import { ProfileModalUser } from './UserProfileModal';
import { HighlightedMessageBody } from './HighlightedMessageBody';
import { WaveformAudioPlayer } from './VoiceVideoRecorder';
import { StickerBubbleCard, STICKER_PREFIX } from './StickerPicker';
import { PollBubbleCard } from './PollBubbleCard';
import { Socket } from 'socket.io-client';
import {
  formatTime,
  getDateDividerLabel,
} from '../../utils/chatUtils';
import {
  ThumbsUp,
  Bug,
  Code2,
  Reply,
  Edit2,
  Trash2,
  Download,
  File,
  Check,
  CheckCheck,
  Sparkles,
  Bookmark,
  Copy,
  AlertCircle,
  Loader2,
  ExternalLink,
  MessageSquare,
  Pin,
  BellOff,
  Lock,
  Forward,
  Quote,
} from 'lucide-react';

export type WallpaperMode = 'dots' | 'grid' | 'void';

export interface ChannelReader {
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarUrl?: string | null;
  fileIcon?: string;
  lastReadAt: number;
}

export interface EditorMessageFeedProps {
  activeChat: ActiveChat | null;
  messages: Message[];
  currentUser: User | null;
  typingUsers: string[];
  isBotTyping: boolean;
  isLightMode?: boolean;
  colorTheme?: string;
  highlightAllMessages?: boolean;
  liveDrafts?: LiveDraft[];
  shareLiveTyping?: boolean;
  unreadCount?: number;
  highlightMessageId?: string | null;
  wallpaperMode?: WallpaperMode;
  pinnedMessageIds?: Set<string>;
  onTogglePin?: (message: Message) => void;
  onHighlightMessage?: (messageId: string) => void;
  onEdit: (messageId: string, currentContent: string) => void;
  onDelete: (messageId: string) => void;
  onDeleteForMe?: (messageId: string) => void;
  onRequestDeleteModal?: (message: Message) => void;
  onForward?: (message: Message) => void;
  onPartialQuote?: (message: Message, snippet: string) => void;
  onOpenMediaLightbox?: (item: { url: string; name: string; kind: 'image' | 'video' }) => void;
  onHashtagClick?: (hashtag: string) => void;
  socket?: Socket | null;
  channelReaders?: ChannelReader[];
  onToggleReaction: (messageId: string, emoji: string) => void;
  onAskBot?: (query: string) => void;
  onReply?: (message: Message) => void;
  onRetryMessage?: (message: Message) => void;
  onLoadOlderMessages?: () => void;
  hasMoreOlderMessages?: boolean;
  onOpenUserProfile?: (user: ProfileModalUser) => void;
}

function extractFirstUrl(text: string): string | null {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s<>"'`)]+/i);
  return match ? match[0] : null;
}

const CHANNEL_USER_PALETTE = [
  '#3794ff',
  '#89d185',
  '#cca700',
  '#f48771',
  '#4ec9b0',
  '#c586c0',
  '#ce9178',
  '#dcdcaa',
];

function getSenderAccentColor(senderKey: string, isMe: boolean, isChannel: boolean): string {
  if (!isChannel) {
    return isMe ? '#3794ff' : '#89d185';
  }
  let hash = 0;
  for (let i = 0; i < senderKey.length; i++) {
    hash = (hash * 31 + senderKey.charCodeAt(i)) >>> 0;
  }
  return CHANNEL_USER_PALETTE[hash % CHANNEL_USER_PALETTE.length];
}

const LinkPreviewCard: React.FC<{ url: string }> = ({ url }) => {
  const [preview, setPreview] = useState<{
    title?: string;
    description?: string;
    image?: string;
    siteName?: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/media/preview?url=${encodeURIComponent(url)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d.preview && (d.preview.title || d.preview.description || d.preview.image)) {
          setPreview(d.preview);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!preview) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="mt-2 mb-1 max-w-md flex flex-col sm:flex-row gap-2.5 p-2.5 rounded-xl bg-[#090A0E]/80 border border-white/10 hover:border-[#00F0FF]/40 transition-colors group text-left no-underline block"
    >
      {preview.image && (
        <img
          src={preview.image}
          alt={preview.title || 'preview'}
          className="w-full sm:w-24 h-16 object-cover rounded-lg flex-shrink-0 border border-white/10"
        />
      )}
      <div className="min-w-0 flex-1">
        {preview.siteName && (
          <div className="text-[10px] text-[#00F0FF] font-semibold uppercase tracking-wider mb-0.5 flex items-center gap-1">
            <span>{preview.siteName}</span>
            <ExternalLink className="w-2.5 h-2.5 opacity-70" />
          </div>
        )}
        {preview.title && (
          <div className="text-xs font-semibold text-[#E5E7EB] group-hover:text-white line-clamp-1">
            {preview.title}
          </div>
        )}
        {preview.description && (
          <div className="text-[11px] text-[#8B919E] line-clamp-2 mt-0.5 leading-snug">
            {preview.description}
          </div>
        )}
      </div>
    </a>
  );
};

const REACTION_ICON_MAP: Record<string, React.ReactNode> = {
  check: <Check className="w-3 h-3" />,
  upvote: <ThumbsUp className="w-3 h-3" />,
  bug: <Bug className="w-3 h-3" />,
  code: <Code2 className="w-3 h-3" />,
};

export const EditorMessageFeed: React.FC<EditorMessageFeedProps> = ({
  activeChat,
  messages,
  currentUser,
  typingUsers,
  isBotTyping,
  isLightMode = false,
  colorTheme = 'dark-plus',
  highlightAllMessages = true,
  liveDrafts = [],
  shareLiveTyping = true,
  unreadCount = 0,
  highlightMessageId = null,
  wallpaperMode = 'dots',
  pinnedMessageIds,
  onTogglePin,
  onHighlightMessage,
  onEdit,
  onDelete,
  onDeleteForMe,
  onRequestDeleteModal,
  onForward,
  onPartialQuote,
  onOpenMediaLightbox,
  onHashtagClick,
  socket,
  channelReaders = [],
  onToggleReaction,
  onAskBot,
  onReply,
  onRetryMessage,
  onLoadOlderMessages,
  hasMoreOlderMessages = false,
  onOpenUserProfile,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const feedScrollRef = useRef<HTMLDivElement>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openReadersMsgId, setOpenReadersMsgId] = useState<string | null>(null);
  const [selectionQuote, setSelectionQuote] = useState<{
    x: number;
    y: number;
    snippet: string;
    msg: Message;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    msg: Message;
    actualBody: string;
  } | null>(null);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('chatabit_bookmarks');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

  useEffect(() => {
    if (!openReadersMsgId) return;
    const close = () => setOpenReadersMsgId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openReadersMsgId]);

  const toggleBookmark = (msgId: string) => {
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      try {
        localStorage.setItem('chatabit_bookmarks', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const handleCopyMessage = (msgId: string, content: string) => {
    navigator.clipboard.writeText(content).then(() => {
      setCopiedId(msgId);
      setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 1500);
    });
  };

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [contextMenu]);

  const scrollToReplyTarget = (quoteText: string, explicitId?: string) => {
    let targetId = explicitId;
    if (!targetId) {
      const colonIdx = quoteText.indexOf(': ');
      const targetSender = quoteText.startsWith('@') && colonIdx > 0 ? quoteText.slice(1, colonIdx) : null;
      const snippet = colonIdx > 0 ? quoteText.slice(colonIdx + 2).trim() : quoteText.trim();
      const match = messages.find(
        (m) =>
          (!targetSender || m.sender_username === targetSender) &&
          snippet.length > 0 &&
          m.content.includes(snippet.slice(0, 30))
      );
      if (match) targetId = match.id;
    }
    if (targetId) {
      const el = document.getElementById(`msg-${targetId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onHighlightMessage?.(targetId);
    }
  };

  useEffect(() => {
    if (!highlightMessageId) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, typingUsers.length, isBotTyping, liveDrafts.length, highlightMessageId]);

  useEffect(() => {
    if (highlightMessageId) {
      const el = document.getElementById(`msg-${highlightMessageId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [highlightMessageId, messages]);

  const activeDrafts = useMemo(() => {
    if (!shareLiveTyping || !activeChat) return [];
    return liveDrafts.filter((d) => {
      if (d.senderId === currentUser?.id) return false;
      if (activeChat.type === 'channel') return d.channelId === activeChat.id;
      return d.senderId === activeChat.id && d.dmRecipientId === currentUser?.id;
    });
  }, [liveDrafts, activeChat, currentUser?.id, shareLiveTyping]);

  const visibleDrafts = activeDrafts.slice(0, 3);
  const overflowDraftCount = Math.max(0, activeDrafts.length - 3);
  const draftSenderNames = new Set(activeDrafts.map((d) => d.senderUsername));
  const nonDraftTypingUsers = typingUsers.filter((u) => !draftSenderNames.has(u));

  const firstUnreadIdx = useMemo(() => {
    if (!unreadCount || unreadCount <= 0 || messages.length === 0) return -1;
    return Math.max(0, messages.length - unreadCount);
  }, [unreadCount, messages.length]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop < 40 && hasMoreOlderMessages && !isLoadingOlder && onLoadOlderMessages) {
      setIsLoadingOlder(true);
      onLoadOlderMessages();
      setTimeout(() => setIsLoadingOlder(false), 1000);
    }
  };

  const openProfileForMsg = (msg: Message, isMe: boolean) => {
    if (!onOpenUserProfile) return;
    if (isMe && currentUser) {
      onOpenUserProfile({
        id: currentUser.id,
        username: currentUser.username,
        displayName: currentUser.displayName,
        avatarUrl: currentUser.avatarUrl,
        fileIcon: currentUser.fileIcon,
        status: currentUser.status,
        bio: currentUser.bio,
      });
    } else {
      onOpenUserProfile({
        id: msg.sender_id,
        username: msg.sender_username,
        displayName: msg.sender_display_name,
        avatarUrl: msg.sender_avatar_url,
        fileIcon: msg.sender_file_icon || 'ts',
        isBot: msg.sender_is_bot,
        role: msg.sender_role,
      });
    }
  };

  const wallpaperStyle: React.CSSProperties =
    wallpaperMode === 'dots'
      ? {
          backgroundImage:
            'repeating-linear-gradient(to right, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 32px), radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px)',
          backgroundSize: '32px 100%, 24px 24px',
        }
      : wallpaperMode === 'grid'
      ? {
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }
      : {
          backgroundImage:
            'repeating-linear-gradient(to right, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 32px)',
          backgroundSize: '32px 100%',
        };

  return (
    <div className="flex-1 flex overflow-hidden bg-[var(--vscode-editor-bg)] relative" style={wallpaperStyle}>
      {/* Subtle VS Code Left Line-Number Gutter */}
      <div
        aria-hidden="true"
        className="hidden sm:flex flex-col w-12 py-4 pr-3 text-right font-mono text-[11px] leading-6 text-white/[0.14] select-none pointer-events-none flex-shrink-0 overflow-hidden"
      >
        {Array.from({ length: 42 }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>

      {/* Subtle Centered Keybinding Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 flex flex-col items-center justify-center opacity-[0.035] font-mono text-xs text-white gap-1.5"
      >
        <div className="text-sm font-semibold tracking-widest uppercase">chitAbit Editor</div>
        <div>Ctrl+K Command Palette • Type / for code</div>
      </div>

      <div
        ref={feedScrollRef}
        onScroll={handleScroll}
        className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 py-4 select-text text-[14px]"
      >
        <div className="max-w-3xl mx-auto w-full flex flex-col">
        {hasMoreOlderMessages && (
          <div className="flex justify-center py-2 mb-2">
            <button
              type="button"
              onClick={() => {
                setIsLoadingOlder(true);
                onLoadOlderMessages?.();
                setTimeout(() => setIsLoadingOlder(false), 800);
              }}
              disabled={isLoadingOlder}
              className="px-3.5 py-1 rounded-full bg-[#111318] hover:bg-[#161922] border border-white/[0.08] text-[11px] font-medium text-[#8B919E] hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {isLoadingOlder && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>{isLoadingOlder ? 'Loading earlier messages...' : 'Load earlier messages'}</span>
            </button>
          </div>
        )}

        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center py-20 select-none">
            <img
              src="/logo.jpg"
              alt="chitAbit"
              className="w-12 h-12 rounded-xl object-cover mb-3"
            />
            <h3 className="text-[15px] font-semibold text-white mb-1">
              {activeChat?.type === 'channel' ? `#${activeChat.name}` : activeChat?.displayName || activeChat?.name}
            </h3>
            <p className="text-[13px] text-[#6B7280] max-w-sm">
              {activeChat?.description || 'No messages yet. Start the conversation below.'}
            </p>
          </div>
        )}

        {messages.map((msg, idx) => {
          const prevMsg = idx > 0 ? messages[idx - 1] : null;
          const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;
          const currLabel = getDateDividerLabel(msg.created_at);
          const prevLabel = prevMsg ? getDateDividerLabel(prevMsg.created_at) : null;
          const nextLabel = nextMsg ? getDateDividerLabel(nextMsg.created_at) : null;
          const showDateDivider = currLabel !== prevLabel;

          const isMe = msg.sender_id === currentUser?.id;
          const accentColor = getSenderAccentColor(
            msg.sender_id || msg.sender_username,
            isMe,
            activeChat?.type === 'channel'
          );
          const isSameSenderAsPrev =
            Boolean(prevMsg) &&
            !showDateDivider &&
            prevMsg!.sender_id === msg.sender_id &&
            !msg.deleted_at &&
            !prevMsg!.deleted_at &&
            msg.created_at - prevMsg!.created_at < 5 * 60 * 1000;

          const isSameSenderAsNext =
            Boolean(nextMsg) &&
            currLabel === nextLabel &&
            nextMsg!.sender_id === msg.sender_id &&
            !msg.deleted_at &&
            !nextMsg!.deleted_at &&
            nextMsg!.created_at - msg.created_at < 5 * 60 * 1000;

          const bubbleRadiusClass = isMe
            ? isSameSenderAsPrev && isSameSenderAsNext
              ? 'rounded-2xl rounded-r-md'
              : isSameSenderAsPrev
              ? 'rounded-2xl rounded-tr-md'
              : isSameSenderAsNext
              ? 'rounded-2xl rounded-br-md rounded-tr-sm'
              : 'rounded-2xl rounded-tr-sm'
            : isSameSenderAsPrev && isSameSenderAsNext
            ? 'rounded-2xl rounded-l-md'
            : isSameSenderAsPrev
            ? 'rounded-2xl rounded-tl-md'
            : isSameSenderAsNext
            ? 'rounded-2xl rounded-bl-md rounded-tl-sm'
            : 'rounded-2xl rounded-tl-sm';

          const isHovered = hoveredId === msg.id;
          const isHighlighted = highlightMessageId === msg.id;
          const isBookmarked = bookmarkedIds.has(msg.id);
          const isDeleted = Boolean(msg.deleted_at);
          const firstUrl = !isDeleted ? extractFirstUrl(msg.content) : null;
          const msgLang = msg.message_language || msg.sender_message_language || 'typescript';

          // Parse quoted reply block if message starts with `> `
          let replyQuote: string | null = null;
          let actualBody = msg.content;
          if (!isDeleted && msg.content.startsWith('> ')) {
            const lines = msg.content.split('\n');
            if (lines.length > 1) {
              replyQuote = lines[0].slice(2);
              actualBody = lines.slice(1).join('\n').trim();
            }
          }

          return (
            <React.Fragment key={msg.id}>
              {/* Date Divider */}
              {showDateDivider && (
                <div className="flex justify-center my-4 select-none">
                  <span className="text-[12px] font-vscode-code text-[#6A9955] tracking-wide">
                    {currLabel}
                  </span>
                </div>
              )}

              {/* Unread Banner */}
              {idx === firstUnreadIdx && unreadCount > 0 && (
                <div className="flex items-center gap-3 my-3 select-none">
                  <div className="flex-1 h-px bg-[#10B981]/40" />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#10B981] px-2.5 py-0.5 rounded-full bg-[#10B981]/10 border border-[#10B981]/25">
                    {unreadCount} Unread
                  </span>
                  <div className="flex-1 h-px bg-[#10B981]/40" />
                </div>
              )}

              {/* Bilateral Message Row */}
              <div
                id={`msg-${msg.id}`}
                onMouseEnter={() => setHoveredId(msg.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`group relative flex items-end gap-2.5 ${
                  isMe ? 'justify-end' : 'justify-start'
                } ${isSameSenderAsPrev ? 'mt-1' : 'mt-3'}`}
              >
                {/* Incoming Avatar (Left side, shown on first/non-grouped or bottom of group) */}
                {!isMe && (
                  <div className="w-8 flex-shrink-0 flex items-end justify-center">
                    {!isSameSenderAsPrev ? (
                      <div
                        className="cursor-pointer"
                        onClick={() => openProfileForMsg(msg, false)}
                        title={`View @${msg.sender_username}'s profile`}
                      >
                        <DualIdentityAvatar
                          avatarUrl={msg.sender_avatar_url || null}
                          fileIcon={msg.sender_file_icon || 'ts'}
                          isBot={msg.sender_is_bot}
                          size={32}
                          alt={msg.sender_username}
                        />
                      </div>
                    ) : (
                      <div className="w-8" />
                    )}
                  </div>
                )}

                {/* Message Column: @username above -> Bubble -> Timestamp below */}
                <div
                  className={`flex flex-col max-w-[82%] sm:max-w-[70%] ${
                    isMe ? 'items-end' : 'items-start'
                  }`}
                >
                  {/* @username Header ABOVE Incoming Bubble (hidden within 5-min group) */}
                  {!isMe && !isSameSenderAsPrev && (
                    <div className="flex items-center gap-1.5 mb-1 px-1 select-none">
                      <button
                        type="button"
                        onClick={() => openProfileForMsg(msg, false)}
                        style={{ color: msg.sender_is_bot ? '#3794ff' : accentColor }}
                        className="text-[12px] font-semibold font-vscode-code hover:underline cursor-pointer"
                      >
                        @{msg.sender_username}
                      </button>
                      {msg.sender_is_bot && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#007acc]/20 text-[#3794ff] font-mono uppercase">
                          AI
                        </span>
                      )}
                    </div>
                  )}

                  {/* Message Box: Left Accent Line + Right Shadow */}
                  <div
                    onContextMenu={(e) => {
                      if (isDeleted) return;
                      e.preventDefault();
                      setContextMenu({
                        x: Math.min(e.clientX, window.innerWidth - 200),
                        y: Math.min(e.clientY, window.innerHeight - 240),
                        msg,
                        actualBody,
                      });
                    }}
                    style={{
                      borderLeftColor: accentColor,
                      boxShadow: `inset 12px 0 18px -12px ${accentColor}75`,
                    }}
                    className={`relative w-full px-3.5 py-2 border-l-[3px] text-[#cccccc] transition-all ${
                      isMe ? 'bg-white/[0.04]' : 'bg-[#252526]/85'
                    } ${
                      isHighlighted ? 'ring-1 ring-[#007acc]' : ''
                    } ${
                      pinnedMessageIds?.has(msg.id) || isBookmarked ? 'ring-1 ring-[#cca700]/60' : ''
                    }`}
                  >
                  {/* Floating Action Pill on Hover */}
                  {!isDeleted && isHovered && (
                    <div
                      className={`absolute -top-8 ${
                        isMe ? 'right-0' : 'left-0'
                      } flex items-center gap-0.5 bg-[#161922] border border-white/10 shadow-2xl rounded-xl p-1 z-20`}
                    >
                      <button
                        type="button"
                        title="Check / Resolved"
                        onClick={() => onToggleReaction(msg.id, 'check')}
                        className="p-1.5 rounded-lg text-[#8B919E] hover:text-[#10B981] hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Upvote"
                        onClick={() => onToggleReaction(msg.id, 'upvote')}
                        className="p-1.5 rounded-lg text-[#8B919E] hover:text-[#00F0FF] hover:bg-white/[0.06] cursor-pointer"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Flag Bug"
                        onClick={() => onToggleReaction(msg.id, 'bug')}
                        className="p-1.5 rounded-lg text-[#8B919E] hover:text-amber-400 hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Bug className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Clean Code"
                        onClick={() => onToggleReaction(msg.id, 'code')}
                        className="p-1.5 rounded-lg text-[#8B919E] hover:text-[#00F0FF] hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                      </button>

                      <span className="w-px h-3.5 bg-white/10 mx-0.5" />

                      {onReply && (
                        <button
                          type="button"
                          title="Reply"
                          onClick={() => onReply(msg)}
                          className="p-1.5 rounded-lg text-[#8B919E] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        title="Copy"
                        onClick={() => handleCopyMessage(msg.id, actualBody)}
                        className="p-1.5 rounded-lg text-[#8B919E] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-[#10B981]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {onTogglePin && (
                        <button
                          type="button"
                          title={pinnedMessageIds?.has(msg.id) ? 'Unpin from top' : 'Pin to top'}
                          onClick={() => onTogglePin(msg)}
                          className={`p-1.5 rounded-lg hover:bg-white/[0.06] cursor-pointer ${
                            pinnedMessageIds?.has(msg.id)
                              ? 'text-[#007acc]'
                              : 'text-[#8B919E] hover:text-[#007acc]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        title={isBookmarked ? 'Remove bookmark' : 'Bookmark'}
                        onClick={() => toggleBookmark(msg.id)}
                        className={`p-1.5 rounded-lg hover:bg-white/[0.06] cursor-pointer ${
                          isBookmarked ? 'text-amber-400' : 'text-[#8B919E] hover:text-amber-400'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                      </button>
                      {onAskBot && !msg.sender_is_bot && (
                        <button
                          type="button"
                          title="Ask DevBot"
                          onClick={() => onAskBot(msg.content)}
                          className="p-1.5 rounded-lg text-[#8B919E] hover:text-[#00F0FF] hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isMe && (
                        <>
                          <button
                            type="button"
                            title="Edit"
                            onClick={() => onEdit(msg.id, msg.content)}
                            className="p-1.5 rounded-lg text-[#8B919E] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete"
                            onClick={() => onDelete(msg.id)}
                            className="p-1.5 rounded-lg text-[#8B919E] hover:text-red-400 hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Telegram-Style Quoted Reply Bar Inside Bubble (Click to scroll to original) */}
                  {replyQuote && (
                    <button
                      type="button"
                      onClick={() => scrollToReplyTarget(replyQuote!, msg.reply_to?.id)}
                      title="Jump to original message"
                      className="w-full text-left mb-1.5 pl-2.5 py-1 pr-2 rounded-lg bg-[#181818]/60 hover:bg-[#181818]/90 border-l-2 border-[#007acc] text-[12px] text-[#9d9d9d] truncate cursor-pointer transition-colors block"
                    >
                      {replyQuote}
                    </button>
                  )}

                  {/* Message Body / Developer Code Bubble */}
                  {isDeleted ? (
                    <div className="italic text-[#6B7280] text-[13px] select-none">
                      Message deleted
                    </div>
                  ) : (() => {
                    const isSilent = actualBody.startsWith('__SILENT__:');
                    const cleanText = isSilent ? actualBody.slice('__SILENT__:'.length) : actualBody;

                    if (cleanText.startsWith(STICKER_PREFIX)) {
                      const stickerId = cleanText.slice(STICKER_PREFIX.length).trim();
                      return (
                        <div>
                          {isSilent && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#858585] mb-1 font-vscode-code">
                              <BellOff className="w-2.5 h-2.5" /> silent
                            </span>
                          )}
                          <StickerBubbleCard stickerId={stickerId} />
                        </div>
                      );
                    }

                    if (cleanText.startsWith('__VOICE__:') && msg.attachment_url) {
                      const parts = cleanText.split(':');
                      const durationSec = Number(parts[1]) || 0;
                      let waveform: number[] = [];
                      try {
                        waveform = JSON.parse(parts.slice(2).join(':') || '[]');
                      } catch {
                        waveform = [];
                      }
                      return (
                        <WaveformAudioPlayer
                          src={resolveUploadUrl(msg.attachment_url)}
                          durationSec={durationSec}
                          waveform={waveform}
                        />
                      );
                    }

                    if (cleanText.startsWith('__VIDEO_NOTE__:') && msg.attachment_url) {
                      const durationSec = Number(cleanText.split(':')[1]) || 0;
                      return (
                        <div className="flex flex-col items-start gap-1">
                          <div className="relative w-44 h-44 rounded-full overflow-hidden border-2 border-[#007acc]/60 bg-[#181818]">
                            <video
                              src={resolveUploadUrl(msg.attachment_url)}
                              controls
                              playsInline
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#181818]/80 text-[10px] font-vscode-code text-[#cccccc]">
                              {durationSec}s
                            </span>
                          </div>
                        </div>
                      );
                    }

                    if (cleanText.startsWith('__POLL__:')) {
                      const pollId = cleanText.slice('__POLL__:'.length).trim();
                      return <PollBubbleCard pollId={pollId} socket={socket} />;
                    }

                    const isE2ee = cleanText.startsWith('__E2EE__:');
                    const isForwarded = cleanText.startsWith('__FWD__:');
                    let displayText = cleanText;
                    let fwdLabel = '';
                    if (isForwarded) {
                      const sepIdx = cleanText.indexOf('|');
                      if (sepIdx !== -1) {
                        fwdLabel = cleanText.slice('__FWD__:'.length, sepIdx);
                        displayText = cleanText.slice(sepIdx + 1);
                      }
                    }

                    return (
                      <div
                        className="leading-relaxed break-words font-vscode-code text-[13px]"
                        onMouseUp={(e) => {
                          if (!onPartialQuote) return;
                          const sel = window.getSelection()?.toString().trim();
                          if (sel && sel.length >= 2) {
                            setSelectionQuote({
                              x: e.clientX,
                              y: e.clientY - 36,
                              snippet: sel.slice(0, 120),
                              msg,
                            });
                          } else {
                            setSelectionQuote(null);
                          }
                        }}
                      >
                        {(isSilent || isE2ee || isForwarded) && (
                          <div className="flex items-center gap-2 mb-1 text-[10px] text-[#858585]">
                            {isForwarded && (
                              <span className="inline-flex items-center gap-1 text-[#3794ff]">
                                <Forward className="w-2.5 h-2.5" /> Forwarded from {fwdLabel}
                              </span>
                            )}
                            {isSilent && (
                              <span className="inline-flex items-center gap-1">
                                <BellOff className="w-2.5 h-2.5" /> silent
                              </span>
                            )}
                            {isE2ee && (
                              <span className="inline-flex items-center gap-1 text-[#89d185]">
                                <Lock className="w-2.5 h-2.5" /> E2EE
                              </span>
                            )}
                          </div>
                        )}
                        <HighlightedMessageBody
                          rawContent={displayText}
                          messageLanguage={msgLang}
                          theme={colorTheme}
                          highlightAllMessages={highlightAllMessages}
                          onAskBot={onAskBot}
                          onHashtagClick={onHashtagClick}
                          isLightMode={isLightMode}
                        />

                        {firstUrl && <LinkPreviewCard url={firstUrl} />}
                      </div>
                    );
                  })()}

                  {/* File Attachment */}
                  {!isDeleted && msg.attachment_url && !actualBody.startsWith('__VOICE__:') && !actualBody.startsWith('__VIDEO_NOTE__:') && (
                    <div className="mt-2">
                      {msg.attachment_type === 'image' ? (
                        <button
                          type="button"
                          onClick={() => {
                            const url = resolveUploadUrl(msg.attachment_url!);
                            if (onOpenMediaLightbox) {
                              onOpenMediaLightbox({
                                url,
                                name: msg.attachment_name || 'image',
                                kind: 'image',
                              });
                            } else {
                              window.open(url, '_blank');
                            }
                          }}
                          className="inline-block cursor-pointer"
                        >
                          <img
                            src={resolveUploadUrl(msg.attachment_url)}
                            alt={msg.attachment_name || 'attachment'}
                            className="max-w-xs sm:max-w-sm max-h-60 rounded-xl border border-white/10 object-cover hover:brightness-110 transition-all"
                          />
                        </button>
                      ) : /\.(mp4|webm|ogg)$/i.test(msg.attachment_name || msg.attachment_url) ? (
                        <button
                          type="button"
                          onClick={() => {
                            const url = resolveUploadUrl(msg.attachment_url!);
                            if (onOpenMediaLightbox) {
                              onOpenMediaLightbox({
                                url,
                                name: msg.attachment_name || 'video',
                                kind: 'video',
                              });
                            } else {
                              window.open(url, '_blank');
                            }
                          }}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/30 border border-white/10 hover:border-[#007acc]/60 text-xs text-[#E5E7EB] cursor-pointer"
                        >
                          <File className="w-3.5 h-3.5 text-[#007acc]" />
                          <span className="truncate max-w-[180px]">{msg.attachment_name || 'Video'} (Play / PiP)</span>
                        </button>
                      ) : (
                        <a
                          href={resolveUploadUrl(msg.attachment_url)}
                          download={msg.attachment_name || 'file'}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/30 border border-white/10 hover:border-[#00F0FF]/40 text-xs text-[#E5E7EB]"
                        >
                          <File className="w-3.5 h-3.5 text-[#00F0FF]" />
                          <span className="truncate max-w-[180px]">{msg.attachment_name || 'File'}</span>
                          <Download className="w-3.5 h-3.5 text-[#6B7280]" />
                        </a>
                      )}
                    </div>
                  )}

                  {/* Reactions (SVG Pills, Zero Emojis) */}
                  {!isDeleted && msg.reactions && msg.reactions.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {msg.reactions.map((r) => {
                        const iReacted = currentUser ? r.users.includes(currentUser.id) : false;
                        return (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => onToggleReaction(msg.id, r.emoji)}
                            className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                              iReacted
                                ? 'bg-[#00F0FF]/15 border-[#00F0FF]/40 text-[#00F0FF]'
                                : 'bg-black/25 border-white/10 text-[#9CA3AF] hover:text-white'
                            }`}
                          >
                            {REACTION_ICON_MAP[r.emoji] || <Check className="w-3 h-3" />}
                            <span className="font-mono">{r.count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  </div>

                  {/* Timestamp + Ticks BELOW Bubble (shown on last message of 5-min group) */}
                  {(!isSameSenderAsNext || msg.status === 'failed' || Boolean(msg.edited_at)) && (
                    <div className="mt-1 px-1 flex items-center justify-end gap-1.5 select-none">
                      {msg.edited_at && !isDeleted && (
                        <span className="text-[10px] text-[#858585] italic">edited</span>
                      )}

                      {msg.status === 'failed' ? (
                        <button
                          type="button"
                          onClick={() => onRetryMessage?.(msg)}
                          className="text-[10px] text-red-400 hover:text-red-300 flex items-center gap-1 font-medium underline cursor-pointer"
                        >
                          <AlertCircle className="w-3 h-3" />
                          <span>Failed · Retry</span>
                        </button>
                      ) : (
                        <>
                          <span className="text-[10px] text-[#858585] font-mono">
                            {formatTime(msg.created_at)}
                          </span>
                          {isMe && !isDeleted && (() => {
                            const isChannel = activeChat?.type === 'channel';
                            const isSavedSelf = activeChat?.id === currentUser?.id;
                            const isReadByOthers = isChannel
                              ? channelReaders.some(
                                  (r) => r.userId !== currentUser?.id && r.lastReadAt >= msg.created_at
                                )
                              : isSavedSelf
                              ? false
                              : Boolean(msg.read_at);

                            return (
                              <span>
                                {msg.status === 'pending' ? (
                                  <Check className="w-3 h-3 text-[#858585]" />
                                ) : isReadByOthers ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#89d185]" />
                                ) : (
                                  <Check className="w-3 h-3 text-[#858585]" />
                                )}
                              </span>
                            );
                          })()}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Channel Read-Receipt Profile Circles (4 circles + '+' popup) */}
              {activeChat?.type === 'channel' && !isDeleted && (() => {
                const msgReaders = channelReaders.filter(
                  (r) => r.userId !== msg.sender_id && r.lastReadAt >= msg.created_at
                );
                if (msgReaders.length === 0) return null;
                const visibleReaders = msgReaders.slice(0, 4);
                const extraCount = msgReaders.length - 4;
                const isPopupOpen = openReadersMsgId === msg.id;

                return (
                  <div
                    className={`relative flex items-center mt-1 ${
                      isMe ? 'justify-end pr-1' : 'justify-start pl-10'
                    }`}
                  >
                    <div className="flex items-center -space-x-1">
                      {visibleReaders.map((reader) => (
                        <div
                          key={`${msg.id}-reader-${reader.userId}`}
                          title={`Read by @${reader.username}`}
                          className="w-4 h-4 rounded-full border border-[#1e1e1e] overflow-hidden flex items-center justify-center text-[8px] font-bold text-white flex-shrink-0"
                          style={{ backgroundColor: reader.avatarColor || '#007acc' }}
                        >
                          {reader.avatarUrl ? (
                            <img
                              src={resolveUploadUrl(reader.avatarUrl)}
                              alt={reader.username}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>{reader.username.slice(0, 1).toUpperCase()}</span>
                          )}
                        </div>
                      ))}

                      {extraCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenReadersMsgId((prev) => (prev === msg.id ? null : msg.id));
                          }}
                          title={`${extraCount} more read`}
                          className="w-4 h-4 rounded-full bg-[#3c3c3c] hover:bg-[#007acc] border border-[#1e1e1e] text-[9px] font-bold text-white flex items-center justify-center cursor-pointer transition-colors"
                        >
                          +
                        </button>
                      )}
                    </div>

                    {isPopupOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute top-5 z-50 w-52 rounded-lg bg-[#252526] border border-[#3c3c3c] shadow-2xl p-2 space-y-1 ${
                          isMe ? 'right-0' : 'left-10'
                        }`}
                      >
                        <div className="px-1.5 py-0.5 text-[10px] font-vscode-code uppercase tracking-wider text-[#858585] border-b border-[#3c3c3c] flex items-center justify-between">
                          <span>Read by ({msgReaders.length})</span>
                          <button
                            type="button"
                            onClick={() => setOpenReadersMsgId(null)}
                            className="text-[#858585] hover:text-white cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                        <div className="max-h-40 overflow-y-auto space-y-1">
                          {msgReaders.map((reader) => (
                            <div
                              key={`${msg.id}-popup-${reader.userId}`}
                              className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-[#3c3c3c]/50"
                            >
                              <div
                                className="w-5 h-5 rounded-full overflow-hidden flex items-center justify-center text-[9px] font-bold text-white flex-shrink-0"
                                style={{ backgroundColor: reader.avatarColor || '#007acc' }}
                              >
                                {reader.avatarUrl ? (
                                  <img
                                    src={resolveUploadUrl(reader.avatarUrl)}
                                    alt={reader.username}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span>{reader.username.slice(0, 1).toUpperCase()}</span>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-vscode-code text-[#cccccc] truncate">
                                  @{reader.username}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </React.Fragment>
          );
        })}

        {/* Live Typing Drafts */}
        {visibleDrafts.map((draft) => (
          <div key={`draft-${draft.senderId}`} className="flex items-end gap-2.5 justify-start mt-2 opacity-80">
            <div className="w-8 flex-shrink-0">
              <DualIdentityAvatar
                fileIcon={draft.senderFileIcon || 'ts'}
                size={32}
                alt={draft.senderUsername}
              />
            </div>
            <div className="max-w-[70%] px-3.5 py-2 rounded-2xl rounded-tl-sm bg-[#111318] border border-white/[0.07]">
              <div className="text-[11px] font-semibold text-[#38BDF8] mb-0.5">
                @{draft.senderUsername} · typing...
              </div>
              <div className="text-[13px] text-[#9CA3AF] italic">
                {draft.text || '...'}
              </div>
            </div>
          </div>
        ))}

        {/* Typing Indicator */}
        {(nonDraftTypingUsers.length > 0 || isBotTyping || overflowDraftCount > 0) && (
          <div className="flex items-center gap-2 px-11 py-1.5 text-xs text-[#10B981]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            <span>
              {isBotTyping
                ? 'DevBot is thinking...'
                : `${nonDraftTypingUsers.join(', ')}${overflowDraftCount > 0 ? ` +${overflowDraftCount}` : ''} typing...`}
            </span>
          </div>
        )}

        <div ref={bottomRef} />
        </div>
      </div>

      {/* Right-Click Message Context Menu */}
      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-48 bg-[#252526] border border-[#3c3c3c] rounded-xl shadow-2xl py-1.5 text-xs text-[#cccccc] select-none"
        >
          {onReply && (
            <button
              type="button"
              onClick={() => {
                onReply(contextMenu.msg);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c]/70 flex items-center gap-2.5 cursor-pointer"
            >
              <Reply className="w-3.5 h-3.5 text-[#007acc]" />
              <span>Reply</span>
            </button>
          )}
          {onTogglePin && (
            <button
              type="button"
              onClick={() => {
                onTogglePin(contextMenu.msg);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c]/70 flex items-center gap-2.5 cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5 text-[#cca700]" />
              <span>
                {pinnedMessageIds?.has(contextMenu.msg.id) ? 'Unpin Message' : 'Pin to Top'}
              </span>
            </button>
          )}
          {onForward && (
            <button
              type="button"
              onClick={() => {
                onForward(contextMenu.msg);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c]/70 flex items-center gap-2.5 cursor-pointer"
            >
              <Forward className="w-3.5 h-3.5 text-[#3794ff]" />
              <span>Forward</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              handleCopyMessage(contextMenu.msg.id, contextMenu.actualBody);
              setContextMenu(null);
            }}
            className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c]/70 flex items-center gap-2.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[#9d9d9d]" />
            <span>Copy Text</span>
          </button>
          {onRequestDeleteModal && (
            <button
              type="button"
              onClick={() => {
                onRequestDeleteModal(contextMenu.msg);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c]/70 text-[#f48771] flex items-center gap-2.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete...</span>
            </button>
          )}
          {contextMenu.msg.sender_id === currentUser?.id && (
            <>
              <div className="my-1 h-px bg-[#3c3c3c]" />
              <button
                type="button"
                onClick={() => {
                  onEdit(contextMenu.msg.id, contextMenu.msg.content);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c]/70 flex items-center gap-2.5 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5 text-[#3794ff]" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(contextMenu.msg.id);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c]/70 text-[#f48771] flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete for everyone</span>
              </button>
            </>
          )}
          {onDeleteForMe && (
            <button
              type="button"
              onClick={() => {
                onDeleteForMe(contextMenu.msg.id);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c]/70 text-[#f48771]/80 flex items-center gap-2.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete for me</span>
            </button>
          )}
        </div>
      )}
        {/* Floating Partial-Selection Quote Button */}
      {selectionQuote && onPartialQuote && (
        <button
          type="button"
          onClick={() => {
            onPartialQuote(selectionQuote.msg, selectionQuote.snippet);
            setSelectionQuote(null);
            window.getSelection()?.removeAllRanges();
          }}
          style={{ left: Math.max(16, selectionQuote.x), top: Math.max(16, selectionQuote.y) }}
          className="fixed z-50 px-2.5 py-1 rounded-lg bg-[#007acc] text-white text-xs font-semibold shadow-xl flex items-center gap-1 cursor-pointer hover:brightness-110"
        >
          <Quote className="w-3 h-3" />
          <span>Quote</span>
        </button>
      )}

      {/* Subtle 48px VS Code Minimap Strip */}
      <div
        aria-hidden="true"
        className="hidden xl:flex flex-col gap-1 w-12 py-4 px-2 bg-black/10 pointer-events-none select-none flex-shrink-0 overflow-hidden"
      >
        {messages.slice(-45).map((m) => {
          const isMine = m.sender_id === currentUser?.id;
          const isPoll = m.content.startsWith('__POLL__:');
          return (
            <div
              key={`map-${m.id}`}
              className={`h-1 rounded-xs ${
                isPoll
                  ? 'bg-[#cca700]/45 w-full'
                  : isMine
                  ? 'bg-[#3794ff]/40 ml-auto w-3/4'
                  : 'bg-white/20 w-4/5'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};
