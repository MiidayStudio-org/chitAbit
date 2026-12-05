import React, { useRef, useState } from 'react';
import { X, PictureInPicture2, Download, Gauge } from 'lucide-react';

export interface MediaLightboxItem {
  url: string;
  name: string;
  kind: 'image' | 'video';
}

export interface MediaLightboxModalProps {
  item: MediaLightboxItem | null;
  onClose: () => void;
}

const SPEEDS = [0.5, 1, 1.25, 1.5, 2];

export const MediaLightboxModal: React.FC<MediaLightboxModalProps> = ({ item, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [speed, setSpeed] = useState<number>(1);

  if (!item) return null;

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const togglePiP = async () => {
    const el = videoRef.current;
    if (!el || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      // Browser PiP denied or unsupported
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl flex items-center justify-between px-4 py-2.5 rounded-t-xl bg-[#252526] border border-[#3c3c3c]"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-xs font-vscode-code text-[#cccccc] truncate">{item.name}</span>
        <div className="flex items-center gap-2">
          {item.kind === 'video' && (
            <>
              <button
                type="button"
                onClick={cycleSpeed}
                title="Playback speed"
                className="px-2 py-1 rounded bg-[#181818] border border-[#3c3c3c] text-[11px] font-vscode-code text-[#007acc] flex items-center gap-1 cursor-pointer"
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{speed}x</span>
              </button>
              <button
                type="button"
                onClick={togglePiP}
                title="Picture-in-Picture"
                className="p-1.5 rounded bg-[#181818] border border-[#3c3c3c] text-[#3794ff] hover:bg-[#3c3c3c] cursor-pointer"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            </>
          )}
          <a
            href={item.url}
            download={item.name}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 rounded bg-[#181818] border border-[#3c3c3c] text-[#9d9d9d] hover:text-[#cccccc]"
            title="Download"
          >
            <Download className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded bg-[#181818] border border-[#3c3c3c] text-[#9d9d9d] hover:text-[#f48771] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className="w-full max-w-4xl bg-[#181818] border-x border-b border-[#3c3c3c] rounded-b-xl p-4 flex items-center justify-center max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {item.kind === 'image' ? (
          <img
            src={item.url}
            alt={item.name}
            className="max-h-[72vh] max-w-full object-contain rounded-lg"
          />
        ) : (
          <video
            ref={videoRef}
            src={item.url}
            controls
            autoPlay
            playsInline
            onLoadedMetadata={() => {
              if (videoRef.current) videoRef.current.playbackRate = speed;
            }}
            className="max-h-[72vh] max-w-full rounded-lg"
          />
        )}
      </div>
    </div>
  );
};
