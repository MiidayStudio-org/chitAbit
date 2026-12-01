import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { OnlineUser } from '../types';

// An explicit socket origin takes precedence for deployments with a separate Node server.
export const socketEnabled = Boolean(import.meta.env.VITE_SOCKET_URL) ||
  import.meta.env.VITE_ENABLE_SOCKET_IO !== 'false';

export interface ChannelMember {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarUrl?: string | null;
  fileIcon: string;
  status: string;
  bio: string;
}

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  onlineUsers: OnlineUser[];
  onlineUserIds: Set<string>;
  channelMembers: ChannelMember[];
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token, logout } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [channelMembers, setChannelMembers] = useState<ChannelMember[]>([]);

  useEffect(() => {
    if (!socketEnabled) return;
    // If not logged in, disconnect socket if open
    if (!user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    // Old sessions saved before tokens were required: make the user log in again
    if (!token) {
      logout();
      return;
    }

    const socketBase = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '/';
    const s = io(socketBase, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      auth: { token },
    });

    s.on('connect_error', (err) => {
      if (err.message === 'Unauthorized') {
        logout();
      }
    });

    s.on('connect', () => {
      setIsConnected(true);
      // Announce user
      s.emit('user:join', {
        userId: user.id,
        username: user.username,
        displayName: user.displayName,
        avatarColor: user.avatarColor,
        channelId: 'general',
      });
    });

    s.on('disconnect', () => {
      setIsConnected(false);
    });

    s.on('presence:update', (data: { onlineUsers: OnlineUser[] }) => {
      const list = data.onlineUsers || [];
      setOnlineUsers(list);
      setOnlineUserIds(new Set(list.map((u) => u.id)));
    });

    s.on('presence:sync', (data: { onlineUserIds: string[]; members: ChannelMember[] }) => {
      if (Array.isArray(data.onlineUserIds)) {
        setOnlineUserIds(new Set(data.onlineUserIds));
      }
      if (Array.isArray(data.members)) {
        setChannelMembers(data.members);
      }
    });

    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, [user?.id, token]);

  return (
    <SocketContext.Provider value={{ socket, isConnected, onlineUsers, onlineUserIds, channelMembers }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) throw new Error('useSocket must be used within a SocketProvider');
  return context;
};
