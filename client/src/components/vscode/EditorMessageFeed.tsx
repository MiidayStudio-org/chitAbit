import { resolveUploadUrl } from '../../utils/authFetch';
import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Message, User, ActiveChat, LiveDraft } from '../../types';
import { DualIdentityAvatar } from './DualIdentityAvatar';
import { ProfileModalUser } from './UserProfileModal';
import { HighlightedMessageBody } from './HighlightedMessageBody';
import {
  formatTime,
  getDateDividerLabel,
} from '../../utils/chatUtils';
import {
  ThumbsUp,
  Reply,
  Edit2,
  Trash2,
  Download,
  File,
  Check,
  Sparkles,
  Bookmark,
  Copy,
  AlertCircle,
  Loader2,
  ExternalLink,
  MessageSquare,
} from 'lucide-react';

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
  onEdit: (messageId: string, currentContent: string) => void;
  onDelete: (messageId: string) => void;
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
      className="mt-2 mb-1 max-w-lg flex flex-col sm:flex-row gap-3 p-3 rounded-xl bg-[#111318] border border-white/[0.07] hover:border-[#00F0FF]/40 transition-colors group text-left no-underline block"
    >
      {preview.image && (
        <img
          src={preview.image}
          alt={preview.title || 'preview'}
          className="w-full sm:w-28 h-20 object-cover rounded-lg flex-shrink-0 border border-white/10"
        />
      )}
      <div className="min-w-0 flex-1 flex flex-col justify-between">
        <div>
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
      </div>
    </a>
  );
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
  onEdit,
  onDelete,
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
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('chatabit_bookmarks');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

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

  return (
    <div className="flex-1 flex overflow-hidden bg-[#090A0D]">
      <div
        ref={feedScrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-0.5 select-text text-[14px]"
      >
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
              className="px-3 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-medium text-[#8B919E] hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {isLoadingOlder && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>{isLoadingOlder ? 'Loading earlier messages...' : 'Load earlier messages'}</span>
            </button>
          </div>
        )}

        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center py-20 select-none">
            <div className="w-11 h-11 rounded-2xl bg-[#111318] border border-white/[0.08] flex items-center justify-center mb-3 text-[#00F0FF]">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h3 className="text-[15px] font-semibold text-white mb-1">
              {activeChat?.type === 'channel' ? `#${activeChat.name}` : activeChat?.displayName || activeChat?.name}
            </h3>
            <p className="text-[13px] text-[#6B7280] max-w-sm">
              {activeChat?.description || 'This is the beginning of your conversation. Send a message or share a code snippet below.'}
            </p>
          </div>
        )}

        {messages.map((msg, idx) => {
          const prevMsg = idx > 0 ? messages[idx - 1] : null;
          const currLabel = getDateDividerLabel(msg.created_at);
          const prevLabel = prevMsg ? getDateDividerLabel(prevMsg.created_at) : null;
          const showDateDivider = currLabel !== prevLabel;

          // Group consecutive messages from the same sender within 5 minutes on the same date
          const isGrouped =
            Boolean(prevMsg) &&
            !showDateDivider &&
            prevMsg!.sender_id === msg.sender_id &&
            !msg.deleted_at &&
            !prevMsg!.deleted_at &&
            msg.created_at - prevMsg!.created_at < 5 * 60 * 1000;

          const isMe = msg.sender_id === currentUser?.id;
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
              {/* Clean Date Divider */}
              {showDateDivider && (
                <div className="flex items-center gap-3 my-5 select-none">
                  <div className="flex-1 h-px bg-white/[0.06]" />
                  <span className="text-[11px] font-medium text-[#6B7280] px-2.5 py-0.5 rounded-full bg-[#111318] border border-white/[0.06]">
                    {currLabel}
                  </span>
                  <div className="flex-1 h-px bg-white/[0.06]" />
                </div>
              )}

              {/* New Unread Messages Banner */}
              {idx === firstUnreadIdx && unreadCount > 0 && (
                <div className="flex items-center gap-3 my-3 select-none">
                  <div className="flex-1 h-px bg-[#00F0FF]/40" />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#00F0FF] px-2.5 py-0.5 rounded-full bg-[#00F0FF]/10 border border-[#00F0FF]/25">
                    {unreadCount} New Message{unreadCount > 1 ? 's' : ''}
                  </span>
                  <div className="flex-1 h-px bg-[#00F0FF]/40" />
                </div>
              )}

              <div
                id={`msg-${msg.id}`}
                onMouseEnter={() => setHoveredId(msg.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`group relative flex items-start gap-3 px-3 rounded-xl transition-colors duration-150 ${
                  isGrouped ? 'py-0.5' : 'pt-2.5 pb-1 mt-1'
                } ${
                  isHighlighted
                    ? 'bg-[#00F0FF]/10 ring-1 ring-[#00F0FF]/30'
                    : isBookmarked
                    ? 'bg-amber-500/[0.05] border-l-2 border-amber-400/60'
                    : 'hover:bg-white/[0.025]'
                }`}
              >
                {/* Left Column: Avatar (if first in group) or subtle hover timestamp (if grouped) */}
                {!isGrouped ? (
                  <div
                    className="mt-0.5 flex-shrink-0 cursor-pointer"
                    onClick={() => openProfileForMsg(msg, isMe)}
                    title={`View @${msg.sender_username}'s profile`}
                  >
                    <DualIdentityAvatar
                      avatarUrl={isMe ? (currentUser?.avatarUrl || null) : (msg.sender_avatar_url || null)}
                      fileIcon={isMe ? (currentUser?.fileIcon || msg.sender_file_icon || 'ts') : (msg.sender_file_icon || 'ts')}
                      isBot={msg.sender_is_bot}
                      size={32}
                      alt={msg.sender_username}
                    />
                  </div>
                ) : (
                  <div className="w-8 flex-shrink-0 flex items-center justify-end pr-0.5 select-none">
                    <span className="text-[10px] text-[#525866] opacity-0 group-hover:opacity-100 transition-opacity font-mono">
                      {formatTime(msg.created_at).replace(/ (AM|PM)/, '')}
                    </span>
                  </div>
                )}

                {/* Main Content Column */}
                <div className="flex-1 min-w-0">
                  {!isGrouped && (
                    <div className="flex items-center gap-2 mb-0.5 select-none">
                      <button
                        type="button"
                        onClick={() => openProfileForMsg(msg, isMe)}
                        className={`text-[13px] font-semibold cursor-pointer hover:underline ${
                          msg.sender_is_bot
                            ? 'text-[#00F0FF]'
                            : isMe
                            ? 'text-white'
                            : 'text-[#E5E7EB]'
                        }`}
                      >
                        {msg.sender_display_name || msg.sender_username}
                      </button>

                      {msg.sender_is_bot && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#00F0FF]/15 text-[#00F0FF] flex items-center gap-1 font-mono font-medium">
                          <Sparkles className="w-2.5 h-2.5" />
                          AI
                        </span>
                      )}

                      <span className="text-[11px] text-[#6B7280] font-normal">
                        {formatTime(msg.created_at)}
                      </span>

                      {msg.edited_at && !isDeleted && (
                        <span className="text-[10px] text-[#6B7280] italic">(edited)</span>
                      )}

                      {/* Optimistic Delivery Indicators */}
                      {msg.status === 'pending' && (
                        <span className="text-[11px] text-[#6B7280] flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin text-[#00F0FF]" />
                          <span>Sending...</span>
                        </span>
                      )}

                      {msg.status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => onRetryMessage?.(msg)}
                          className="text-[11px] text-red-400 hover:text-red-300 flex items-center gap-1 font-medium underline cursor-pointer"
                        >
                          <AlertCircle className="w-3 h-3" />
                          <span>Failed · Retry</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Reply Quote */}
                  {replyQuote && (
                    <div className="mb-1.5 pl-2.5 border-l-2 border-[#00F0FF]/40 text-xs text-[#8B919E] truncate">
                      {replyQuote}
                    </div>
                  )}

                  {/* Message Body */}
                  {isDeleted ? (
                    <div className="italic text-[#525866] text-[13px] select-none">
                      Message deleted
                    </div>
                  ) : (
                    <div className="text-[#E5E7EB] leading-relaxed break-words">
                      <HighlightedMessageBody
                        rawContent={actualBody}
                        messageLanguage={msgLang}
                        theme={colorTheme}
                        highlightAllMessages={highlightAllMessages}
                        onAskBot={onAskBot}
                        isLightMode={isLightMode}
                      />

                      {firstUrl && <LinkPreviewCard url={firstUrl} />}
                    </div>
                  )}

                  {/* File Attachment */}
                  {!isDeleted && msg.attachment_url && (
                    <div className="mt-2">
                      {msg.attachment_type === 'image' ? (
                        <a
                          href={resolveUploadUrl(msg.attachment_url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block"
                        >
                          <img
                            src={resolveUploadUrl(msg.attachment_url)}
                            alt={msg.attachment_name || 'attachment'}
                            className="max-w-sm max-h-64 rounded-xl border border-white/10 hover:border-[#00F0FF]/50 transition-colors object-cover"
                          />
                        </a>
                      ) : (
                        <a
                          href={resolveUploadUrl(msg.attachment_url)}
                          download={msg.attachment_name || 'file'}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#111318] border border-white/10 hover:border-[#00F0FF]/40 text-xs text-[#E5E7EB] transition-colors"
                        >
                          <File className="w-4 h-4 text-[#00F0FF]" />
                          <span className="font-medium">{msg.attachment_name || 'Attachment'}</span>
                          <Download className="w-3.5 h-3.5 text-[#6B7280] ml-1" />
                        </a>
                      )}
                    </div>
                  )}

                  {/* Reactions (Zero Emojis — Clean Monochrome/Accent SVG Pills) */}
                  {!isDeleted && msg.reactions && msg.reactions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {msg.reactions.map((r) => {
                        const iReacted = currentUser ? r.users.includes(currentUser.id) : false;
                        return (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => onToggleReaction(msg.id, r.emoji)}
                            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                              iReacted
                                ? 'bg-[#00F0FF]/15 border-[#00F0FF]/40 text-[#00F0FF]'
                                : 'bg-[#111318] border-white/[0.08] text-[#8B919E] hover:text-white hover:border-white/20'
                            }`}
                          >
                            {r.emoji === 'check' ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <ThumbsUp className="w-3 h-3" />
                            )}
                            <span className="font-mono">{r.count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Minimal Floating Action Pill on Hover (Zero Emojis) */}
                {!isDeleted && isHovered && (
                  <div className="absolute right-3 -top-3.5 flex items-center gap-0.5 bg-[#16181F] border border-white/10 shadow-2xl rounded-lg p-1 z-10">
                    <button
                      type="button"
                      title="Upvote"
                      onClick={() => onToggleReaction(msg.id, 'upvote')}
                      className="p-1.5 rounded-md text-[#8B919E] hover:text-[#00F0FF] hover:bg-white/[0.06] cursor-pointer transition-colors"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      title="Mark Resolved / Check"
                      onClick={() => onToggleReaction(msg.id, 'check')}
                      className="p-1.5 rounded-md text-[#8B919E] hover:text-[#10B981] hover:bg-white/[0.06] cursor-pointer transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>

                    {onReply && (
                      <button
                        type="button"
                        title="Reply"
                        onClick={() => onReply(msg)}
                        className="p-1.5 rounded-md text-[#8B919E] hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      title="Copy message"
                      onClick={() => handleCopyMessage(msg.id, actualBody)}
                      className="p-1.5 rounded-md text-[#8B919E] hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
                    >
                      {copiedId === msg.id ? (
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      title={isBookmarked ? 'Remove bookmark' : 'Bookmark message'}
                      onClick={() => toggleBookmark(msg.id)}
                      className={`p-1.5 rounded-md hover:bg-white/[0.06] cursor-pointer transition-colors ${
                        isBookmarked ? 'text-amber-400' : 'text-[#8B919E] hover:text-amber-400'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>

                    {onAskBot && !msg.sender_is_bot && (
                      <button
                        type="button"
                        title="Ask DevBot about this"
                        onClick={() => onAskBot(msg.content)}
                        className="p-1.5 rounded-md text-[#8B919E] hover:text-[#00F0FF] hover:bg-white/[0.06] cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {isMe && (
                      <>
                        <button
                          type="button"
                          title="Edit message"
                          onClick={() => onEdit(msg.id, msg.content)}
                          className="p-1.5 rounded-md text-[#8B919E] hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete message"
                          onClick={() => onDelete(msg.id)}
                          className="p-1.5 rounded-md text-[#8B919E] hover:text-red-400 hover:bg-white/[0.06] cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}

        {/* Live Typing Drafts */}
        {visibleDrafts.map((draft) => (
          <div key={`draft-${draft.senderId}`} className="flex items-start gap-3 px-3 pt-2 pb-1 opacity-75">
            <div className="mt-0.5 flex-shrink-0">
              <DualIdentityAvatar
                fileIcon={draft.senderFileIcon || 'ts'}
                size={32}
                alt={draft.senderUsername}
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[13px] font-semibold text-[#E5E7EB]">
                  {draft.senderUsername}
                </span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#00F0FF]/10 text-[#00F0FF] font-mono">
                  typing...
                </span>
              </div>
              <div className="text-[13px] text-[#8B919E] italic">
                <HighlightedMessageBody
                  rawContent={draft.text || '...'}
                  messageLanguage={draft.messageLanguage || 'typescript'}
                  theme={colorTheme}
                  highlightAllMessages={highlightAllMessages}
                  isDraft={true}
                  isLightMode={isLightMode}
                />
              </div>
            </div>
          </div>
        ))}

        {/* Typing Indicator */}
        {(nonDraftTypingUsers.length > 0 || isBotTyping || overflowDraftCount > 0) && (
          <div className="flex items-center gap-2 px-4 py-2 text-xs text-[#6B7280]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            <span>
              {isBotTyping
                ? 'DevBot AI is generating a response...'
                : `${nonDraftTypingUsers.join(', ')}${overflowDraftCount > 0 ? ` +${overflowDraftCount} more` : ''} typing...`}
            </span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
};
