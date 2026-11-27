import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth';

import { SocketContext } from './SocketContextValue';
export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [socket] = useState(() => io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 60000,
    auth: (callback) => callback({ token: localStorage.getItem('token') }),
  }));

  useEffect(() => {
    socket.connect();
    return () => { socket.disconnect(); };
  }, [socket, user?.id]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
};
