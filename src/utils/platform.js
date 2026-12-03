/**
 * Detects whether the user is on an Apple platform (macOS / iOS / iPadOS)
 * so UI controls show platform-accurate shortcut hints (⌘K vs Ctrl+K).
 */
export function isApplePlatform(
  navigatorLike = typeof navigator !== 'undefined' ? navigator : null
) {
  if (!navigatorLike) return false;
  const platform =
    navigatorLike.userAgentData?.platform ||
    navigatorLike.platform ||
    navigatorLike.userAgent ||
    '';
  return /mac|iphone|ipad|ipod/i.test(String(platform));
}

export function getSearchShortcutLabel(navigatorLike) {
  return isApplePlatform(navigatorLike) ? '⌘K' : 'Ctrl+K';
}
