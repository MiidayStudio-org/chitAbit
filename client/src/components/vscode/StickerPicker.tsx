import React, { useState, useRef } from 'react';
import {
  GitMerge,
  Rocket,
  Bug,
  Terminal,
  Coffee,
  ShieldCheck,
  Cpu,
  Zap,
  CheckCircle2,
  Flame,
  Upload,
  Search,
  Sparkles,
  Image as ImageIcon,
  Smile,
} from 'lucide-react';

export interface DevSticker {
  id: string;
  pack: string;
  label: string;
  accent: string;
  customDataUrl?: string;
}

export const DEV_STICKERS: DevSticker[] = [
  { id: 'ship-it', pack: 'Git & Deploy', label: 'SHIP IT', accent: '#a6e3a1' },
  { id: 'lgtm', pack: 'Git & Deploy', label: 'LGTM', accent: '#cba6f7' },
  { id: 'merged', pack: 'Git & Deploy', label: 'PR MERGED', accent: '#89b4fa' },
  { id: 'works-local', pack: 'Bug & Debug', label: 'WORKS ON MY MACHINE', accent: '#f9e2af' },
  { id: 'bug-squashed', pack: 'Bug & Debug', label: 'BUG SQUASHED', accent: '#a6e3a1' },
  { id: 'hotfix', pack: 'Bug & Debug', label: 'PROD HOTFIX', accent: '#f38ba8' },
  { id: 'caffeine', pack: 'Coffee & Flow', label: 'CAFFEINE++', accent: '#fab387' },
  { id: 'deep-work', pack: 'Coffee & Flow', label: 'DEEP WORK', accent: '#cba6f7' },
  { id: 'ai-pair', pack: 'Coffee & Flow', label: 'AI COPILOT', accent: '#89b4fa' },
];

export const ANIMATED_REACTIONS = [
  { id: 'anim-rocket', label: 'DEPLOY', accent: '#a6e3a1', icon: 'ship-it' },
  { id: 'anim-fire', label: 'ON FIRE', accent: '#f38ba8', icon: 'hotfix' },
  { id: 'anim-zap', label: 'FAST', accent: '#f9e2af', icon: 'deep-work' },
  { id: 'anim-cpu', label: 'BIG BRAIN', accent: '#89b4fa', icon: 'ai-pair' },
];

export interface DevGif {
  id: string;
  title: string;
  tags: string[];
  accent: string;
  subtitle: string;
}

const DEV_GIFS: DevGif[] = [
  { id: 'gif-deploy', title: 'Deploying to Prod', tags: ['deploy', 'prod', 'ship', 'ci'], accent: '#a6e3a1', subtitle: 'git push --force-with-lease' },
  { id: 'gif-bug', title: 'Fixing 1 Bug -> 99 Bugs', tags: ['bug', 'debug', 'error'], accent: '#f38ba8', subtitle: '99 little bugs in the code...' },
  { id: 'gif-coffee', title: 'Compiling...', tags: ['compile', 'coffee', 'wait', 'build'], accent: '#f9e2af', subtitle: 'cargo build --release' },
  { id: 'gif-merge', title: 'Clean Merge!', tags: ['merge', 'pr', 'git', 'lgtm'], accent: '#89b4fa', subtitle: '0 conflicts found' },
];

export const STICKER_PREFIX = '__STICKER__:';
const CUSTOM_PACK_KEY = 'chitabit_custom_stickers';

function loadCustomStickers(): DevSticker[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PACK_KEY);
    return raw ? (JSON.parse(raw) as DevSticker[]) : [];
  } catch {
    return [];
  }
}

export function renderStickerIcon(id: string, className = 'w-7 h-7'): React.ReactNode {
  switch (id) {
    case 'ship-it':
      return <Rocket className={className} />;
    case 'lgtm':
      return <CheckCircle2 className={className} />;
    case 'merged':
      return <GitMerge className={className} />;
    case 'works-local':
      return <Terminal className={className} />;
    case 'bug-squashed':
      return <Bug className={className} />;
    case 'hotfix':
      return <Flame className={className} />;
    case 'caffeine':
      return <Coffee className={className} />;
    case 'deep-work':
      return <Zap className={className} />;
    case 'ai-pair':
      return <Cpu className={className} />;
    default:
      return <ShieldCheck className={className} />;
  }
}

export const StickerBubbleCard: React.FC<{ stickerId: string }> = ({ stickerId }) => {
  if (stickerId.startsWith('custom:')) {
    const customList = loadCustomStickers();
    const custom = customList.find((s) => s.id === stickerId);
    if (custom?.customDataUrl) {
      return (
        <div className="inline-flex flex-col items-center p-2 rounded-xl bg-[#11111b] border border-[#cba6f7]/40">
          <img src={custom.customDataUrl} alt={custom.label} className="w-24 h-24 object-contain rounded-lg" />
          <span className="text-[10px] font-vscode-code text-[#cba6f7] mt-1">{custom.label}</span>
        </div>
      );
    }
  }

  const gif = DEV_GIFS.find((g) => g.id === stickerId);
  if (gif) {
    return (
      <div
        className="inline-flex flex-col justify-between w-52 p-3 rounded-xl bg-[#11111b] border border-[#313244] shadow-md select-none"
        style={{ borderColor: `${gif.accent}66` }}
      >
        <div className="flex items-center justify-between text-[10px] font-vscode-code text-[#6c7086]">
          <span>GIF</span>
          <span style={{ color: gif.accent }}>LIVE</span>
        </div>
        <div className="py-2 text-xs font-bold" style={{ color: gif.accent }}>
          {gif.title}
        </div>
        <div className="text-[10px] font-vscode-code text-[#a6adc8] truncate bg-[#181825] px-2 py-1 rounded">
          {gif.subtitle}
        </div>
      </div>
    );
  }

  const anim = ANIMATED_REACTIONS.find((a) => a.id === stickerId);
  if (anim) {
    return (
      <div
        className="inline-flex flex-col items-center justify-center px-5 py-3.5 rounded-xl bg-[#11111b] border shadow-md select-none"
        style={{ borderColor: `${anim.accent}66` }}
      >
        <div className="mb-1.5 animate-bounce" style={{ color: anim.accent }}>
          {renderStickerIcon(anim.icon, 'w-10 h-10')}
        </div>
        <span className="text-[11px] font-vscode-code font-bold" style={{ color: anim.accent }}>
          {anim.label}
        </span>
      </div>
    );
  }

  const sticker = DEV_STICKERS.find((s) => s.id === stickerId) || DEV_STICKERS[0];
  return (
    <div
      className="inline-flex flex-col items-center justify-center px-5 py-3.5 rounded-xl bg-[#11111b] border border-[#313244] shadow-md select-none"
      style={{ borderColor: `${sticker.accent}55` }}
    >
      <div className="mb-1.5 animate-pulse" style={{ color: sticker.accent }}>
        {renderStickerIcon(sticker.id, 'w-9 h-9')}
      </div>
      <span
        className="text-[11px] font-vscode-code font-bold tracking-wider"
        style={{ color: sticker.accent }}
      >
        {sticker.label}
      </span>
    </div>
  );
};

export interface StickerPickerProps {
  onSelectSticker: (stickerPayload: string) => void;
  onClose: () => void;
}

type DrawerTab = 'stickers' | 'animated' | 'gifs' | 'custom';

export const StickerPicker: React.FC<StickerPickerProps> = ({
  onSelectSticker,
  onClose,
}) => {
  const packs = ['Git & Deploy', 'Bug & Debug', 'Coffee & Flow'];
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('stickers');
  const [activePack, setActivePack] = useState(packs[0]);
  const [gifQuery, setGifQuery] = useState('');
  const [customStickers, setCustomStickers] = useState<DevSticker[]>(loadCustomStickers);
  const uploadRef = useRef<HTMLInputElement>(null);

  const handleUploadCustom = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const newSticker: DevSticker = {
        id: `custom:${Date.now()}`,
        pack: 'Custom',
        label: file.name.replace(/\.[^/.]+$/, '').slice(0, 14),
        accent: '#cba6f7',
        customDataUrl: dataUrl,
      };
      const next = [...customStickers, newSticker];
      setCustomStickers(next);
      try {
        localStorage.setItem(CUSTOM_PACK_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const filteredGifs = DEV_GIFS.filter((g) => {
    const q = gifQuery.trim().toLowerCase();
    if (!q) return true;
    return g.title.toLowerCase().includes(q) || g.tags.some((t) => t.includes(q));
  });

  return (
    <div className="absolute bottom-full right-0 mb-2 w-80 rounded-xl bg-[#181825] border border-[#313244] shadow-2xl p-3 z-50">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'stickers', label: 'Stickers', icon: <Smile className="w-3 h-3" /> },
              { id: 'animated', label: 'Anim', icon: <Sparkles className="w-3 h-3" /> },
              { id: 'gifs', label: 'GIFs', icon: <ImageIcon className="w-3 h-3" /> },
              { id: 'custom', label: 'Custom', icon: <Upload className="w-3 h-3" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDrawerTab(t.id)}
              className={`px-2 py-1 rounded text-[10px] font-vscode-code flex items-center gap-1 cursor-pointer ${
                drawerTab === t.id
                  ? 'bg-[#cba6f7] text-[#11111b] font-semibold'
                  : 'text-[#a6adc8] hover:bg-[#313244]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] text-[#6c7086] hover:text-[#cdd6f4] cursor-pointer"
        >
          ESC
        </button>
      </div>

      {drawerTab === 'stickers' && (
        <>
          <div className="flex gap-1 mb-2.5 overflow-x-auto no-scrollbar">
            {packs.map((pack) => (
              <button
                key={pack}
                type="button"
                onClick={() => setActivePack(pack)}
                className={`px-2 py-1 rounded text-[10px] font-vscode-ui whitespace-nowrap cursor-pointer ${
                  activePack === pack
                    ? 'bg-[#313244] text-[#cba6f7] font-semibold'
                    : 'bg-[#11111b] text-[#a6adc8] hover:bg-[#313244]/50'
                }`}
              >
                {pack}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {DEV_STICKERS.filter((s) => s.pack === activePack).map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                onClick={() => {
                  onSelectSticker(`${STICKER_PREFIX}${sticker.id}`);
                  onClose();
                }}
                className="flex flex-col items-center justify-center p-2.5 rounded-lg bg-[#11111b] border border-[#313244] hover:border-[#cba6f7]/60 cursor-pointer transition-colors"
              >
                <div className="mb-1" style={{ color: sticker.accent }}>
                  {renderStickerIcon(sticker.id, 'w-6 h-6')}
                </div>
                <span className="text-[9px] font-vscode-code text-[#cdd6f4] truncate w-full text-center">
                  {sticker.label}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {drawerTab === 'animated' && (
        <div className="grid grid-cols-2 gap-2">
          {ANIMATED_REACTIONS.map((anim) => (
            <button
              key={anim.id}
              type="button"
              onClick={() => {
                onSelectSticker(`${STICKER_PREFIX}${anim.id}`);
                onClose();
              }}
              className="flex flex-col items-center justify-center p-3 rounded-lg bg-[#11111b] border border-[#313244] hover:border-[#cba6f7]/60 cursor-pointer"
            >
              <div className="mb-1 animate-bounce" style={{ color: anim.accent }}>
                {renderStickerIcon(anim.icon, 'w-7 h-7')}
              </div>
              <span className="text-[10px] font-vscode-code text-[#cdd6f4]">{anim.label}</span>
            </button>
          ))}
        </div>
      )}

      {drawerTab === 'gifs' && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6c7086] absolute left-2.5 top-2" />
            <input
              type="text"
              value={gifQuery}
              onChange={(e) => setGifQuery(e.target.value)}
              placeholder="Search dev GIFs..."
              className="w-full pl-8 pr-2 py-1.5 rounded bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto">
            {filteredGifs.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  onSelectSticker(`${STICKER_PREFIX}${g.id}`);
                  onClose();
                }}
                className="p-2 rounded-lg bg-[#11111b] border border-[#313244] hover:border-[#cba6f7] text-left cursor-pointer"
              >
                <div className="text-[11px] font-semibold truncate" style={{ color: g.accent }}>
                  {g.title}
                </div>
                <div className="text-[9px] font-vscode-code text-[#6c7086] truncate mt-0.5">
                  {g.subtitle}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {drawerTab === 'custom' && (
        <div className="space-y-2">
          <input
            ref={uploadRef}
            type="file"
            accept="image/*"
            onChange={handleUploadCustom}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="w-full py-2 rounded-lg border border-dashed border-[#cba6f7]/50 text-xs text-[#cba6f7] hover:bg-[#cba6f7]/10 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Custom Sticker (PNG/WebP/GIF)</span>
          </button>
          <div className="grid grid-cols-3 gap-2 max-h-40 overflow-y-auto">
            {customStickers.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSelectSticker(`${STICKER_PREFIX}${s.id}`);
                  onClose();
                }}
                className="p-1.5 rounded-lg bg-[#11111b] border border-[#313244] hover:border-[#cba6f7] flex flex-col items-center cursor-pointer"
              >
                {s.customDataUrl && (
                  <img src={s.customDataUrl} alt={s.label} className="w-12 h-12 object-contain rounded" />
                )}
                <span className="text-[9px] font-vscode-code text-[#a6adc8] truncate w-full text-center mt-0.5">
                  {s.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
