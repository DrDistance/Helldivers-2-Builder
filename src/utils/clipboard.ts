/**
 * Copy text with graceful fallback.
 * 1. Async Clipboard API (requires secure context + permission)
 * 2. Legacy execCommand('copy') via hidden textarea
 * Returns true on success. Callers should show a manual-copy prompt on false.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Build a direct link that opens the given loadout share code in the Builder. */
export function buildShareLink(code: string): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}#/b/${encodeURIComponent(code)}`;
}
