// Shadows are off while we weigh their load-time cost. Add ?shadows=1 to the URL to compare.
export const SHADOWS = new URLSearchParams(window.location.search).get('shadows') === '1';
