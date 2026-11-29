export type BridgeCommand = 'PAUSE' | 'RESUME' | 'MUTE' | 'UNMUTE' | 'RESET' | 'SET_QUALITY' | 'DISPOSE';

export interface BridgeHandlers {
  appId: string;
  onPause?: () => void;
  onResume?: () => void;
  onMute?: (muted: boolean) => void;
  onReset?: () => void;
  onQuality?: (quality: string) => void;
  onDispose?: () => void;
}

export function getTrustedOrigin(): string {
  if (typeof window === 'undefined') return '*';
  return window.location.origin && window.location.origin !== 'null' ? window.location.origin : '*';
}

export function isTrustedMessageEvent(e: MessageEvent): boolean {
  if (typeof window === 'undefined') return false;
  if (e.source && window.parent && e.source !== window.parent && e.source !== window) return false;
  const expected = window.location.origin;
  if (expected && expected !== 'null' && e.origin && e.origin !== expected) return false;
  return true;
}

export function postBridgeReady(appId: string, capabilities: Record<string, boolean> = {}): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  try {
    window.parent.postMessage(
      {
        type: 'SANGI_APP_READY',
        id: appId,
        capabilities: { webgpu: 'gpu' in navigator, webgl2: true, touch: 'ontouchstart' in window, audio: true, ...capabilities },
      },
      getTrustedOrigin()
    );
  } catch {
    /* ignore cross-origin post failures */
  }
}

export function attachBridgeLifecycle(handlers: BridgeHandlers): () => void {
  if (typeof window === 'undefined') return () => {};
  postBridgeReady(handlers.appId);

  const onMessage = (e: MessageEvent) => {
    if (!isTrustedMessageEvent(e) || !e.data || typeof e.data !== 'object') return;
    const d = e.data as { type?: string; command?: string; muted?: boolean; quality?: string; payload?: { muted?: boolean; quality?: string } };
    const cmd = d.type === 'SANGI_COMMAND' && d.command
      ? String(d.command).toUpperCase()
      : typeof d.type === 'string' && d.type.startsWith('SANGI_APP_')
        ? d.type.slice('SANGI_APP_'.length).toUpperCase()
        : '';

    if (cmd === 'PAUSE') handlers.onPause?.();
    else if (cmd === 'RESUME') handlers.onResume?.();
    else if (cmd === 'MUTE') handlers.onMute?.(typeof d.muted === 'boolean' ? d.muted : typeof d.payload?.muted === 'boolean' ? d.payload.muted : true);
    else if (cmd === 'UNMUTE') handlers.onMute?.(false);
    else if (cmd === 'RESET') handlers.onReset?.();
    else if (cmd === 'SET_QUALITY') {
      const q = d.quality || d.payload?.quality;
      if (q) handlers.onQuality?.(q);
    } else if (cmd === 'DISPOSE') handlers.onDispose?.();
  };

  const onSangiPause = () => handlers.onPause?.();
  const onSangiResume = () => handlers.onResume?.();
  const onSangiMute = (e: Event) => handlers.onMute?.(Boolean((e as CustomEvent<{ muted?: boolean }>).detail?.muted));
  const onSangiReset = () => handlers.onReset?.();
  const onSangiQuality = (e: Event) => {
    const q = (e as CustomEvent<{ quality?: string }>).detail?.quality;
    if (q) handlers.onQuality?.(q);
  };
  const onSangiDispose = () => handlers.onDispose?.();

  window.addEventListener('message', onMessage);
  window.addEventListener('sangi:pause', onSangiPause);
  window.addEventListener('sangi:resume', onSangiResume);
  window.addEventListener('sangi:mute', onSangiMute);
  window.addEventListener('sangi:reset', onSangiReset);
  window.addEventListener('sangi:quality', onSangiQuality);
  window.addEventListener('sangi:dispose', onSangiDispose);

  return () => {
    window.removeEventListener('message', onMessage);
    window.removeEventListener('sangi:pause', onSangiPause);
    window.removeEventListener('sangi:resume', onSangiResume);
    window.removeEventListener('sangi:mute', onSangiMute);
    window.removeEventListener('sangi:reset', onSangiReset);
    window.removeEventListener('sangi:quality', onSangiQuality);
    window.removeEventListener('sangi:dispose', onSangiDispose);
  };
}
