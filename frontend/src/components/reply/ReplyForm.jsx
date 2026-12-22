import { Hourglass, Send } from "lucide-react";
import { useState, useRef, useCallback, useEffect } from "react";
import { useSocket } from "../../hooks/useSocket";
import { useAuth } from "../../hooks/useAuth";

const ReplyForm = ({ doubtId, onSubmit, onCancel, label = "Your answer" }) => {
  const [error, setError] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const socket = useSocket();
  const { user } = useAuth();
  const typingTimer = useRef(null);
  const isTyping = useRef(false);

  useEffect(() => () => {
    clearTimeout(typingTimer.current);
    if (isTyping.current) socket?.emit('typing_stop', { doubtId });
  }, [socket, doubtId]);

  const handleTyping = useCallback(
    (value) => {
      setBody(value);

      if (!socket || !user || !doubtId) return;

      if (!isTyping.current) {
        isTyping.current = true;
        socket.emit("typing_start", {
          doubtId,
          userId: user.id,
          userName: user.name.split(" ")[0],
        });
      }

      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => {
        isTyping.current = false;
        socket.emit("typing_stop", { doubtId, userId: user.id });
      }, 2000);
    },
    [socket, user, doubtId],
  );

  const handleSubmit = async () => {
    if (!body.trim() || submitting) return;

    if (socket && user) {
      socket.emit("typing_stop", { doubtId, userId: user.id });
      isTyping.current = false;
      clearTimeout(typingTimer.current);
    }

    setError("");
    setSubmitting(true);
    try {
      await onSubmit(body.trim());
      setBody("");
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to post reply. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="reply-form">
      {error && <p role="alert" className="alert alert-error">{error}</p>}
      <textarea
        aria-label={label}
        maxLength={20000}
        disabled={submitting}
        className="form-input"
        placeholder="Write your answer here... Be clear, concise, and helpful."
        value={body}
        onChange={(e) => handleTyping(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.ctrlKey) handleSubmit();
        }}
      />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginTop: 12,
        }}
      >
        <span style={{ fontSize: 12, color: "var(--text-light)" }}>
          Press Ctrl+Enter to submit
        </span>
        {onCancel && <button className="btn btn-ghost" disabled={submitting} onClick={onCancel}>Cancel</button>}
        <button
          className="btn btn-primary"
          onClick={handleSubmit}
          disabled={!body.trim() || submitting}
        >
          {submitting ? <><Hourglass /> Posting...</> : <><Send /> Post Reply</>}
        </button>
      </div>
    </div>
  );
};

export default ReplyForm;