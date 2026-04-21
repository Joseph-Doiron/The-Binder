// AI-assisted: wraps hard browser navigations so auth flows can force a full
// reload after sign-in while tests mock the redirect without patching jsdom.
export function navigateTo(path: string) {
  window.location.assign(path);
}
