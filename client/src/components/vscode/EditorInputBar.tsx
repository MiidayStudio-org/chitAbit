import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Paperclip,
  Code2,
  X,
  File,
  Loader2,
  Terminal,
  Reply,
  BellOff,
  Clock,
  Sticker,
  Bold,
  Italic,
  Strikethrough,
  EyeOff,
  Link2,
  BarChart3,
  PauseCircle,
  Plus,
} from 'lucide-react';
import { Message, User } from '../../types';
import { getStoredSettings } from '../../utils/settingsStore';
import { uploadFileChunked } from '../../utils/chunkedUpload';
import { VoiceVideoRecorder, VoiceNotePayload } from './VoiceVideoRecorder';
import { StickerPicker } from './StickerPicker';

export interface EditorInputBarProps {
  onSendMessage: (
    content: string,
    attachment?: { url: string; type: string; name: string; size: number }
  ) => void;
  onScheduleMessage?: (content: string, sendAt: number, isSilent: boolean) => Promise<void>;
  onOpenPollModal?: () => void;
  mentionUsers?: User[];
  onTyping: (isTyping: boolean) => void;
  onUpdateDraft?: (text: string, cursorPos?: number) => void;
  onClearDraft?: () => void;
  shareLiveTyping?: boolean;
  targetId?: string;
  targetName: string;
  replyingTo?: Message | null;
  onCancelReply?: () => void;
  socketConnected?: boolean;
}

const COMMAND_HINTS = [
  { cmd: '/poll', desc: 'Create a Poll or Quiz in this chat' },
  { cmd: '/code', desc: 'Insert a syntax-highlighted code block' },
  { cmd: '/shrug', desc: 'Append ¯\\_(ツ)_/¯ to your message' },
  { cmd: '/devbot', desc: 'Ask DevBot AI a coding question' },
  { cmd: '/ask', desc: 'Ask DevBot AI directly' },
  { cmd: '/json', desc: 'Validate and format a JSON payload' },
  { cmd: '/clear', desc: 'Clear messages from local view' },
  { cmd: '/help', desc: 'Show all slash commands' },
];

export const EditorInputBar: React.FC<EditorInputBarProps> = ({
  onSendMessage,
  onScheduleMessage,
  onOpenPollModal,
  mentionUsers = [],
  onTyping,
  onUpdateDraft,
  onClearDraft,
  shareLiveTyping = true,
  targetId,
  targetName,
  replyingTo,
  onCancelReply,
}) => {
  const [text, setText] = useState('');
  const [showCommands, setShowCommands] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [isSilent, setIsSilent] = useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  const [scheduleDatetime, setScheduleDatetime] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [compressMedia, setCompressMedia] = useState<boolean>(true);
  const [mediaTtlSec, setMediaTtlSec] = useState<number>(0);
  const [showSendMenu, setShowSendMenu] = useState<boolean>(false);
  const [showMoreActions, setShowMoreActions] = useState<boolean>(false);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const sendLongPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<{
    url: string;
    type: string;
    name: string;
    size: number;
    isUploading: boolean;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [appSettings, setAppSettings] = useState(() => getStoredSettings());

  useEffect(() => {
    const handleSettingsChange = (e: CustomEvent) => {
      if (e.detail) setAppSettings(e.detail);
    };
    window.addEventListener('chatabit:settings_changed', handleSettingsChange as EventListener);
    return () => window.removeEventListener('chatabit:settings_changed', handleSettingsChange as EventListener);
  }, []);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const throttleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleClearTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDraftSentTimeRef = useRef<number>(0);
  const hasActiveDraftRef = useRef<boolean>(false);
  const lastTypingSentRef = useRef<number>(0);

  useEffect(() => {
    textareaRef.current?.focus();
  }, [targetName, replyingTo]);

  useEffect(() => {
    if (hasActiveDraftRef.current) {
      onClearDraft?.();
      hasActiveDraftRef.current = false;
    }
    if (throttleTimeoutRef.current) {
      clearTimeout(throttleTimeoutRef.current);
      throttleTimeoutRef.current = null;
    }
    if (idleClearTimeoutRef.current) {
      clearTimeout(idleClearTimeoutRef.current);
      idleClearTimeoutRef.current = null;
    }
  }, [targetId, targetName]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    setShowCommands(val.startsWith('/') && !val.includes(' '));

    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;

    const now = Date.now();
    if (now - lastTypingSentRef.current > 2000) {
      onTyping(true);
      lastTypingSentRef.current = now;
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      onTyping(false);
    }, 2500);

    if (shareLiveTyping && onUpdateDraft) {
      const trimmed = val.trim();
      if (!trimmed || val.startsWith('/')) {
        if (hasActiveDraftRef.current) {
          onClearDraft?.();
          hasActiveDraftRef.current = false;
        }
        return;
      }

      hasActiveDraftRef.current = true;
      const cursorPos = e.target.selectionStart || val.length;
      const elapsed = now - lastDraftSentTimeRef.current;

      if (elapsed >= 120) {
        onUpdateDraft(val, cursorPos);
        lastDraftSentTimeRef.current = now;
      } else {
        if (throttleTimeoutRef.current) clearTimeout(throttleTimeoutRef.current);
        throttleTimeoutRef.current = setTimeout(() => {
          onUpdateDraft(val, cursorPos);
          lastDraftSentTimeRef.current = Date.now();
        }, 120 - elapsed);
      }

      if (idleClearTimeoutRef.current) clearTimeout(idleClearTimeoutRef.current);
      idleClearTimeoutRef.current = setTimeout(() => {
        if (hasActiveDraftRef.current) {
          onClearDraft?.();
          hasActiveDraftRef.current = false;
        }
      }, 6000);
    }
  };

  const handleSend = () => {
    const trimmed = text.trim();
    if ((!trimmed && !pendingAttachment) || pendingAttachment?.isUploading) return;

    if (trimmed === '/poll' && onOpenPollModal) {
      setText('');
      setShowCommands(false);
      onOpenPollModal();
      return;
    }

    let finalMessage = trimmed || (pendingAttachment ? `[Shared file: ${pendingAttachment.name}]` : '');
    if (pendingAttachment && mediaTtlSec > 0) {
      finalMessage = `__TTL__:${mediaTtlSec}:${finalMessage}`;
    }

    if (finalMessage === '/shrug') {
      finalMessage = '¯\\_(ツ)_/¯';
    } else if (finalMessage.startsWith('/shrug ')) {
      finalMessage = `${finalMessage.slice(7)} ¯\\_(ツ)_/¯`;
    } else if (finalMessage.startsWith('/devbot ')) {
      finalMessage = `/ask ${finalMessage.slice(8)}`;
    }

    if (isSilent && !finalMessage.startsWith('/')) {
      finalMessage = `__SILENT__:${finalMessage}`;
    }

    if (replyingTo && !finalMessage.startsWith('/')) {
      const snippet = replyingTo.content.split('\n')[0].slice(0, 70);
      finalMessage = `> @${replyingTo.sender_username}: ${snippet}\n${finalMessage}`;
    }

    onSendMessage(
      finalMessage,
      pendingAttachment
        ? {
            url: pendingAttachment.url,
            type: pendingAttachment.type,
            name: pendingAttachment.name,
            size: pendingAttachment.size,
          }
        : undefined
    );

    setText('');
    setPendingAttachment(null);
    setMediaTtlSec(0);
    setShowCommands(false);
    onCancelReply?.();
    onTyping(false);

    if (hasActiveDraftRef.current) {
      onClearDraft?.();
      hasActiveDraftRef.current = false;
    }

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      const sendOnEnter = appSettings['chat.sendOnEnter'];
      if (sendOnEnter) {
        if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          handleSend();
        }
      } else {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          handleSend();
        }
      }
    }
  };

  const insertSnippet = () => {
    const snippet = '```typescript\n// code here\n```';
    setText((prev) => (prev ? `${prev}\n${snippet}` : snippet));
    textareaRef.current?.focus();
  };

  const insertAskBot = () => {
    setText((prev) => (prev.startsWith('/ask ') ? prev : `/ask ${prev}`));
    textareaRef.current?.focus();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const proTier = localStorage.getItem('chitabit_pro_storage') === 'true';
    setUploadError(null);
    setUploadProgress(0);
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    const isImage = file.type.startsWith('image/') && compressMedia;
    setPendingAttachment({
      url: '',
      type: isImage ? 'image' : 'file',
      name: file.name,
      size: file.size,
      isUploading: true,
    });

    try {
      const result = await uploadFileChunked(
        file,
        proTier,
        (prog) => {
          setUploadProgress(prog.percent);
        },
        controller.signal
      );

      setPendingAttachment({
        url: result.url,
        type: compressMedia ? result.type : 'file',
        name: result.name,
        size: result.size,
        isUploading: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setUploadError(msg);
      setPendingAttachment(null);
      setTimeout(() => setUploadError(null), 4000);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleVoiceOrVideoSend = async (payload: VoiceNotePayload) => {
    const ext = payload.kind === 'video_note' ? 'webm' : 'webm';
    const file = new window.File([payload.blob], `${payload.kind}_${Date.now()}.${ext}`, {
      type: payload.blob.type || 'audio/webm',
    });
    try {
      const result = await uploadFileChunked(file, false, () => {});
      const marker =
        payload.kind === 'voice'
          ? `__VOICE__:${payload.durationSec}:${JSON.stringify(payload.waveform)}`
          : `__VIDEO_NOTE__:${payload.durationSec}`;
      onSendMessage(marker, {
        url: result.url,
        type: 'file',
        name: result.name,
        size: result.size,
      });
    } catch {
      setUploadError('Failed to send voice/video note');
      setTimeout(() => setUploadError(null), 3000);
    }
  };

  const handleScheduleSubmit = async () => {
    const trimmed = text.trim();
    if (!trimmed || !scheduleDatetime || !onScheduleMessage) return;
    const sendAt = new Date(scheduleDatetime).getTime();
    if (Number.isNaN(sendAt) || sendAt <= Date.now()) {
      setUploadError('Select a future date/time to schedule');
      setTimeout(() => setUploadError(null), 3000);
      return;
    }
    await onScheduleMessage(trimmed, sendAt, isSilent);
    setText('');
    setShowSchedulePicker(false);
    setScheduleDatetime('');
  };

  const displayTarget = targetName.startsWith('#') || targetName.startsWith('@')
    ? targetName
    : `#${targetName}`;

  const canSend = Boolean((text.trim() || pendingAttachment) && !pendingAttachment?.isUploading);

  return (
    <div className="px-4 py-2.5 bg-[var(--vscode-editor-bg)] flex-shrink-0">
      <div className="max-w-3xl mx-auto w-full relative">
      {/* Slash Command Hints Popover */}
      {showCommands && (
        <div className="absolute bottom-full left-0 mb-2 bg-[#252526] border border-[#3c3c3c] rounded-lg shadow-2xl overflow-hidden z-20 w-full max-w-md">
          <div className="px-3 py-1.5 border-b border-[#3c3c3c] text-[10px] font-semibold uppercase tracking-wider text-[#9d9d9d] flex items-center gap-1.5">
            <Terminal className="w-3 h-3 text-[#007acc]" />
            <span>Slash Commands</span>
          </div>
          <div className="p-1 space-y-0.5">
            {COMMAND_HINTS.filter((c) => c.cmd.startsWith(text.trim() || '/')).map((c) => (
              <button
                key={c.cmd}
                type="button"
                onClick={() => {
                  setText(c.cmd === '/code' ? '```typescript\n\n```' : `${c.cmd} `);
                  setShowCommands(false);
                  textareaRef.current?.focus();
                }}
                className="w-full px-2.5 py-1.5 rounded text-left hover:bg-[#3c3c3c]/70 flex items-center justify-between text-xs cursor-pointer transition-colors"
              >
                <span className="text-[#007acc] font-vscode-code font-semibold">{c.cmd}</span>
                <span className="text-[#9d9d9d] text-[11px]">{c.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Upload Error Banner */}
      {uploadError && (
        <div className="mb-2 px-3 py-1.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center justify-between">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-red-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Replying Context Strip */}
      {replyingTo && (
        <div className="mb-2 px-3.5 py-2 rounded-xl bg-[#12141B] border border-white/[0.08] border-l-2 border-l-[#00F0FF] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 truncate text-[#8B919E]">
            <Reply className="w-3.5 h-3.5 text-[#00F0FF] flex-shrink-0" />
            <span className="truncate">
              Replying to <span className="text-white font-semibold">@{replyingTo.sender_username}</span>
              <span className="ml-2 text-[#6B7280]">{replyingTo.content.slice(0, 48)}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="text-[#6B7280] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pending Attachment Preview */}
      {pendingAttachment && (
        <div className="mb-2 px-3.5 py-2 rounded-xl bg-[#12141B] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 truncate">
            {pendingAttachment.isUploading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#00F0FF]" />
            ) : (
              <File className="w-4 h-4 text-[#00F0FF]" />
            )}
            <span className="text-[#E5E7EB] font-medium truncate">{pendingAttachment.name}</span>
            <span className="text-[#6B7280] text-[11px] font-mono">
              ({Math.round(pendingAttachment.size / 1024)} KB)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompressMedia((prev) => !prev)}
              className="px-2 py-0.5 rounded bg-[#252526] border border-[#3c3c3c] text-[10px] font-vscode-code text-[#3794ff] cursor-pointer"
              title="Toggle Compressed vs Original File"
            >
              {compressMedia ? 'Compressed' : 'Original'}
            </button>
            <select
              value={mediaTtlSec}
              onChange={(e) => setMediaTtlSec(Number(e.target.value))}
              title="Media self-destruct timer"
              className="bg-[#252526] border border-[#3c3c3c] rounded px-1.5 py-0.5 text-[10px] font-vscode-code text-[#cca700] outline-none"
            >
              <option value={0}>TTL: Off</option>
              <option value={5}>5s</option>
              <option value={15}>15s</option>
              <option value={60}>1m</option>
            </select>
            {pendingAttachment.isUploading && (
              <button
                type="button"
                onClick={() => uploadAbortRef.current?.abort()}
                title="Pause / Cancel Upload"
                className="text-[#cca700] hover:text-[#f48771] cursor-pointer"
              >
                <PauseCircle className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                uploadAbortRef.current?.abort();
                setPendingAttachment(null);
              }}
              className="text-[#6B7280] hover:text-red-400 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* @mention Autocomplete Popup */}
      {(() => {
        const mentionMatch = text.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/);
        if (!mentionMatch || mentionUsers.length === 0) return null;
        const mq = mentionMatch[1].toLowerCase();
        const filtered = mentionUsers
          .filter((u) => u.username.toLowerCase().includes(mq))
          .slice(0, 5);
        if (filtered.length === 0) return null;
        return (
          <div className="mb-1.5 rounded-lg bg-[#252526] border border-[#3c3c3c] shadow-xl p-1 flex flex-wrap gap-1">
            {filtered.map((u) => (
              <button
                key={`mention-${u.id}`}
                type="button"
                onClick={() => {
                  setText((prev) => prev.replace(/@([a-zA-Z0-9_-]*)$/, `@${u.username} `));
                  textareaRef.current?.focus();
                }}
                className="px-2 py-1 rounded bg-[#181818] hover:bg-[#3c3c3c] text-xs font-vscode-code text-[#007acc] cursor-pointer"
              >
                @{u.username}
              </button>
            ))}
          </div>
        );
      })()}

      {/* Single Unified Compact Composer Bar */}
      <div className="min-h-[44px] max-h-[140px] rounded-xl bg-white/[0.04] border border-white/[0.04] focus-within:border-[#007acc]/60 px-3 py-2 flex items-end gap-2 transition-colors relative">
        {/* Left Inline Actions: Attach, Code, Voice/Video, + More */}
        <div className="flex items-center gap-0.5 flex-shrink-0 pb-0.5">
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach File"
            className="p-1.5 rounded-lg text-[#9d9d9d] hover:text-[#cccccc] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Paperclip className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={insertSnippet}
            title="Insert Code Block (</>)"
            className="p-1.5 rounded-lg text-[#9d9d9d] hover:text-[#cccccc] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
          </button>

          <VoiceVideoRecorder onSendMedia={(payload) => void handleVoiceOrVideoSend(payload)} />

          {/* + Popover Menu for Formatting, Poll, Schedule, Stickers, Silent */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreActions((prev) => !prev)}
              title="Formatting, Polls, Stickers & Schedule"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                showMoreActions || isSilent
                  ? 'bg-[#007acc]/20 text-[#3794ff]'
                  : 'text-[#9d9d9d] hover:text-[#cccccc] hover:bg-white/[0.06]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            {showMoreActions && (
              <div className="absolute bottom-full left-0 mb-2 w-64 rounded-xl bg-[#252526] border border-[#3c3c3c] shadow-2xl p-2 z-40 space-y-1.5">
                {/* Quick Formatting Row */}
                <div className="flex items-center justify-between px-1 pb-1.5 border-b border-[#3c3c3c]/60 text-[#9d9d9d]">
                  {[
                    { icon: <Bold className="w-3 h-3" />, wrap: ['**', '**'], title: 'Bold' },
                    { icon: <Italic className="w-3 h-3" />, wrap: ['*', '*'], title: 'Italic' },
                    { icon: <Code2 className="w-3 h-3" />, wrap: ['`', '`'], title: 'Monospace' },
                    { icon: <Strikethrough className="w-3 h-3" />, wrap: ['~~', '~~'], title: 'Strikethrough' },
                    { icon: <EyeOff className="w-3 h-3" />, wrap: ['||', '||'], title: 'Spoiler' },
                    { icon: <Link2 className="w-3 h-3" />, wrap: ['[', '](https://)'], title: 'Hyperlink' },
                  ].map((fmt) => (
                    <button
                      key={fmt.title}
                      type="button"
                      title={fmt.title}
                      onClick={() => {
                        const el = textareaRef.current;
                        if (!el) return;
                        const start = el.selectionStart ?? text.length;
                        const end = el.selectionEnd ?? text.length;
                        const selected = text.slice(start, end) || 'text';
                        const next = `${text.slice(0, start)}${fmt.wrap[0]}${selected}${fmt.wrap[1]}${text.slice(end)}`;
                        setText(next);
                        setShowMoreActions(false);
                        el.focus();
                      }}
                      className="p-1.5 rounded hover:bg-[#3c3c3c] hover:text-[#cccccc] cursor-pointer"
                    >
                      {fmt.icon}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreActions(false);
                    setShowStickers((prev) => !prev);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-[#cccccc] hover:bg-[#3c3c3c] flex items-center gap-2 cursor-pointer"
                >
                  <Sticker className="w-3.5 h-3.5 text-[#cca700]" />
                  <span>Stickers & GIFs</span>
                </button>

                {onOpenPollModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreActions(false);
                      onOpenPollModal();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-[#cccccc] hover:bg-[#3c3c3c] flex items-center gap-2 cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-[#3794ff]" />
                    <span>Create Poll / Quiz</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsSilent((prev) => !prev);
                    setShowMoreActions(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-[#cccccc] hover:bg-[#3c3c3c] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <BellOff className="w-3.5 h-3.5 text-[#007acc]" />
                    <span>Send Silently</span>
                  </span>
                  {isSilent && <span className="text-[10px] text-[#89d185]">ON</span>}
                </button>

                {onScheduleMessage && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreActions(false);
                      setShowSchedulePicker(true);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-[#cccccc] hover:bg-[#3c3c3c] flex items-center gap-2 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#89d185]" />
                    <span>Schedule Message</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreActions(false);
                    setShowCommands(true);
                    if (!text.startsWith('/')) setText('/');
                    textareaRef.current?.focus();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-[#cccccc] hover:bg-[#3c3c3c] flex items-center gap-2 cursor-pointer"
                >
                  <Terminal className="w-3.5 h-3.5 text-[#9d9d9d]" />
                  <span>Slash Commands (/)</span>
                </button>
              </div>
            )}

            {showStickers && (
              <StickerPicker
                onSelectSticker={(payload) => onSendMessage(payload)}
                onClose={() => setShowStickers(false)}
              />
            )}

            {showSchedulePicker && (
              <div className="absolute bottom-full left-0 mb-2 p-3 bg-[#252526] border border-[#3c3c3c] rounded-xl shadow-2xl z-40 w-64 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#cccccc]">
                  <span>Schedule Message</span>
                  <button
                    type="button"
                    onClick={() => setShowSchedulePicker(false)}
                    className="text-[#858585] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="datetime-local"
                  value={scheduleDatetime}
                  onChange={(e) => setScheduleDatetime(e.target.value)}
                  className="w-full bg-[#181818] border border-[#3c3c3c] rounded px-2 py-1 text-xs text-[#cccccc] outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleScheduleSubmit()}
                  className="w-full py-1.5 rounded-lg bg-[#007acc] text-white text-xs font-semibold cursor-pointer"
                >
                  Schedule Send
                </button>
              </div>
            )}
          </div>

          {pendingAttachment?.isUploading && (
            <span className="ml-1 text-[10px] font-vscode-code text-[#3794ff]">
              {uploadProgress}%
            </span>
          )}
        </div>

        {/* Auto-Growing Single-Line Textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${displayTarget} or type / for code, @DevBot...`}
          className="flex-1 bg-transparent text-[#cccccc] placeholder-[#858585] text-[13px] min-h-[28px] leading-7 py-0 outline-none resize-none max-h-[112px] font-vscode-code"
        />

        {/* Right Compact Send Button */}
        <div className="relative flex-shrink-0">
          <button
            type="button"
            onClick={handleSend}
            onContextMenu={(e) => {
              e.preventDefault();
              setShowSendMenu((prev) => !prev);
            }}
            onMouseDown={() => {
              sendLongPressRef.current = setTimeout(() => setShowSendMenu(true), 500);
            }}
            onMouseUp={() => {
              if (sendLongPressRef.current) clearTimeout(sendLongPressRef.current);
            }}
            disabled={!canSend}
            title="Send (Right-click or hold for Silent / Schedule)"
            className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              canSend
                ? 'bg-[#007acc] text-white hover:brightness-110 cursor-pointer'
                : 'bg-white/[0.06] text-[#858585] cursor-not-allowed'
            }`}
          >
            <span>Send</span>
            <Send className="w-3 h-3" />
          </button>

          {showSendMenu && (
            <div className="absolute bottom-full right-0 mb-2 w-48 rounded-lg bg-[#252526] border border-[#3c3c3c] shadow-2xl py-1 z-40 text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsSilent(true);
                  setShowSendMenu(false);
                  if (text.trim() || pendingAttachment?.url) {
                    onSendMessage(
                      `__SILENT__:${text.trim()}`,
                      pendingAttachment?.url
                        ? {
                            url: pendingAttachment.url,
                            type: pendingAttachment.type,
                            name: pendingAttachment.name,
                            size: pendingAttachment.size,
                          }
                        : undefined
                    );
                    setText('');
                    setPendingAttachment(null);
                  }
                }}
                className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c] text-[#cccccc] flex items-center gap-2 cursor-pointer"
              >
                <BellOff className="w-3.5 h-3.5 text-[#007acc]" />
                <span>Send Silently</span>
              </button>
              {onScheduleMessage && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSendMenu(false);
                    setShowSchedulePicker(true);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-[#3c3c3c] text-[#cccccc] flex items-center gap-2 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5 text-[#3794ff]" />
                  <span>Schedule Message</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
