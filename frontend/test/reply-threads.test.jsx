import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import ReplyThread from '../src/components/reply/ReplyThread';
import ReplyForm from '../src/components/reply/ReplyForm';
import { buildReplyThreads } from '../src/utils/replyThreads';
vi.mock('../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'student', name: 'Student' } }) }));
vi.mock('../src/hooks/useSocket', () => ({ useSocket: () => null }));
vi.mock('../src/services/api', () => ({ toggleVote: vi.fn(), acceptReply: vi.fn(), deleteReply: vi.fn() }));
afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());
const reply = (id, parentReplyId = null, overrides = {}) => ({ id, parentReplyId, doubtId: 'd', body: `Body ${id}`, authorId: id, author: { name: id }, voteCount: 0, createdAt: '2026-11-28T00:00:00Z', ...overrides });
it('builds nested discussions from unordered flat replies without dropping legacy or orphan answers', () => {
  const trees = buildReplyThreads([reply('grandchild', 'child'), reply('child', 'root'), reply('root'), reply('legacy', undefined), reply('orphan', 'removed')]);
  expect(trees.map(r => r.id)).toEqual(['root', 'legacy', 'orphan']);
  expect(trees[0].children[0].id).toBe('child'); expect(trees[0].children[0].children[0].id).toBe('grandchild');
});
it('keeps accepted root answers first and sorts children chronologically', () => {
  const trees = buildReplyThreads([reply('popular', null, { voteCount: 9 }), reply('accepted', null, { isAccepted: true }), reply('later', 'accepted', { createdAt: '2026-11-28T03:00:00Z' }), reply('earlier', 'accepted')]);
  expect(trees[0].id).toBe('accepted'); expect(trees[0].children.map(r => r.id)).toEqual(['earlier', 'later']);
});
it('malformed cyclic data cannot create recursive UI loops', () => {
  const trees = buildReplyThreads([reply('a', 'b'), reply('b', 'a')]);
  expect(trees.length).toBe(2); expect(trees.every(r => r.children.length === 0)).toBe(true);
});
it('Reply opens a targeted form and submits the selected answer ID', async () => {
  const submit = vi.fn().mockResolvedValue(undefined);
  render(<ReplyThread reply={{ ...reply('parent'), children: [] }} doubtId="d" onSubmit={submit} />);
  fireEvent.click(screen.getByRole('button', { name: 'Reply', exact: true }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Reply to parent' }), { target: { value: 'My clarification' } });
  fireEvent.click(screen.getByRole('button', { name: /Post Reply/ }));
  await waitFor(() => expect(submit).toHaveBeenCalledWith('My clarification', 'parent'));
  await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
});
it('failed nested submission preserves the draft and shows a retryable error', async () => {
  const submit = vi.fn().mockRejectedValue({ response: { data: { message: 'Please retry later' } } });
  render(<ReplyThread reply={{ ...reply('parent'), children: [] }} doubtId="d" onSubmit={submit} />);
  fireEvent.click(screen.getByRole('button', { name: 'Reply', exact: true }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Keep my draft' } });
  fireEvent.click(screen.getByRole('button', { name: /Post Reply/ }));
  await screen.findByRole('alert'); expect(screen.getByRole('alert').textContent).toBe('Please retry later');
  expect(screen.getByRole('textbox').value).toBe('Keep my draft');
});
it('threads can be collapsed and expanded without losing child replies', () => {
  const tree = buildReplyThreads([reply('root'), reply('child', 'root')])[0];
  render(<ReplyThread reply={tree} doubtId="d" onSubmit={vi.fn()} />);
  const child = screen.getByRole('article', { name: 'Reply by child' }); expect(within(child).getByText('Body child')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Hide replies/ })); expect(screen.queryByRole('article', { name: 'Reply by child' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Show replies/ })); expect(screen.getByRole('article', { name: 'Reply by child' })).toBeTruthy();
});
it('root answer form clears only after successful submission', async () => {
  const submit = vi.fn().mockResolvedValue(undefined);
  render(<ReplyForm doubtId="d" onSubmit={submit} />);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Root answer' } });
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', ctrlKey: true });
  await waitFor(() => expect(submit).toHaveBeenCalledWith('Root answer'));
  await waitFor(() => expect(screen.getByRole('textbox').value).toBe(''));
});
