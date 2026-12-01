import React, { useState } from 'react';
import { Forward, X, Hash, AtSign, Eye, EyeOff } from 'lucide-react';
import { Channel, User, Message } from '../../types';

export interface ForwardMessageModalProps {
  isOpen: boolean;
  message: Message | null;
  channels: Channel[];
  friends: User[];
  onForward: (target: { type: 'channel' | 'dm'; id: string }, hideSender: boolean) => void;
  onClose: () => void;
}

export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  isOpen,
  message,
  channels,
  friends,
  onForward,
  onClose,
}) => {
  const [hideSender, setHideSender] = useState(false);
  const [search, setSearch] = useState('');

  if (!isOpen || !message) return null;

  const q = search.trim().toLowerCase();
  const filteredChannels = channels.filter((c) => c.name.toLowerCase().includes(q));
  const filteredFriends = friends.filter(
    (f) => f.username.toLowerCase().includes(q) || (f.displayName || '').toLowerCase().includes(q)
  );

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-[#181825] border border-[#313244] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#313244] flex items-center justify-between bg-[#11111b]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cdd6f4]">
            <Forward className="w-4 h-4 text-[#cba6f7]" />
            <span>Forward Message</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#6c7086] hover:text-[#cdd6f4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-[#313244] space-y-2.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search channel or developer..."
            autoFocus
            className="w-full px-3 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] placeholder-[#6c7086] outline-none focus:border-[#cba6f7]"
          />

          <button
            type="button"
            onClick={() => setHideSender((prev) => !prev)}
            className={`w-full px-3 py-2 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-colors ${
              hideSender
                ? 'bg-[#cba6f7]/15 border-[#cba6f7]/40 text-[#cba6f7]'
                : 'bg-[#11111b] border-[#313244] text-[#a6adc8]'
            }`}
          >
            <span className="flex items-center gap-2">
              {hideSender ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{hideSender ? 'Hide sender name (Anonymous forward)' : 'Show sender name'}</span>
            </span>
            <span className="text-[10px] font-vscode-code uppercase">
              {hideSender ? 'anon' : 'attributed'}
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredChannels.map((c) => (
            <button
              key={`fwd-ch-${c.id}`}
              type="button"
              onClick={() => {
                onForward({ type: 'channel', id: c.id }, hideSender);
                onClose();
              }}
              className="w-full px-3 py-2 rounded-lg hover:bg-[#313244]/70 flex items-center gap-2.5 text-left text-xs text-[#cdd6f4] cursor-pointer"
            >
              <Hash className="w-3.5 h-3.5 text-[#89b4fa]" />
              <span className="font-vscode-code">#{c.name}.chat</span>
            </button>
          ))}

          {filteredFriends.map((f) => (
            <button
              key={`fwd-dm-${f.id}`}
              type="button"
              onClick={() => {
                onForward({ type: 'dm', id: f.id }, hideSender);
                onClose();
              }}
              className="w-full px-3 py-2 rounded-lg hover:bg-[#313244]/70 flex items-center gap-2.5 text-left text-xs text-[#cdd6f4] cursor-pointer"
            >
              <AtSign className="w-3.5 h-3.5 text-[#a6e3a1]" />
              <span className="font-vscode-code">@{f.username}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
