import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import VerifyEmail from '../src/pages/VerifyEmail';
import CheckEmail from '../src/pages/CheckEmail';
import Register from '../src/pages/Register';
import Login from '../src/pages/Login';
import Admin from '../src/pages/Admin';
import * as api from '../src/services/api';
import { captureVerificationToken } from '../src/utils/verification';
const auth = vi.hoisted(() => ({ user: null, loading: false, loginUser: vi.fn() }));
vi.mock('../src/hooks/useAuth', () => ({ useAuth: () => auth }));
vi.mock('../src/services/api', () => ({ verifyEmail: vi.fn(), resendVerification: vi.fn(), register: vi.fn(), login: vi.fn(), getAdminUsers: vi.fn(), deleteUser: vi.fn(), removeUpload: vi.fn() }));
afterEach(cleanup);
beforeEach(() => { vi.clearAllMocks(); auth.user = null; });
const renderPage = (element, state) => render(<MemoryRouter initialEntries={[{ pathname: '/', state }]}>{element}</MemoryRouter>);
function Destination() { const { state } = useLocation(); return <p>Pending: {state.email}</p>; }
function authPage(Page) { return renderPage(<Routes><Route path="/" element={createElement(Page)} /><Route path="/check-email" element={<Destination />} /></Routes>); }
const fill = (container, values) => {
  const inputs = container.querySelectorAll('input');
  values.forEach((value, index) => fireEvent.change(inputs[index], { target: { value } }));
};
describe('verification pages', () => {
  it('captures and removes token, preserving router history state', () => {
    const browser = { location: { pathname: '/verify-email', search: '?token=' + 'a'.repeat(64) }, history: { state: { key: 'key' }, replaceState: vi.fn() } };
    expect(captureVerificationToken(browser)).toBe('a'.repeat(64));
    expect(browser.history.replaceState).toHaveBeenCalledWith({ key: 'key' }, '', '/verify-email');
    browser.location.search = '?token=bad'; expect(captureVerificationToken(browser)).toBe('');
  });
  it('requires an explicit confirmation before posting; success links to login', async () => {
    api.verifyEmail.mockResolvedValue({ data: {} });
    renderPage(<VerifyEmail token={'a'.repeat(64)} />);
    expect(api.verifyEmail).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Verify email address' }));
    await screen.findByText('Email verified!');
    expect(api.verifyEmail).toHaveBeenCalledWith('a'.repeat(64));
    expect(screen.getByText('Continue to login').getAttribute('href')).toBe('/login');
  });
  it.each(['invalid', 'expired', 'already used'])('shows recovery for %s tokens', async reason => {
    api.verifyEmail.mockRejectedValue({ response: { status: 400, data: { message: `Link ${reason}` } } });
    renderPage(<VerifyEmail token={'a'.repeat(64)} />);
    fireEvent.click(screen.getByRole('button'));
    await screen.findByText(`Link ${reason}`);
    expect(screen.getByText('Request a new verification email').getAttribute('href')).toBe('/check-email');
  });
  it('missing token does not call verification', () => {
    renderPage(<VerifyEmail token="" />); expect(api.verifyEmail).not.toHaveBeenCalled();
    expect(screen.getByText('Request a new verification email')).toBeTruthy();
  });
  it('allows retry after network failure', async () => {
    api.verifyEmail.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
    renderPage(<VerifyEmail token={'a'.repeat(64)} />); fireEvent.click(screen.getByRole('button'));
    await screen.findByText('Verification is temporarily unavailable. Please retry.');
    fireEvent.click(screen.getByRole('button')); await screen.findByText('Email verified!');
  });
  it('shows server cooldown after resend and disables the button', async () => {
    api.resendVerification.mockResolvedValue({ data: { message: 'Email requested', resendAfter: 60 } });
    renderPage(<CheckEmail />, { email: 'student@example.com' });
    fireEvent.click(screen.getByRole('button', { name: 'Resend verification' }));
    await screen.findByText('Email requested');
    expect(screen.getByRole('button').disabled).toBe(true);
    expect(screen.getByRole('button').textContent).toContain('60s');
  });
  it('shows delivery-request failure and rate-limit recovery', async () => {
    api.resendVerification.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce({ response: { status: 429, data: { message: 'Wait', retryAfter: 120 } } });
    renderPage(<CheckEmail />, { email: 'student@example.com' }); fireEvent.click(screen.getByRole('button'));
    await screen.findByText('Could not request email delivery. Please try again.');
    fireEvent.click(screen.getByRole('button')); await screen.findByText('Wait');
    expect(screen.getByRole('button').textContent).toContain('120s');
  });
  it('registration goes to pending state without storing a JWT', async () => {
    api.register.mockResolvedValue({ data: { verificationRequired: true, resendAfter: 60 } });
    const { container } = authPage(Register); fill(container, ['Student', 'student@example.com', 'password123']);
    fireEvent.click(screen.getByRole('button')); await screen.findByText('Pending: student@example.com');
    expect(auth.loginUser).not.toHaveBeenCalled();
  });
  it('unverified login goes to verification recovery', async () => {
    api.login.mockRejectedValue({ response: { status: 403, data: { code: 'EMAIL_NOT_VERIFIED' } } });
    const { container } = authPage(Login); fill(container, ['student@example.com', 'password123']);
    fireEvent.click(screen.getByRole('button')); await screen.findByText('Pending: student@example.com');
    expect(auth.loginUser).not.toHaveBeenCalled();
  });
  it('verified login stores the returned session', async () => {
    const user = { id: 'u', emailVerified: true };
    api.login.mockResolvedValue({ data: { token: 'jwt', user } });
    const { container } = authPage(Login); fill(container, ['student@example.com', 'password123']); fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(auth.loginUser).toHaveBeenCalledWith('jwt', user));
  });
  it('ordinary users cannot render admin controls or fetch private user list', () => {
    auth.user = { id: 'u', isAdmin: false }; renderPage(<Admin />);
    expect(screen.getByText('Administrator access required')).toBeTruthy(); expect(api.getAdminUsers).not.toHaveBeenCalled();
  });
  it('admin deletion asks for confirmation and protects own account in UI', async () => {
    auth.user = { id: 'admin', isAdmin: true };
    api.getAdminUsers.mockResolvedValue({ data: { users: [{ id: 'admin', email: 'owner@example.com', name: 'Owner', _count: { doubts: 1, replies: 1 } }, { id: 'other', email: 'other@example.com', name: 'Other', _count: { doubts: 1, replies: 1 } }], total: 2, pages: 1 } });
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderPage(<Admin />); await screen.findByText('Owner');
    const buttons = screen.getAllByText('Delete user and posts'); expect(buttons[0].disabled).toBe(true);
    fireEvent.click(buttons[1]); expect(window.confirm).toHaveBeenCalled(); expect(api.deleteUser).not.toHaveBeenCalled();
  });
});
