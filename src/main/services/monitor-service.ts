import type { BrowserWindow } from 'electron';
import { IPC } from '../../shared/ipc-channels';
import type { RemoteMetrics } from '../../shared/types';
import type { SshManager } from './ssh-manager';

interface MonitorSessionState {
  timer: NodeJS.Timeout;
  prevCpuTotal?: number;
  prevCpuIdle?: number;
  prevRxBytes?: number;
  prevTxBytes?: number;
  prevTime?: number;
  inFlight: boolean;
  failedPolls: number;
}

const PROBE_CMD =
  'echo "HOST=$(hostname)"; ' +
  'head -n 1 /proc/stat 2>/dev/null; ' +
  'grep -E "^(MemTotal|MemAvailable|Buffers|Cached|MemFree):" /proc/meminfo 2>/dev/null; ' +
  'df -P / 2>/dev/null | tail -n 1; ' +
  'awk \'NR>2 && $1 !~ /^lo:/ {rx+=$2; tx+=$10} END {printf "NET %d %d\\n", rx, tx}\' /proc/net/dev 2>/dev/null; ' +
  'cat /proc/uptime 2>/dev/null';

export class MonitorService {
  private readonly active = new Map<string, MonitorSessionState>();
  private readonly ssh: SshManager;
  private readonly getWindow: () => BrowserWindow | null;

  constructor(ssh: SshManager, getWindow: () => BrowserWindow | null) {
    this.ssh = ssh;
    this.getWindow = getWindow;
    this.ssh.onDisconnect((id) => this.stop(id));
  }

  start(connectionId: string): void {
    if (this.active.has(connectionId)) return;

    const state: MonitorSessionState = {
      inFlight: false,
      failedPolls: 0,
      timer: setInterval(() => {
        void this.poll(connectionId, state);
      }, 2500)
    };
    this.active.set(connectionId, state);
    void this.poll(connectionId, state);
  }

  stop(connectionId: string): void {
    const state = this.active.get(connectionId);
    if (!state) return;
    clearInterval(state.timer);
    this.active.delete(connectionId);
  }

  stopAll(): void {
    for (const id of [...this.active.keys()]) {
      this.stop(id);
    }
  }

  private async poll(connectionId: string, state: MonitorSessionState): Promise<void> {
    if (state.inFlight) return;
    const client = this.ssh.getClient(connectionId);
    if (!client) {
      this.stop(connectionId);
      return;
    }

    state.inFlight = true;
    try {
      const output = await new Promise<string>((resolve, reject) => {
        client.exec(PROBE_CMD, (err, stream) => {
          if (err) {
            reject(err);
            return;
          }
          const chunks: Buffer[] = [];
          stream.on('data', (c: Buffer) => chunks.push(c));
          stream.once('close', () => resolve(Buffer.concat(chunks).toString('utf8')));
          stream.once('error', reject);
        });
      });

      const metrics = this.parseOutput(connectionId, output, state);
      if (metrics) {
        state.failedPolls = 0;
        const win = this.getWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC.MONITOR_METRICS, metrics);
        }
      } else {
        state.failedPolls++;
        if (state.failedPolls >= 2) {
          this.stop(connectionId);
        }
      }
    } catch {
      state.failedPolls++;
      if (state.failedPolls >= 2) {
        this.stop(connectionId);
      }
    } finally {
      state.inFlight = false;
    }
  }

  private parseOutput(connectionId: string, output: string, state: MonitorSessionState): RemoteMetrics | null {
    const lines = output.split(/\r?\n/);
    let hostname = 'remote';
    let cpuPercent = 0;
    let memTotalKb = 0;
    let memAvailKb = 0;
    let memFreeKb = 0;
    let buffersKb = 0;
    let cachedKb = 0;
    let diskPercent = 0;
    let rxBytes = 0;
    let txBytes = 0;
    let uptime = '-';

    for (const line of lines) {
      if (line.startsWith('HOST=')) {
        hostname = line.slice(5).trim() || hostname;
      } else if (line.startsWith('cpu ')) {
        const nums = line.trim().split(/\s+/).slice(1).map((n) => Number.parseInt(n, 10) || 0);
        const idle = (nums[3] ?? 0) + (nums[4] ?? 0);
        const total = nums.reduce((a, b) => a + b, 0);
        if (state.prevCpuTotal !== undefined && state.prevCpuIdle !== undefined && total > state.prevCpuTotal) {
          const dTotal = total - state.prevCpuTotal;
          const dIdle = idle - state.prevCpuIdle;
          cpuPercent = Math.max(0, Math.min(100, Math.round(((dTotal - dIdle) / dTotal) * 100)));
        }
        state.prevCpuTotal = total;
        state.prevCpuIdle = idle;
      } else if (line.startsWith('MemTotal:')) {
        memTotalKb = Number.parseInt(line.replace(/\D+/g, ''), 10) || 0;
      } else if (line.startsWith('MemAvailable:')) {
        memAvailKb = Number.parseInt(line.replace(/\D+/g, ''), 10) || 0;
      } else if (line.startsWith('MemFree:')) {
        memFreeKb = Number.parseInt(line.replace(/\D+/g, ''), 10) || 0;
      } else if (line.startsWith('Buffers:')) {
        buffersKb = Number.parseInt(line.replace(/\D+/g, ''), 10) || 0;
      } else if (line.startsWith('Cached:')) {
        cachedKb = Number.parseInt(line.replace(/\D+/g, ''), 10) || 0;
      } else if (line.includes('%') && line.startsWith('/')) {
        const match = line.match(/(\d+)%/);
        if (match) diskPercent = Number.parseInt(match[1], 10) || 0;
      } else if (line.startsWith('NET ')) {
        const parts = line.split(/\s+/);
        rxBytes = Number.parseInt(parts[1] || '0', 10) || 0;
        txBytes = Number.parseInt(parts[2] || '0', 10) || 0;
      } else if (/^\d+\.\d+\s+\d+\.\d+/.test(line)) {
        const secs = Math.floor(Number.parseFloat(line.split(/\s+/)[0]) || 0);
        const days = Math.floor(secs / 86400);
        const hrs = Math.floor((secs % 86400) / 3600);
        const mins = Math.floor((secs % 3600) / 60);
        uptime = days > 0 ? `${days}d ${hrs}h` : `${hrs}h ${mins}m`;
      }
    }

    if (memTotalKb === 0) return null;

    const effectiveAvail = memAvailKb > 0 ? memAvailKb : memFreeKb + buffersKb + cachedKb;
    const memUsedMb = Math.max(0, Math.round((memTotalKb - effectiveAvail) / 1024));
    const memTotalMb = Math.round(memTotalKb / 1024);

    const now = Date.now();
    let netRxKbps = 0;
    let netTxKbps = 0;
    if (state.prevTime && state.prevRxBytes !== undefined && state.prevTxBytes !== undefined) {
      const dtSec = Math.max(0.5, (now - state.prevTime) / 1000);
      netRxKbps = Math.max(0, Math.round((rxBytes - state.prevRxBytes) / 1024 / dtSec));
      netTxKbps = Math.max(0, Math.round((txBytes - state.prevTxBytes) / 1024 / dtSec));
    }
    state.prevRxBytes = rxBytes;
    state.prevTxBytes = txBytes;
    state.prevTime = now;

    return {
      connectionId,
      hostname,
      cpuPercent,
      memUsedMb,
      memTotalMb,
      diskPercent,
      netRxKbps,
      netTxKbps,
      uptime,
      timestamp: now
    };
  }
}
