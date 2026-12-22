import { Bell } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../../hooks/useSocket";
import { useAuth } from "../../hooks/useAuth";
import { getUnreadCount } from "../../services/api";

const NotificationBell = () => {
  const [count, setCount] = useState(0);
  const navigate = useNavigate();
  const socket = useSocket();
  const { user } = useAuth();

  const fetchCount = useCallback(async () => {
    if (!user) return;
    try {
      const res = await getUnreadCount();
      setCount(res.data.count);
    } catch { /* Keep the last known count until the next successful refresh. */ }
  }, [user]);

  useEffect(() => {
    const initial = setTimeout(fetchCount, 0);
    const interval = setInterval(fetchCount, 30000);
    return () => { clearTimeout(initial); clearInterval(interval); };
  }, [fetchCount]);

  useEffect(() => {
    if (!socket) return;

    const handleNotification = () => {
      setCount((prev) => prev + 1);
    };

    socket.on("connect", fetchCount);
    socket.on("notification", handleNotification);
    return () => { socket.off("connect", fetchCount); socket.off("notification", handleNotification); };
  }, [socket, fetchCount]);

  return (
    <button
      className="notification-bell"
      onClick={() => navigate("/notifications")}
      title="Notifications"
    >
      <Bell />
      {count > 0 && (
        <span className="notification-badge">{count > 9 ? "9+" : count}</span>
      )}
    </button>
  );
};

export default NotificationBell;