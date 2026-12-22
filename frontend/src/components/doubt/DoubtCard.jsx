import { Bookmark, CircleCheck, Eye, MessageCircle } from "lucide-react";
import { mediaUrl } from '../../utils/media';
import { useNavigate } from "react-router-dom";
import Avatar from "../common/Avatar";
import { formatRelativeTime, getSubjectPhoto } from "../../utils/helpers";

const DoubtCard = ({ doubt }) => {
  const navigate = useNavigate();
  const subjectName = doubt.subject?.name || "";

  return (
    <div className="doubt-card" onClick={() => navigate(`/doubts/${doubt.id}`)}>
      <div className="doubt-card-banner">
        <img
          src={doubt.imageUrl ? mediaUrl(doubt.imageUrl) : getSubjectPhoto(subjectName)}
          alt={doubt.imageUrl ? doubt.title : ""}
          loading="lazy"
        />
        <span className="doubt-card-subject-badge">{subjectName}</span>
        <button
          className="doubt-card-bookmark"
          onClick={(e) => e.stopPropagation()}
          title="Bookmark"
        >
          <Bookmark />
        </button>
        {doubt.isSolved && (
          <div className="solved-overlay">
            <span className="solved-label"><CircleCheck /> Solved</span>
          </div>
        )}
      </div>

      <div className="doubt-card-body">
        <div className="doubt-card-author">
          <Avatar
            name={doubt.author?.name}
            avatarUrl={doubt.author?.avatarUrl}
            size="sm"
          />
          <span className="doubt-card-author-name">{doubt.author?.name}</span>
        </div>

        <h3 className="doubt-card-title">{doubt.title}</h3>

        <div className="doubt-card-footer">
          <div className="doubt-card-stat">
            <span><MessageCircle /></span>
            <span>{doubt._count?.replies || 0} replies</span>
          </div>
          <div className="doubt-card-stat">
            <span><Eye /></span>
            <span>{doubt.viewCount || 0}</span>
          </div>
          <div className="doubt-card-stat">
            <span style={{ color: "var(--text-light)" }}>
              {formatRelativeTime(doubt.createdAt)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DoubtCard;