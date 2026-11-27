export function captureVerificationToken(browser) {
  if (browser.location.pathname !== '/verify-email') return '';
  const token = new URLSearchParams(browser.location.search).get('token') || '';
  browser.history.replaceState(browser.history.state, '', '/verify-email');
  return /^[a-f0-9]{64}$/.test(token) ? token : '';
}
export const retrySeconds = (response, fallback = 60) => Math.max(1, Number(response?.retryAfter || response?.resendAfter) || fallback);
