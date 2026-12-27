import type { ITheme } from '@xterm/xterm';
import type { SyntaxCategoryId, SyntaxProfile } from '../../shared/types';

export interface SyntaxCategoryMeta {
  id: SyntaxCategoryId;
  label: string;
  shortLabel: string;
  bold: boolean;
  examples: string;
  fallbackAnsi: string;
}

export const SYNTAX_CATEGORY_ORDER: SyntaxCategoryId[] = [
  'critical',
  'success',
  'warning',
  'interface',
  'address',
  'hardware',
  'muted'
];

export const SYNTAX_CATEGORY_META: Record<SyntaxCategoryId, SyntaxCategoryMeta> = {
  critical: {
    id: 'critical',
    label: 'Crítico / Queda / Erro',
    shortLabel: 'Crítico',
    bold: true,
    examples: 'down, *down, los, dying-gasp, -29 dBm, ERROR, deny, drop',
    fallbackAnsi: '\x1b[1;91m'
  },
  success: {
    id: 'success',
    label: 'Operacional / Up / OK',
    shortLabel: 'OK / Up',
    bold: true,
    examples: 'up, up(s), online, established, active, -18 dBm, OK, permit',
    fallbackAnsi: '\x1b[1;92m'
  },
  warning: {
    id: 'warning',
    label: 'Atenção / Protocolos / ISP',
    shortLabel: 'Atenção / ISP',
    bold: true,
    examples: 'standby, -25 dBm, BGP, OSPF, LACP, BFD, MPLS, QinQ, OLT, ONU',
    fallbackAnsi: '\x1b[1;93m'
  },
  interface: {
    id: 'interface',
    label: 'Interfaces / Portas / CLI',
    shortLabel: 'Interfaces',
    bold: false,
    examples: 'XGE0/0/1, 100GE, Eth-Trunk, Vlanif, ether1, sfp-sfpplus, /ip',
    fallbackAnsi: '\x1b[96m'
  },
  address: {
    id: 'address',
    label: 'IPs / CIDR / IPv6 / URLs / ASN',
    shortLabel: 'IPs / URLs',
    bold: false,
    examples: '10.0.0.1/24, 2001:db8::1, https://..., AS262589',
    fallbackAnsi: '\x1b[94m'
  },
  hardware: {
    id: 'hardware',
    label: 'MACs / Óptica / Seriais / Métricas',
    shortLabel: 'MAC / Óptica',
    bold: false,
    examples: 'a4be-2b11-3c4d, prks00d06241, 10 Gbps, 42 °C, +2.1 dBm',
    fallbackAnsi: '\x1b[95m'
  },
  muted: {
    id: 'muted',
    label: 'Timestamps / Permissões / Flags',
    shortLabel: 'Meta / Flags',
    bold: false,
    examples: '2026-12-27 10:30:00, drwxr-xr-x, --verbose',
    fallbackAnsi: '\x1b[90m'
  }
};

export interface SyntaxProfileMeta {
  id: SyntaxProfile;
  label: string;
  shortLabel: string;
  description: string;
}

export const SYNTAX_PROFILE_ORDER: SyntaxProfile[] = [
  'universal',
  'network',
  'mikrotik',
  'syslog',
  'unix',
  'off'
];

export const SYNTAX_PROFILE_META: Record<SyntaxProfile, SyntaxProfileMeta> = {
  universal: {
    id: 'universal',
    label: 'Universal (Tudo — NOC, MikroTik, OLT, Unix e Logs)',
    shortLabel: 'Universal',
    description: 'Ativa todas as categorias para qualquer sessão SSH, Telnet, Serial ou local'
  },
  network: {
    id: 'network',
    label: 'Rede / Switch / OLT (Huawei, Datacom, Cisco, Parks)',
    shortLabel: 'Rede/OLT',
    description: 'Foco em interfaces, status up/down, sinal óptico dBm, seriais ONU e protocolos'
  },
  mikrotik: {
    id: 'mikrotik',
    label: 'MikroTik RouterOS',
    shortLabel: 'MikroTik',
    description: 'Foco em caminhos /ip, /interface, ether/sfp-sfpplus, NAT, BGP, PPPoE e flags'
  },
  syslog: {
    id: 'syslog',
    label: 'Logs / Syslog / HTTP',
    shortLabel: 'Logs',
    description: 'Foco em erros, avisos, sucessos, códigos HTTP, URLs, IPs e timestamps'
  },
  unix: {
    id: 'unix',
    label: 'Unix / Linux / Shell',
    shortLabel: 'Unix',
    description: 'Foco em erros de shell, permissões, flags CLI e endereços IP'
  },
  off: {
    id: 'off',
    label: 'Desativado',
    shortLabel: 'Off',
    description: 'Exibe apenas as cores ANSI nativas enviadas pelo servidor'
  }
};

export interface DictionaryRuleEntry {
  category: SyntaxCategoryId;
  profiles: Array<Exclude<SyntaxProfile, 'off'>>;
  pattern: RegExp;
  underline?: boolean;
  /** Optional legacy ANSI override when no theme is provided (preserves unit test contracts) */
  legacyAnsi?: string;
}

export const BUILTIN_SYNTAX_RULES: DictionaryRuleEntry[] = [
  // 1. Optical power 3-tier classification (must run before generic hardware/metrics)
  {
    category: 'critical',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /-(?:2[7-9]|[3-9]\d)(?:\.\d+)?\s*dBm\b/gi
  },
  {
    category: 'warning',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /-2[4-6](?:\.\d+)?\s*dBm\b/gi
  },
  {
    category: 'success',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /-(?:[0-9]|1[0-9]|2[0-3])(?:\.\d+)?\s*dBm\b/gi
  },
  {
    category: 'hardware',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /\+?\d+(?:\.\d+)?\s*dBm\b/gi
  },

  // 2. Critical / Down / Error / Alarm
  {
    category: 'critical',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern:
      /(?<![A-Za-z0-9_-])(?:[*#-]down|down(?:\([a-zA-Z]+\))?|offline|disabled|err-disabled|shutdown|notconnect|inactive|dead|unreachable|blocked|block|discarding|dropped|drop|reject(?:ed)?|deny|denied|refused|los|lofi|loami|losi|dying-gasp|rx-los|tx-fault|sfp-absent|rogue|unregistered|deactivated|link-down|link flap|flapping|loop-detect|mismatch|invalid|not running|no such item|bad command|syntax error|alarm|critical)(?![A-Za-z0-9_-])/gi
  },
  {
    category: 'critical',
    profiles: ['universal', 'syslog'],
    pattern: /\b(FATAL|ERROR|ERR|FAIL(?:ED|URE)?|CRITICAL|CRIT|ALERT|EMERG|Exception|Traceback|PANIC|OOM|segfault)\b/g
  },
  {
    category: 'critical',
    profiles: ['universal', 'unix'],
    pattern: /\b(Permission denied|No such file|command not found|ERROR|FAIL)\b/g
  },
  {
    category: 'critical',
    profiles: ['universal', 'syslog'],
    pattern: /\b(HTTP\/[\d.]+ [45]\d{2}|status[=: ]+[45]\d{2})\b/gi,
    legacyAnsi: '\x1b[91m'
  },

  // 2b. Multi-vendor interface names & MikroTik CLI paths (before protocol keywords so sfp-sfpplus1 matches intact)
  {
    category: 'interface',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern:
      /(?<![A-Za-z0-9_-])(?:100GE|40GE|25GE|10GE|XGE|GE|MEth|Eth-Trunk|Vlanif|Loop(?:Back)?|NULL|Tun|XGigabitEthernet|GigabitEthernet|Ten-GigabitEthernet|FortyGigE|HundredGigE|Gi|Fa|Te|Ten|Po|Port-channel|xe-|et-|ge-|ae|irb|sfp-sfpplus|sfpplus|sfp28|qsfpplus|qsfp28|sfp|combo|ether|bridge|bonding|pppoe-(?:out|in)|gre-tunnel|eoip|l2tp|ovpn|wlan|wifi|lte|gpon(?:-olt|-onu)?|epon(?:-olt|-onu)?|xgspon|pon|ens|enp|eno|enx|eth|bond|virbr|docker|veth|br|tun|tap|wg|vlan)[\d./:-]+(?![A-Za-z0-9_-])/gi
  },
  {
    category: 'interface',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /\b(?:Info:|LOOPBACK|TUNNEL)\b/g
  },
  {
    category: 'address',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /<[A-Za-z0-9_.-]{3,48}>/g
  },
  {
    category: 'interface',
    profiles: ['universal', 'mikrotik'],
    pattern:
      /(?<![A-Za-z0-9])\/(?:ip|ipv6|interface|routing|system|tool|queue|ppp|mpls|user|log|port|radius|snmp|certificate|file)(?:\/[a-z0-9-]+)*\b/gi
  },

  // 3. Warning / Standby / Telecom & Routing Protocols
  {
    category: 'warning',
    profiles: ['universal', 'syslog'],
    pattern: /\b(WARN(?:ING)?|DEPRECATED|TIMEOUT|RETRY)\b/g
  },
  {
    category: 'warning',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern:
      /\b(standby|backup|degraded|warn(?:ing)?|caution|half(?:-duplex)?|init|exstart|exchange|loading|attempt|2way|opensent|openconfirm|idle|auto-neg|learning|pending|retry(?:ing)?|deprecated|timeout|timed out|expired|congested|VLAN\s?\d+|vlan-id=\d+|V\d{3,4}(?=-|\b)|QinQ|BGP|OSPF(?:v3)?|IS-IS|EIGRP|RIP|MPLS|LDP|RSVP|VPLS|VRF|L2VPN|L3VPN|EVPN|VXLAN|STP|RSTP|MSTP|LACP|MLAG|MC-LAG|BFD|VRRP|HSRP|GLBP|ETHOAM|E-Trunk|DLDP|LBDT|LLDP|CDP|SNMP|SYSLOG|NTP|DHCP|DNS|CGNAT|NAT|ACL|QoS|DSCP|PPPoE|RADIUS|TACACS|IPSec|WireGuard|GRE|EoIP|IPIP|L2TP|PPTP|SSTP|GPON|EPON|XGS-?PON|OLT|ONU|ONT|OMCI|PLOAM|DBA|TCONT|GEM|SFP\+?\d*|QSFP28?|PTP|PTMP|L2L|NOBREAK|RADIOS|S\d{4}|CE\d{4}|NE\d{2,4}|DM\d{4}|CCR-?\d{4}|CRS\d{3,4}|RB\d{3,4}|MikroTik|RouterOS|Huawei|Datacom|Cisco|Juniper|Parks|Nokia|ZTE|FiberHome|Ubiquiti|VyOS|FRR|BIRD|masquerade|src-nat|dst-nat|fasttrack-connection)\b/gi
  },

  // 4. Success / Up / Operational
  {
    category: 'success',
    profiles: ['universal', 'syslog'],
    pattern: /\b(OK|SUCCESS|SUCCEEDED|CONNECTED|ACTIVE|RUNNING|PASSED|READY)\b/g
  },
  {
    category: 'success',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern:
      /(?<![A-Za-z0-9_-])(?:up(?:\([a-zA-Z]+\))?|online|connected|established|active|running|forwarding|permit(?:ted)?|allow(?:ed)?|accept(?:ed)?|working|normal|full(?:-duplex)?|ok|enabled|ready|passed|succeed(?:ed)?|success|authorized|registered|bound|reachable|sync(?:ed|hronized)?|healthy|listening)(?![A-Za-z0-9_-])/gi
  },
  {
    category: 'success',
    profiles: ['universal', 'syslog'],
    pattern: /\b(HTTP\/[\d.]+ [23]\d{2}|status[=: ]+[23]\d{2})\b/gi,
    legacyAnsi: '\x1b[92m'
  },

  // 5. URLs (underlined) — before IP matching so URLs highlight as a single token
  {
    category: 'address',
    profiles: ['universal', 'syslog', 'mikrotik'],
    pattern: /\bhttps?:\/\/[^\s"'<>]+/g,
    underline: true,
    legacyAnsi: '\x1b[4;94m'
  },

  // 6. Table Headers
  {
    category: 'interface',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern:
      /\b(Interface|PHY|Protocol|Description|Admin|Oper|Status|Speed|Duplex|Flags|Address|Network|Gateway|Distance|Dst-Address|Src-Address|Action|Chain|Bytes|Packets|Uptime|Hostname|Neighbor|Peer|State|PfxRcd|RxPower|TxPower|Temp|Serial|Comment|Name|Type|Pvid)\b/g
  },

  // 7. Hardware: MACs (Linux/Cisco/Huawei), ONU vendor serials, rates & metrics
  {
    category: 'hardware',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /\b(?:(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}|(?:[0-9A-Fa-f]{4}-){2}[0-9A-Fa-f]{4}|(?:[0-9A-Fa-f]{4}\.){2}[0-9A-Fa-f]{4})\b/g
  },
  {
    category: 'hardware',
    profiles: ['universal', 'network'],
    pattern: /\b(?:prks|HWTC|ZTEG|FHTT|ALCL|UBNT|GPON|ITBS|DATC)[0-9A-Fa-f]{6,10}\b/g
  },
  {
    category: 'hardware',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /\b\d+(?:\.\d+)?\s*(?:Gbps|Mbps|Kbps|bps|TB|GB|MB|KB|°C|ms|µs)\b/g
  },

  // 8. Addresses: IPv4/CIDR/Port, IPv6, BGP ASN
  {
    category: 'address',
    profiles: ['syslog'],
    pattern: /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?(?::\d{1,5})?\b/g,
    legacyAnsi: '\x1b[96m'
  },
  {
    category: 'address',
    profiles: ['universal', 'network', 'mikrotik', 'unix'],
    pattern: /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?(?::\d{1,5})?\b/g
  },
  {
    category: 'address',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern:
      /(?<![A-Fa-f0-9:])(?:(?:[0-9A-Fa-f]{1,4}:){7}[0-9A-Fa-f]{1,4}|(?:[0-9A-Fa-f]{1,4}:){1,6}:[0-9A-Fa-f]{1,4}|(?:[0-9A-Fa-f]{1,4}:){1,5}(?::[0-9A-Fa-f]{1,4}){1,2}|(?:[0-9A-Fa-f]{1,4}:){1,4}(?::[0-9A-Fa-f]{1,4}){1,3}|(?:[0-9A-Fa-f]{1,4}:){1,3}(?::[0-9A-Fa-f]{1,4}){1,4}|(?:[0-9A-Fa-f]{1,4}:){1,2}(?::[0-9A-Fa-f]{1,4}){1,5}|[0-9A-Fa-f]{1,4}:(?::[0-9A-Fa-f]{1,4}){1,6}|::(?:[0-9A-Fa-f]{1,4}:){0,5}[0-9A-Fa-f]{1,4}|(?:[0-9A-Fa-f]{1,4}:){1,7}:)(?:\/\d{1,3})?(?![A-Fa-f0-9:])/g
  },
  {
    category: 'address',
    profiles: ['universal', 'network', 'mikrotik'],
    pattern: /\bAS\d{2,10}\b/g
  },

  // 9. Muted: Timestamps, Pager, Unix permissions & CLI flags
  {
    category: 'muted',
    profiles: ['universal', 'network', 'mikrotik', 'syslog'],
    pattern: /----\s*More\s*----/gi
  },
  {
    category: 'muted',
    profiles: ['universal', 'syslog', 'mikrotik'],
    pattern: /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g
  },
  {
    category: 'muted',
    profiles: ['universal', 'syslog', 'mikrotik'],
    pattern: /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\b/g
  },
  {
    category: 'muted',
    profiles: ['universal', 'unix'],
    pattern: /\b[d\-lcbps][rwxstST\-]{9}\b/g
  },
  {
    category: 'muted',
    profiles: ['universal', 'unix'],
    pattern: /(?<=\s)--?[a-zA-Z][a-zA-Z0-9-]*(?=\s|$|=)/g,
    legacyAnsi: '\x1b[96m'
  }
];

function parseRgb(color: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!color) return fallback;
  const s = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hex) {
    let c = hex[1];
    if (c.length === 3) c = c.split('').map((u) => u + u).join('');
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return fallback;
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const u = 1 - t;
  return [
    Math.round(a[0] * u + b[0] * t),
    Math.round(a[1] * u + b[1] * t),
    Math.round(a[2] * u + b[2] * t)
  ];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function wcagContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = luminance(parseRgb(fgHex, [255, 255, 255]));
  const l2 = luminance(parseRgb(bgHex, [0, 0, 0]));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function ensureReadableRgb(
  fg: [number, number, number],
  bg: [number, number, number],
  minRatio: number,
  isLight: boolean
): [number, number, number] {
  if (wcagContrastRatio(rgbToHex(fg), rgbToHex(bg)) >= minRatio) return fg;
  const anchor: [number, number, number] = isLight ? [15, 23, 42] : [248, 250, 252];
  for (let i = 1; i <= 10; i++) {
    const cand = mixRgb(fg, anchor, i * 0.1);
    if (wcagContrastRatio(rgbToHex(cand), rgbToHex(bg)) >= minRatio) return cand;
  }
  return anchor;
}

export interface ThemeSyntaxColorEntry {
  hex: string;
  ansi: string;
  underlineAnsi: string;
}

export type ThemeSyntaxPalette = Record<SyntaxCategoryId, ThemeSyntaxColorEntry>;

function makeEntry(rgb: [number, number, number], bold: boolean): ThemeSyntaxColorEntry {
  const [r, g, b] = rgb;
  return {
    hex: rgbToHex(rgb),
    ansi: bold ? `\x1b[1;38;2;${r};${g};${b}m` : `\x1b[38;2;${r};${g};${b}m`,
    underlineAnsi: `\x1b[4;38;2;${r};${g};${b}m`
  };
}

/**
 * Derives a WCAG-verified TrueColor syntax palette directly from the active terminal ITheme,
 * ensuring every device/log category harmonizes with the selected ParksNM or TermX theme.
 */
export function buildThemeSyntaxPalette(theme: ITheme): ThemeSyntaxPalette {
  const bg = parseRgb(theme.background, [15, 17, 21]);
  const isLight = luminance(bg) > 0.45;
  const minMain = 4.5;
  const minMuted = 3.2;

  const pick = (darkPref: string | undefined, lightPref: string | undefined, fallback: string) =>
    parseRgb(isLight ? lightPref ?? darkPref ?? fallback : darkPref ?? lightPref ?? fallback, [200, 200, 200]);

  const criticalRgb = ensureReadableRgb(
    pick(theme.brightRed ?? theme.red, theme.red ?? theme.brightRed, isLight ? '#dc2626' : '#f87171'),
    bg,
    minMain,
    isLight
  );
  const successRgb = ensureReadableRgb(
    pick(theme.brightGreen ?? theme.green, theme.green ?? theme.brightGreen, isLight ? '#15803d' : '#4ade80'),
    bg,
    minMain,
    isLight
  );
  const warningRgb = ensureReadableRgb(
    pick(theme.brightYellow ?? theme.yellow, theme.yellow ?? theme.brightYellow, isLight ? '#a16207' : '#facc15'),
    bg,
    minMain,
    isLight
  );
  const interfaceRgb = ensureReadableRgb(
    pick(theme.brightCyan ?? theme.cyan, theme.cyan ?? theme.brightCyan, isLight ? '#0e7490' : '#22d3ee'),
    bg,
    minMain,
    isLight
  );
  const addressRgb = ensureReadableRgb(
    pick(theme.brightBlue ?? theme.blue, theme.blue ?? theme.brightBlue, isLight ? '#1d4ed8' : '#60a5fa'),
    bg,
    minMain,
    isLight
  );
  const hardwareRgb = ensureReadableRgb(
    pick(theme.brightMagenta ?? theme.magenta, theme.magenta ?? theme.brightMagenta, isLight ? '#7e22ce' : '#c084fc'),
    bg,
    minMain,
    isLight
  );
  const mutedRgb = ensureReadableRgb(
    parseRgb(theme.brightBlack ?? theme.white, isLight ? [71, 85, 105] : [148, 163, 184]),
    bg,
    minMuted,
    isLight
  );

  return {
    critical: makeEntry(criticalRgb, true),
    success: makeEntry(successRgb, true),
    warning: makeEntry(warningRgb, true),
    interface: makeEntry(interfaceRgb, false),
    address: makeEntry(addressRgb, false),
    hardware: makeEntry(hardwareRgb, false),
    muted: makeEntry(mutedRgb, false)
  };
}
