import type { AppSettings, DetectedVendor, SessionConfig, SyntaxProfile } from '../../shared/types';

export interface VendorMeta {
  id: DetectedVendor;
  label: string;
  shortLabel: string;
  syntaxProfile: SyntaxProfile;
  defaultThemeId: string;
  isNetworkAppliance: boolean;
  badgeClass: string;
}

export const VENDOR_ORDER: DetectedVendor[] = [
  'huawei',
  'mikrotik',
  'olt',
  'datacom',
  'cisco',
  'juniper',
  'linux',
  'windows'
];

export const VENDOR_META: Record<DetectedVendor, VendorMeta> = {
  huawei: {
    id: 'huawei',
    label: 'Huawei VRP',
    shortLabel: 'Huawei',
    syntaxProfile: 'network',
    defaultThemeId: 'NOC_Carbon',
    isNetworkAppliance: true,
    badgeClass: 'bg-proto-serial-bg text-proto-serial-fg'
  },
  mikrotik: {
    id: 'mikrotik',
    label: 'MikroTik RouterOS',
    shortLabel: 'MikroTik',
    syntaxProfile: 'mikrotik',
    defaultThemeId: 'Cyber_Cyan',
    isNetworkAppliance: true,
    badgeClass: 'bg-proto-ssh-bg text-proto-ssh-fg'
  },
  olt: {
    id: 'olt',
    label: 'OLT / GPON (Parks/ZTE/FH)',
    shortLabel: 'OLT',
    syntaxProfile: 'network',
    defaultThemeId: 'Parks_Atelier',
    isNetworkAppliance: true,
    badgeClass: 'bg-proto-file-bg text-proto-file-fg'
  },
  datacom: {
    id: 'datacom',
    label: 'Datacom DmOS',
    shortLabel: 'Datacom',
    syntaxProfile: 'network',
    defaultThemeId: 'Telecom_Blueprint',
    isNetworkAppliance: true,
    badgeClass: 'bg-proto-web-bg text-proto-web-fg'
  },
  cisco: {
    id: 'cisco',
    label: 'Cisco IOS / NX-OS',
    shortLabel: 'Cisco',
    syntaxProfile: 'network',
    defaultThemeId: 'Oceano_Optico',
    isNetworkAppliance: true,
    badgeClass: 'bg-proto-desktop-bg text-proto-desktop-fg'
  },
  juniper: {
    id: 'juniper',
    label: 'Juniper JunOS',
    shortLabel: 'Juniper',
    syntaxProfile: 'network',
    defaultThemeId: 'Slate_Indigo',
    isNetworkAppliance: true,
    badgeClass: 'bg-accent-subtle text-accent-text'
  },
  linux: {
    id: 'linux',
    label: 'Linux / Unix',
    shortLabel: 'Linux',
    syntaxProfile: 'universal',
    defaultThemeId: 'auto',
    isNetworkAppliance: false,
    badgeClass: 'bg-proto-local-bg text-proto-local-fg'
  },
  windows: {
    id: 'windows',
    label: 'Windows / PowerShell',
    shortLabel: 'Win',
    syntaxProfile: 'universal',
    defaultThemeId: 'auto',
    isNetworkAppliance: false,
    badgeClass: 'bg-proto-local-bg text-proto-local-fg'
  }
};

const ANSI_STRIP_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g;

export function detectVendorFromSession(session?: SessionConfig): DetectedVendor | undefined {
  if (!session) return undefined;
  if (session.protocol === 'local') {
    return session.localShell === 'wsl' || session.localShell === 'bash' ? 'linux' : 'windows';
  }
  if (session.deviceType === 'olt') return 'olt';

  const text = `${session.name ?? ''} ${session.notes ?? ''} ${session.host ?? ''}`;
  if (/\b(olt|parks|gpon|epon|xgspon|fiberhome|zte)\b/i.test(text)) return 'olt';
  if (/\b(mikrotik|routeros|ccr-?\d+|crs\d+|rb\d{3,4})\b/i.test(text)) return 'mikrotik';
  if (/\b(datacom|dmos|dm\d{4})\b/i.test(text)) return 'datacom';
  if (/\b(huawei|vrp|s\d{4}|ce\d{4}|ne\d{2,4})\b/i.test(text)) return 'huawei';
  if (/\b(cisco|catalyst|nx-?os|asr\d+|isr\d+)\b/i.test(text)) return 'cisco';
  if (/\b(juniper|junos|mx\d+|qfx\d+|ex\d{4})\b/i.test(text)) return 'juniper';

  if (session.deviceType === 'vm' || session.deviceType === 'server') return 'linux';
  return undefined;
}

const CLI_VENDOR_PATTERNS: Array<{ vendor: DetectedVendor; pattern: RegExp }> = [
  {
    vendor: 'olt',
    pattern:
      /\b(prks[0-9a-f]{6,}|gpon-olt|gpon-onu|epon-olt|epon-onu|show\s+gpon|ont\s+autofind|dying-gasp|Parks\s+OLT|FiberHome|ZTEG[0-9a-f]{6,}|HWTC[0-9a-f]{6,})\b/i
  },
  {
    vendor: 'mikrotik',
    pattern:
      /(\[[^\]]+@[^\]]+\]\s*>\s*$|MikroTik\s+RouterOS|RouterBOARD|sfp-sfpplus\d+|Flags:\s*X\s*-\s*disabled|\/ip\/route|\/interface\/)/im
  },
  {
    vendor: 'datacom',
    pattern: /\b(DmOS|Datacom|DM4\d{3}|ten-gigabit-ethernet-\d+)\b/i
  },
  {
    vendor: 'huawei',
    pattern:
      /(<[A-Za-z0-9_.-]{3,48}>|Huawei\s+Versatile\s+Routing|Info:\s+The\s+max\s+number\s+of\s+VTY|Smart-upgrade\s+is\s+currently|Eth-Trunk\d+|Vlanif\d+|XGE\d+\/\d+\/\d+|100GE\d+\/\d+\/\d+|display\s+interface)/i
  },
  {
    vendor: 'juniper',
    pattern: /\b(JUNOS|Juniper\s+Networks|\{master(?::\d+)?\}|xe-\d+\/\d+\/\d+|et-\d+\/\d+\/\d+)\b/i
  },
  {
    vendor: 'cisco',
    pattern:
      /\b(Cisco\s+IOS|Cisco\s+Nexus|NX-OS|Catalyst|TenGigabitEthernet\d|GigabitEthernet\d|show\s+ip\s+interface\s+brief)\b/i
  },
  {
    vendor: 'windows',
    pattern: /(\bWindows\s+PowerShell\b|\bPowerShell\s+7\b|^PS\s+[A-Z]:\\|Microsoft\s+Windows\s+\[Version)/im
  },
  {
    vendor: 'linux',
    pattern:
      /(\bUbuntu\s+\d|\bDebian\s+GNU\/Linux|\bRocky\s+Linux|\bCentOS\b|\bProxmox\b|Last\s+login:|^[a-z0-9_.-]+@[a-z0-9_.-]+:[~/][^\r\n]*[$#]\s*)/im
  }
];

export function detectVendorFromCliText(rawText: string): DetectedVendor | undefined {
  if (!rawText) return undefined;
  const plain = rawText.replace(ANSI_STRIP_RE, '');
  if (!plain.trim()) return undefined;
  for (const entry of CLI_VENDOR_PATTERNS) {
    if (entry.pattern.test(plain)) return entry.vendor;
  }
  return undefined;
}

export function resolveTabTerminalThemeId(
  settings: Pick<AppSettings, 'terminalTheme' | 'autoThemeByDevice' | 'vendorThemes'>,
  detectedVendor?: DetectedVendor
): string {
  if (settings.autoThemeByDevice !== false && detectedVendor) {
    const mapped = settings.vendorThemes?.[detectedVendor] ?? VENDOR_META[detectedVendor].defaultThemeId;
    if (mapped && mapped !== 'auto') {
      return mapped;
    }
  }
  return settings.terminalTheme;
}
