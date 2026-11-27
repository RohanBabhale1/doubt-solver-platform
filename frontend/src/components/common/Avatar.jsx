import { mediaUrl } from '../../utils/media';
import { getInitials, getAvatarColor } from '../../utils/helpers';

const Avatar = ({ name = '', avatarUrl = null, size = 'md', className = '' }) => {
  const initials = getInitials(name);
  const bg = getAvatarColor(name);

  if (avatarUrl) {
    return (
      <img
        src={mediaUrl(avatarUrl)}
        alt={name}
        className={`avatar avatar-${size} ${className}`}
      />
    );
  }

  return (
    <div
      className={`avatar avatar-${size} ${className}`}
      style={{ background: bg }}
    >
      {initials}
    </div>
  );
};

export default Avatar;