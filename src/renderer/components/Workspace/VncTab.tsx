import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Monitor, RefreshCw } from 'lucide-react';
import type { VncTab as VncTabType } from '../../store/useAppStore';
import { RfbClient } from '../../utils/rfb-client';

function domKeyToKeysym(key: string): number | null {
  if (key.length === 1) return key.charCodeAt(0);
  const map: Record<string, number> = {
    Backspace: 0xff08,
    Tab: 0xff09,
    Enter: 0xff0d,
    Escape: 0xff1b,
    Delete: 0xffff,
    Home: 0xff50,
    Left: 0xff51,
    ArrowLeft: 0xff51,
    ArrowUp: 0xff52,
    ArrowRight: 0xff53,
    ArrowDown: 0xff54,
    PageUp: 0xff55,
    PageDown: 0xff56,
    End: 0xff57,
    Shift: 0xffe1,
    Control: 0xffe3,
    Alt: 0xffe9
  };
  return map[key] ?? null;
}

export function VncTab({ tab }: { tab: VncTabType }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clientRef = useRef<RfbClient | null>(null);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error' | 'closed'>('connecting');
  const [errorMsg, setErrorMsg] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [activePassword, setActivePassword] = useState<string | undefined>(undefined);
  const [reconnectSeq, setReconnectSeq] = useState(0);

  useEffect(() => {
    let active = true;
    const start = async () => {
      try {
        let pw = activePassword;
        if (pw === undefined && tab.credentialId) {
          pw = (await window.termx.vncGetCredential(tab.credentialId)) ?? undefined;
        }
        const proxy = await window.termx.vncStartProxy(tab.id, tab.host, tab.port);
        if (!active || !canvasRef.current) return;
        setNeedsPassword(false);
        setErrorMsg('');
        const rfb = new RfbClient({
          wsUrl: proxy.wsUrl,
          canvas: canvasRef.current,
          password: pw,
          onStatus: (st, msg) => {
            setStatus(st);
            if (msg) setErrorMsg(msg);
          },
          onPasswordRequired: () => {
            setNeedsPassword(true);
          }
        });
        clientRef.current = rfb;
        rfb.connect();
      } catch (err) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao iniciar proxy VNC');
      }
    };
    void start();
    return () => {
      active = false;
      clientRef.current?.disconnect();
      void window.termx.vncStopProxy(tab.id);
    };
  }, [tab.id, tab.host, tab.port, reconnectSeq]);

  const submitPassword = (e: FormEvent) => {
    e.preventDefault();
    setActivePassword(passwordInput);
    setReconnectSeq((n) => n + 1);
  };

  const toCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * c.width;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * c.height;
    return { x, y };
  };

  return (
    <div className="flex h-full flex-col bg-canvas">
      <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-3 py-1.5 text-[12px]">
        <div className="flex items-center gap-2">
          <Monitor className="h-3.5 w-3.5 text-fg-secondary" />
          <span className="font-medium text-fg-primary">
            VNC {tab.host}:{tab.port}
          </span>
          <span className="text-[11px] text-fg-muted">({status})</span>
          {errorMsg && <span className="text-[11px] text-danger-text">— {errorMsg}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => clientRef.current?.requestUpdate(false)}
            className="btn-secondary py-0.5 text-[11px]"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Redesenhar</span>
          </button>
          <button
            onClick={() => clientRef.current?.sendCtrlAltDel()}
            className="btn-secondary py-0.5 text-[11px]"
          >
            Ctrl+Alt+Del
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-auto bg-canvas p-2">
        {needsPassword && (
          <form
            onSubmit={submitPassword}
            className="absolute z-10 w-80 space-y-3 rounded-[8px] border border-border-default bg-surface p-4 shadow-2xl"
          >
            <div className="text-[13px] font-medium text-fg-primary">Senha VNC</div>
            <input
              type="password"
              autoFocus
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Digite a senha do servidor VNC"
              className="surface-input"
            />
            <button type="submit" className="btn-primary w-full">
              Conectar
            </button>
          </form>
        )}
        <canvas
          ref={canvasRef}
          tabIndex={0}
          onMouseMove={(e) => {
            const { x, y } = toCanvasCoords(e);
            clientRef.current?.sendPointer(x, y);
          }}
          onMouseDown={(e) => {
            e.currentTarget.focus();
            const { x, y } = toCanvasCoords(e);
            const mask = e.button === 0 ? 1 : e.button === 1 ? 2 : 4;
            clientRef.current?.sendPointer(x, y, mask);
          }}
          onMouseUp={(e) => {
            const { x, y } = toCanvasCoords(e);
            clientRef.current?.sendPointer(x, y, 0);
          }}
          onKeyDown={(e) => {
            e.preventDefault();
            const ks = domKeyToKeysym(e.key);
            if (ks !== null) clientRef.current?.sendKey(ks, true);
          }}
          onKeyUp={(e) => {
            e.preventDefault();
            const ks = domKeyToKeysym(e.key);
            if (ks !== null) clientRef.current?.sendKey(ks, false);
          }}
          className="max-h-full max-w-full cursor-crosshair border border-border-subtle outline-none"
        />
      </div>
    </div>
  );
}
