import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Paperclip,
  Code2,
  Sparkles,
  X,
  File,
  Loader2,
  Terminal,
  Reply,
} from 'lucide-react';
import { Message } from '../../types';
import { getStoredSettings } from '../../utils/settingsStore';

export interface EditorInputBarProps {
  onSendMessage: (
    content: string,
    attachment?: { url: string; type: string; name: string; size: number }
  ) => void;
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
  { cmd: '/ask', desc: 'Ask DevBot AI a coding question' },
  { cmd: '/code', desc: 'Insert a syntax-highlighted code snippet' },
  { cmd: '/json', desc: 'Validate and format a JSON payload' },
  { cmd: '/time', desc: 'Show current UTC and local time' },
  { cmd: '/clear', desc: 'Clear messages from local view' },
  { cmd: '/help', desc: 'Show all slash commands' },
];

export const EditorInputBar: React.FC<EditorInputBarProps> = ({
  onSendMessage,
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

    let finalMessage = trimmed || (pendingAttachment ? `[Shared file: ${pendingAttachment.name}]` : '');

    if (replyingTo && !trimmed.startsWith('/')) {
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

    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File exceeds 10MB limit');
      setTimeout(() => setUploadError(null), 4000);
      return;
    }

    setUploadError(null);
    const isImage = file.type.startsWith('image/');
    setPendingAttachment({
      url: '',
      type: isImage ? 'image' : 'file',
      name: file.name,
      size: file.size,
      isUploading: true,
    });

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setPendingAttachment({
        url: data.url,
        type: data.type || (isImage ? 'image' : 'file'),
        name: data.name || file.name,
        size: data.size || file.size,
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

  const displayTarget = targetName.startsWith('#') || targetName.startsWith('@')
    ? targetName
    : `#${targetName}`;

  const canSend = Boolean((text.trim() || pendingAttachment) && !pendingAttachment?.isUploading);

  return (
    <div className="p-3 bg-[#090A0E] border-t border-white/[0.07] flex-shrink-0 relative">
      {/* Slash Command Hints Popover */}
      {showCommands && (
        <div className="absolute bottom-full left-3 right-3 mb-2 bg-[#111318] border border-white/10 rounded-2xl shadow-2xl overflow-hidden z-20 max-w-md">
          <div className="px-3.5 py-2 border-b border-white/[0.07] text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] flex items-center gap-1.5">
            <Terminal className="w-3 h-3 text-[#00F0FF]" />
            <span>Slash Commands</span>
          </div>
          <div className="p-1.5 space-y-0.5">
            {COMMAND_HINTS.filter((c) => c.cmd.startsWith(text.trim() || '/')).map((c) => (
              <button
                key={c.cmd}
                type="button"
                onClick={() => {
                  setText(c.cmd === '/code' ? '```typescript\n\n```' : `${c.cmd} `);
                  setShowCommands(false);
                  textareaRef.current?.focus();
                }}
                className="w-full px-3 py-1.5 rounded-xl text-left hover:bg-white/[0.06] flex items-center justify-between text-xs cursor-pointer transition-colors"
              >
                <span className="text-[#00F0FF] font-mono font-semibold">{c.cmd}</span>
                <span className="text-[#8B919E] text-[11px]">{c.desc}</span>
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
        <div className="mb-2 px-3.5 py-2 rounded-xl bg-[#12141B] border border-white/10 flex items-center justify-between text-xs">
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
          <button
            type="button"
            onClick={() => setPendingAttachment(null)}
            className="text-[#6B7280] hover:text-red-400 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Single Rounded-2xl Telegram-Dev Input */}
      <div className="flex items-end gap-2 px-2.5 py-2 rounded-2xl bg-[#12141B] border border-white/10 focus-within:border-[#00F0FF]/50 transition-colors">
        {/* Left SVG Buttons: Attach File, Insert Code Block (</>), Slash Command (/) */}
        <div className="flex items-center gap-0.5 pb-0.5 flex-shrink-0">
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
            className="p-2 rounded-xl text-[#8B919E] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={insertSnippet}
            title="Insert Code Block (</>)"
            className="p-2 rounded-xl text-[#8B919E] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Code2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (showCommands) {
                setShowCommands(false);
              } else {
                setShowCommands(true);
                if (!text.startsWith('/')) setText('/');
                textareaRef.current?.focus();
              }
            }}
            title="Slash Commands & @DevBot (/)"
            className="p-2 rounded-xl text-[#8B919E] hover:text-[#00F0FF] hover:bg-[#00F0FF]/10 transition-colors cursor-pointer"
          >
            <Terminal className="w-4 h-4" />
          </button>
        </div>

        {/* Auto-expanding Textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${displayTarget} or type / for code, @DevBot...`}
          className="flex-1 bg-transparent text-[#E5E7EB] placeholder-[#6B7280] text-[13.5px] py-1.5 px-1 outline-none resize-none leading-relaxed max-h-36 font-sans"
        />

        {/* Circular #10B981 / #00F0FF Paper-Plane Send Button */}
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          title={appSettings['chat.sendOnEnter'] ? 'Send (Enter)' : 'Send (Ctrl+Enter)'}
          className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
            canSend
              ? 'bg-gradient-to-tr from-[#10B981] to-[#00F0FF] text-[#050507] hover:brightness-110 cursor-pointer shadow-[0_0_16px_rgba(16,185,129,0.35)]'
              : 'bg-white/[0.06] text-[#525866] cursor-not-allowed'
          }`}
        >
          <Send className="w-4 h-4 -ml-0.5" />
        </button>
      </div>
    </div>
  );
};
