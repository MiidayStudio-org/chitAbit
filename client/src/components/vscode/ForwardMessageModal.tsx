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
        className="w-full max-w-md rounded-xl bg-[#252526] border border-[#3c3c3c] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#3c3c3c] flex items-center justify-between bg-[#181818]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cccccc]">
            <Forward className="w-4 h-4 text-[#007acc]" />
            <span>Forward Message</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#858585] hover:text-[#cccccc] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-[#3c3c3c] space-y-2.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search channel or developer..."
            autoFocus
            className="w-full px-3 py-1.5 rounded-lg bg-[#181818] border border-[#3c3c3c] text-xs text-[#cccccc] placeholder-[#858585] outline-none focus:border-[#007acc]"
          />

          <button
            type="button"
            onClick={() => setHideSender((prev) => !prev)}
            className={`w-full px-3 py-2 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-colors ${
              hideSender
                ? 'bg-[#007acc]/15 border-[#007acc]/40 text-[#007acc]'
                : 'bg-[#181818] border-[#3c3c3c] text-[#9d9d9d]'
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
              className="w-full px-3 py-2 rounded-lg hover:bg-[#3c3c3c]/70 flex items-center gap-2.5 text-left text-xs text-[#cccccc] cursor-pointer"
            >
              <Hash className="w-3.5 h-3.5 text-[#3794ff]" />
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
              className="w-full px-3 py-2 rounded-lg hover:bg-[#3c3c3c]/70 flex items-center gap-2.5 text-left text-xs text-[#cccccc] cursor-pointer"
            >
              <AtSign className="w-3.5 h-3.5 text-[#89d185]" />
              <span className="font-vscode-code">@{f.username}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
