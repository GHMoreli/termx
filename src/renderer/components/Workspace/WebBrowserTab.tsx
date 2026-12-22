import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Globe, Lock, RotateCw } from 'lucide-react';
import type { WebTab } from '../../store/useAppStore';

export function WebBrowserTab({ tab }: { tab: WebTab }) {
  const webviewRef = useRef<
    HTMLElement & {
      goBack: () => void;
      goForward: () => void;
      reload: () => void;
      loadURL: (url: string) => void;
    }
  >(null);

  const [urlInput, setUrlInput] = useState(tab.url);
  const [currentUrl, setCurrentUrl] = useState(tab.url);

  useEffect(() => {
    const el = webviewRef.current;
    if (!el) return;
    const onNavigate = (ev: Event & { url?: string }) => {
      if (ev.url) {
        setCurrentUrl(ev.url);
        setUrlInput(ev.url);
      }
    };
    el.addEventListener('did-navigate', onNavigate);
    el.addEventListener('did-navigate-in-page', onNavigate);
    return () => {
      el.removeEventListener('did-navigate', onNavigate);
      el.removeEventListener('did-navigate-in-page', onNavigate);
    };
  }, []);

  const navigate = (e: FormEvent) => {
    e.preventDefault();
    let target = urlInput.trim();
    if (!target) return;
    if (!/^https?:\/\//i.test(target) && target !== 'about:blank') {
      target = `https://${target}`;
    }
    setUrlInput(target);
    setCurrentUrl(target);
    webviewRef.current?.loadURL(target);
  };

  return (
    <div className="flex h-full flex-col bg-canvas">
      <form
        onSubmit={navigate}
        className="flex items-center gap-1.5 border-b border-border-subtle bg-surface px-3 py-1.5 text-[12px]"
      >
        <button
          type="button"
          onClick={() => webviewRef.current?.goBack()}
          title="Voltar"
          className="rounded p-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => webviewRef.current?.goForward()}
          title="Avançar"
          className="rounded p-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => webviewRef.current?.reload()}
          title="Recarregar"
          className="rounded p-1 text-fg-secondary hover:bg-hover hover:text-fg-primary"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>

        <div className="flex flex-1 items-center gap-2 rounded-[5px] border border-border-default bg-canvas px-2.5 py-1">
          {currentUrl.startsWith('https://') ? (
            <Lock className="h-3.5 w-3.5 shrink-0 text-status-ok" />
          ) : (
            <Globe className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
          )}
          <input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="w-full bg-transparent text-[12px] text-fg-primary outline-none"
            placeholder="https://..."
          />
        </div>
      </form>

      <div className="min-h-0 flex-1 bg-white">
        <webview ref={webviewRef as never} src={tab.url} className="h-full w-full" />
      </div>
    </div>
  );
}
