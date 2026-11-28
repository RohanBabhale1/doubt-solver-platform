import { useState } from 'react';
import ReplyCard from './ReplyCard';
import ReplyForm from './ReplyForm';
import { MAX_REPLY_DEPTH } from '../../utils/replyThreads';

export default function ReplyThread({ reply, doubtId, doubtAuthorId, onSubmit, onAccepted, onDeleted, onVoted, depth = 0 }) {
  const [replying, setReplying] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  return <article className={`reply-thread ${depth > 0 ? 'reply-thread-nested' : ''}`} aria-label={`Reply by ${reply.author?.name || 'student'}`}>
    <ReplyCard reply={reply} doubtAuthorId={doubtAuthorId} onAccepted={onAccepted} onDeleted={onDeleted} onVoted={onVoted}
      onReply={depth < MAX_REPLY_DEPTH ? () => { setReplying(value => !value); setCollapsed(false); } : undefined} />
    {replying && <div className="thread-composer">
      <p>Replying to <strong>{reply.author?.name}</strong></p>
      <ReplyForm doubtId={doubtId} label={`Reply to ${reply.author?.name || 'answer'}`} onCancel={() => setReplying(false)} onSubmit={async body => {
        await onSubmit(body, reply.id);
        setReplying(false);
      }} />
    </div>}
    {reply.children.length > 0 && <>
      <button type="button" className="thread-toggle" aria-expanded={!collapsed} aria-controls={`thread-${reply.id}`} onClick={() => setCollapsed(value => !value)}>
        {collapsed ? 'Show replies' : 'Hide replies'} ({reply.children.length})
      </button>
      <div id={`thread-${reply.id}`} hidden={collapsed} className={depth >= 2 ? 'thread-children thread-children-flat' : 'thread-children'}>
        {reply.children.map(child => <ReplyThread key={child.id} reply={child} doubtId={doubtId} doubtAuthorId={doubtAuthorId}
          onSubmit={onSubmit} onAccepted={onAccepted} onDeleted={onDeleted} onVoted={onVoted} depth={depth + 1} />)}
      </div>
    </>}
  </article>;
}
