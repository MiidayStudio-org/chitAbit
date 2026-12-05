import React, { useEffect, useState } from 'react';
import { MapPin, MessageSquare, Loader2 } from 'lucide-react';
import { DualIdentityAvatar } from './DualIdentityAvatar';
import { ProfileModalUser } from './UserProfileModal';
import { ActiveChat } from '../../types';
import { useSocket } from '../../context/SocketContext';

const CITIES = ['All', 'Vasai-Virar', 'Mumbai', 'Bengaluru', 'Pune', 'Remote'] as const;

interface DiscoveredDeveloper {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  fileIcon: string;
  status: string;
  bio: string;
  city: string;
}

export interface DeveloperDiscoverySidebarProps {
  onSelectChat: (chat: ActiveChat) => void;
  onOpenUserProfile: (user: ProfileModalUser) => void;
}

export const DeveloperDiscoverySidebar: React.FC<DeveloperDiscoverySidebarProps> = ({
  onSelectChat,
  onOpenUserProfile,
}) => {
  const { onlineUserIds } = useSocket();
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [developers, setDevelopers] = useState<DiscoveredDeveloper[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetch(`/api/platform/discovery/developers?city=${encodeURIComponent(selectedCity)}`)
      .then((r) => r.json())
      .then((d: { developers?: DiscoveredDeveloper[] }) => {
        if (!cancelled && d.developers) setDevelopers(d.developers);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCity]);

  return (
    <aside className="w-[240px] flex-shrink-0 bg-[#252526] text-[#cccccc] border-r border-[#3c3c3c] flex flex-col h-full font-vscode-ui select-none">
      <div className="h-9 px-4 flex items-center justify-between border-b border-[#3c3c3c]">
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#007acc]" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9d9d9d]">
            DISCOVER DEVS
          </span>
        </div>
      </div>

      {/* City / Region Filters */}
      <div className="p-2.5 border-b border-[#3c3c3c] flex flex-wrap gap-1">
        {CITIES.map((city) => (
          <button
            key={city}
            type="button"
            onClick={() => setSelectedCity(city)}
            className={`px-2 py-0.5 rounded text-[11px] font-vscode-code cursor-pointer transition-colors ${
              selectedCity === city
                ? 'bg-[#007acc] text-white font-semibold'
                : 'bg-[#181818] text-[#9d9d9d] hover:text-[#cccccc] border border-[#3c3c3c]'
            }`}
          >
            {city}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {isLoading ? (
          <div className="py-8 flex justify-center text-[#007acc]">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        ) : developers.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#858585]">
            No developers found in {selectedCity}
          </div>
        ) : (
          developers.map((dev) => {
            const isOnline = onlineUserIds.has(dev.id);
            return (
            <div
              key={dev.id}
              className="p-2 rounded bg-[#181818]/70 border border-[#3c3c3c] hover:border-[#007acc]/50 flex items-center justify-between gap-2 transition-colors"
            >
              <div
                className="flex items-center gap-2 min-w-0 cursor-pointer"
                onClick={() =>
                  onOpenUserProfile({
                    id: dev.id,
                    username: dev.username,
                    displayName: dev.displayName,
                    avatarUrl: dev.avatarUrl,
                    fileIcon: dev.fileIcon,
                    status: isOnline ? 'Online' : 'Offline',
                    bio: `${dev.bio} • ${dev.city}`,
                  })
                }
              >
                <div className="relative flex-shrink-0">
                  <DualIdentityAvatar
                    avatarUrl={dev.avatarUrl}
                    fileIcon={dev.fileIcon}
                    size={28}
                    alt={dev.username}
                  />
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#181818] ${
                      isOnline ? 'bg-[#89d185]' : 'bg-[#858585]'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[12px] font-vscode-code text-[#cccccc] truncate flex items-center gap-1.5">
                    <span className="truncate">@{dev.username}</span>
                  </div>
                  <div className="text-[10px] text-[#858585] flex items-center gap-1 truncate">
                    <MapPin className="w-2.5 h-2.5 text-[#007acc]" />
                    <span>{dev.city}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                title={`Message @${dev.username}`}
                onClick={() =>
                  onSelectChat({
                    type: 'dm',
                    id: dev.id,
                    name: dev.username,
                    displayName: `@${dev.username}`,
                    fileIcon: dev.fileIcon,
                    avatarUrl: dev.avatarUrl,
                    status: isOnline ? 'Online' : 'Offline',
                    bio: dev.bio,
                  })
                }
                className="p-1.5 rounded bg-[#3c3c3c]/70 hover:bg-[#007acc] text-[#cccccc] hover:text-white cursor-pointer transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
              </button>
            </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
