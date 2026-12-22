import { encryptVncChallenge } from '../../shared/vnc-des';

export interface RfbClientOptions {
  wsUrl: string;
  canvas: HTMLCanvasElement;
  password?: string;
  onStatus: (status: 'connecting' | 'connected' | 'error' | 'closed', message?: string) => void;
  onPasswordRequired?: () => void;
}

export class RfbClient {
  private ws: WebSocket | null = null;
  private readonly opts: RfbClientOptions;
  private buf = new Uint8Array(0);
  private phase: 'version' | 'security' | 'vncChallenge' | 'secResult' | 'serverInit' | 'running' = 'version';
  private fbWidth = 0;
  private fbHeight = 0;
  private bpp = 32;
  private pendingRects = 0;
  private currentRect: { x: number; y: number; w: number; h: number; enc: number } | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private buttonMask = 0;

  constructor(opts: RfbClientOptions) {
    this.opts = opts;
    this.ctx = opts.canvas.getContext('2d');
  }

  connect(): void {
    this.opts.onStatus('connecting');
    const ws = new WebSocket(this.opts.wsUrl);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onmessage = (ev) => {
      const incoming = new Uint8Array(ev.data as ArrayBuffer);
      const merged = new Uint8Array(this.buf.length + incoming.length);
      merged.set(this.buf, 0);
      merged.set(incoming, this.buf.length);
      this.buf = merged;
      this.processBuffer();
    };

    ws.onerror = () => {
      this.opts.onStatus('error', 'Falha na conexão WebSocket VNC');
    };

    ws.onclose = () => {
      this.opts.onStatus('closed');
    };
  }

  disconnect(): void {
    this.ws?.close();
    this.ws = null;
  }

  private consume(n: number): Uint8Array {
    const slice = this.buf.slice(0, n);
    this.buf = this.buf.slice(n);
    return slice;
  }

  private send(bytes: Uint8Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(bytes);
    }
  }

  private processBuffer(): void {
    let progressed = true;
    while (progressed) {
      progressed = false;

      if (this.phase === 'version' && this.buf.length >= 12) {
        this.consume(12);
        this.send(new TextEncoder().encode('RFB 003.008\n'));
        this.phase = 'security';
        progressed = true;
      } else if (this.phase === 'security' && this.buf.length >= 1) {
        const count = this.buf[0];
        if (count === 0) {
          this.opts.onStatus('error', 'Servidor VNC recusou a conexão');
          this.disconnect();
          return;
        }
        if (this.buf.length < 1 + count) return;
        const secData = this.consume(1 + count);
        const types = Array.from(secData.slice(1));
        if (types.includes(1) && !this.opts.password) {
          this.send(new Uint8Array([1])); // None
          this.phase = 'secResult';
          progressed = true;
        } else if (types.includes(2)) {
          if (!this.opts.password) {
            this.opts.onPasswordRequired?.();
            this.opts.onStatus('error', 'Este servidor VNC exige senha');
            this.disconnect();
            return;
          }
          this.send(new Uint8Array([2])); // VNC Auth (DES challenge)
          this.phase = 'vncChallenge';
          progressed = true;
        } else if (types.includes(1)) {
          this.send(new Uint8Array([1]));
          this.phase = 'secResult';
          progressed = true;
        } else {
          this.opts.onStatus('error', `Método de autenticação VNC não suportado (${types.join(', ')})`);
          this.disconnect();
          return;
        }
      } else if (this.phase === 'vncChallenge' && this.buf.length >= 16) {
        const challenge = this.consume(16);
        const response = encryptVncChallenge(challenge, this.opts.password || '');
        this.send(response);
        this.phase = 'secResult';
        progressed = true;
      } else if (this.phase === 'secResult' && this.buf.length >= 4) {
        const res = this.consume(4);
        const code = new DataView(res.buffer).getUint32(0, false);
        if (code !== 0) {
          this.opts.onStatus('error', 'Falha na autenticação VNC (senha incorreta)');
          this.disconnect();
          return;
        }
        this.send(new Uint8Array([1])); // ClientInit: shared=1
        this.phase = 'serverInit';
        progressed = true;
      } else if (this.phase === 'serverInit' && this.buf.length >= 24) {
        const view = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength);
        const nameLen = view.getUint32(20, false);
        if (this.buf.length < 24 + nameLen) return;
        const init = this.consume(24 + nameLen);
        const dv = new DataView(init.buffer);
        this.fbWidth = dv.getUint16(0, false);
        this.fbHeight = dv.getUint16(2, false);
        this.bpp = init[4];
        this.opts.canvas.width = this.fbWidth;
        this.opts.canvas.height = this.fbHeight;
        this.setEncodings();
        this.requestUpdate(false);
        this.phase = 'running';
        this.opts.onStatus('connected');
        progressed = true;
      } else if (this.phase === 'running') {
        progressed = this.processServerMessage();
      }
    }
  }

  private processServerMessage(): boolean {
    if (this.pendingRects > 0) {
      if (!this.currentRect) {
        if (this.buf.length < 12) return false;
        const hdr = this.consume(12);
        const dv = new DataView(hdr.buffer);
        this.currentRect = {
          x: dv.getUint16(0, false),
          y: dv.getUint16(2, false),
          w: dv.getUint16(4, false),
          h: dv.getUint16(6, false),
          enc: dv.getInt32(8, false)
        };
      }
      const rect = this.currentRect;
      if (rect.enc === 0) {
        const bytesPerPixel = Math.max(1, this.bpp / 8);
        const needed = rect.w * rect.h * bytesPerPixel;
        if (this.buf.length < needed) return false;
        const pixels = this.consume(needed);
        this.drawRawRect(rect.x, rect.y, rect.w, rect.h, pixels);
        this.currentRect = null;
        this.pendingRects--;
        if (this.pendingRects === 0) this.requestUpdate(true);
        return true;
      }
      if (rect.enc === 1) {
        if (this.buf.length < 4) return false;
        const coords = this.consume(4);
        const dv = new DataView(coords.buffer);
        const sx = dv.getUint16(0, false);
        const sy = dv.getUint16(2, false);
        if (this.ctx) {
          const img = this.ctx.getImageData(sx, sy, rect.w, rect.h);
          this.ctx.putImageData(img, rect.x, rect.y);
        }
        this.currentRect = null;
        this.pendingRects--;
        if (this.pendingRects === 0) this.requestUpdate(true);
        return true;
      }
      this.currentRect = null;
      this.pendingRects = 0;
      return false;
    }

    if (this.buf.length < 1) return false;
    const msgType = this.buf[0];
    if (msgType === 0) {
      if (this.buf.length < 4) return false;
      const hdr = this.consume(4);
      const count = new DataView(hdr.buffer).getUint16(2, false);
      this.pendingRects = count;
      if (count === 0) this.requestUpdate(true);
      return true;
    }
    if (msgType === 2) {
      this.consume(1);
      return true;
    }
    if (msgType === 3) {
      if (this.buf.length < 8) return false;
      const len = new DataView(this.buf.buffer, this.buf.byteOffset).getUint32(4, false);
      if (this.buf.length < 8 + len) return false;
      this.consume(8 + len);
      return true;
    }
    return false;
  }

  private drawRawRect(x: number, y: number, w: number, h: number, pixels: Uint8Array): void {
    if (!this.ctx || w <= 0 || h <= 0) return;
    const imgData = this.ctx.createImageData(w, h);
    const dst = imgData.data;
    for (let i = 0; i < w * h; i++) {
      const s = i * 4;
      const d = i * 4;
      dst[d] = pixels[s + 2] ?? 0;
      dst[d + 1] = pixels[s + 1] ?? 0;
      dst[d + 2] = pixels[s] ?? 0;
      dst[d + 3] = 255;
    }
    this.ctx.putImageData(imgData, x, y);
  }

  private setEncodings(): void {
    const out = new Uint8Array(4 + 8);
    const dv = new DataView(out.buffer);
    out[0] = 2;
    dv.setUint16(2, 2, false);
    dv.setInt32(4, 1, false);
    dv.setInt32(8, 0, false);
    this.send(out);
  }

  requestUpdate(incremental: boolean): void {
    const out = new Uint8Array(10);
    const dv = new DataView(out.buffer);
    out[0] = 3;
    out[1] = incremental ? 1 : 0;
    dv.setUint16(2, 0, false);
    dv.setUint16(4, 0, false);
    dv.setUint16(6, this.fbWidth, false);
    dv.setUint16(8, this.fbHeight, false);
    this.send(out);
  }

  sendPointer(x: number, y: number, mask?: number): void {
    if (mask !== undefined) this.buttonMask = mask;
    const out = new Uint8Array(6);
    const dv = new DataView(out.buffer);
    out[0] = 5;
    out[1] = this.buttonMask;
    dv.setUint16(2, Math.max(0, Math.round(x)), false);
    dv.setUint16(4, Math.max(0, Math.round(y)), false);
    this.send(out);
  }

  sendKey(keysym: number, down: boolean): void {
    const out = new Uint8Array(8);
    const dv = new DataView(out.buffer);
    out[0] = 4;
    out[1] = down ? 1 : 0;
    dv.setUint32(4, keysym >>> 0, false);
    this.send(out);
  }

  sendCtrlAltDel(): void {
    this.sendKey(0xffe3, true);
    this.sendKey(0xffe9, true);
    this.sendKey(0xffff, true);
    this.sendKey(0xffff, false);
    this.sendKey(0xffe9, false);
    this.sendKey(0xffe3, false);
  }
}
