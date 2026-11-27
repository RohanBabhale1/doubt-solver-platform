export const mediaUrl = (path) => {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return new URL(path, new URL(apiUrl, window.location.origin)).href;
};
