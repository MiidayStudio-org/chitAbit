import React, { useState } from 'react';
import { Search, X, File, Link2, Code2, Image as ImageIcon, Calendar, User as UserIcon } from 'lucide-react';

export interface DeepSearchResult {
  id: string;
  channel_id: string | null;
  dm_recipient_id: string | null;
  sender_id: string;
  sender_username: string;
  content: string;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: number;
}

export interface DeepSearchModalProps {
  isOpen: boolean;
  onSelectResult: (result: DeepSearchResult) => void;
  onClose: () => void;
}

type MediaFilter = 'all' | 'links' | 'code' | 'files' | 'media';

export const DeepSearchModal: React.FC<DeepSearchModalProps> = ({
  isOpen,
  onSelectResult,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [sender, setSender] = useState('');
  const [mediaType, setMediaType] = useState<MediaFilter>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [results, setResults] = useState<DeepSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (sender.trim()) params.set('sender', sender.trim());
      if (mediaType !== 'all') params.set('mediaType', mediaType);
      if (fromDate) params.set('from', String(new Date(fromDate).getTime()));
      if (toDate) params.set('to', String(new Date(toDate).getTime() + 86400000));

      const res = await fetch(`/api/platform/search?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { results?: DeepSearchResult[] };
        setResults(data.results || []);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-xs flex items-start justify-center pt-16 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl bg-[#181825] border border-[#313244] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#313244] bg-[#11111b] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cdd6f4]">
            <Search className="w-4 h-4 text-[#cba6f7]" />
            <span>Deep Search (Ctrl+Shift+F)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#6c7086] hover:text-[#cdd6f4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={runSearch} className="p-3 border-b border-[#313244] space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search keywords, #hashtags, code..."
              autoFocus
              className="flex-1 px-3 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#cba6f7] text-[#11111b] text-xs font-semibold cursor-pointer"
            >
              {loading ? 'Searching...' : 'Search'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <div className="flex items-center gap-1 bg-[#11111b] border border-[#313244] rounded px-2 py-1">
              <UserIcon className="w-3 h-3 text-[#6c7086]" />
              <input
                type="text"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                placeholder="Sender..."
                className="w-24 bg-transparent text-[#cdd6f4] outline-none"
              />
            </div>
            <div className="flex items-center gap-1 bg-[#11111b] border border-[#313244] rounded px-2 py-1">
              <Calendar className="w-3 h-3 text-[#6c7086]" />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="bg-transparent text-[#cdd6f4] outline-none"
              />
              <span className="text-[#6c7086]">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="bg-transparent text-[#cdd6f4] outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'all', label: 'All', icon: null },
                { id: 'links', label: 'Links', icon: <Link2 className="w-3 h-3" /> },
                { id: 'code', label: 'Code', icon: <Code2 className="w-3 h-3" /> },
                { id: 'files', label: 'Files', icon: <File className="w-3 h-3" /> },
                { id: 'media', label: 'Media', icon: <ImageIcon className="w-3 h-3" /> },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMediaType(f.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-vscode-code flex items-center gap-1 cursor-pointer ${
                  mediaType === f.id
                    ? 'bg-[#cba6f7] text-[#11111b] font-semibold'
                    : 'bg-[#11111b] text-[#a6adc8] hover:bg-[#313244]'
                }`}
              >
                {f.icon}
                <span>{f.label}</span>
              </button>
            ))}
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6c7086]">
              {loading ? 'Searching messages...' : 'Run a search to inspect messages across channels & DMs'}
            </div>
          ) : (
            results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onSelectResult(r);
                  onClose();
                }}
                className="w-full p-2.5 rounded-lg bg-[#11111b] hover:bg-[#313244]/70 border border-[#313244] text-left cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-vscode-code">
                  <span className="text-[#cba6f7]">
                    @{r.sender_username} {r.channel_id ? `in #${r.channel_id}` : 'in DM'}
                  </span>
                  <span className="text-[#6c7086]">
                    {new Date(Number(r.created_at)).toLocaleString()}
                  </span>
                </div>
                <div className="text-xs text-[#cdd6f4] truncate font-vscode-code">
                  {r.content}
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
