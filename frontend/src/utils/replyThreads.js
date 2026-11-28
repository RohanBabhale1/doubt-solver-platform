export const MAX_REPLY_DEPTH = 8;
// API responses stay flat; parent IDs make them easy to merge with live events.
export function buildReplyThreads(replies) {
  const nodes = new Map(replies.map(reply => [reply.id, { ...reply, children: [] }]));
  const roots = [];
  for (const node of nodes.values()) {
    const parent = nodes.get(node.parentReplyId);
    const seen = new Set([node.id]);
    let ancestor = parent;
    while (ancestor && !seen.has(ancestor.id)) {
      seen.add(ancestor.id);
      ancestor = nodes.get(ancestor.parentReplyId);
    }
    if (parent && !ancestor) parent.children.push(node);
    else roots.push(node);
  }
  const sortChildren = node => {
    node.children.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    node.children.forEach(sortChildren);
  };
  roots.forEach(sortChildren);
  return roots.sort((a, b) => Number(Boolean(b.isAccepted)) - Number(Boolean(a.isAccepted)) || b.voteCount - a.voteCount || new Date(a.createdAt) - new Date(b.createdAt));
}
