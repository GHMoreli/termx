import type { SyntaxProfile } from '../../shared/types';

const ANSI_ESCAPE_RE = /(\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_])/g;

interface HighlightRule {
  pattern: RegExp;
  open: string;
}

const RESET = '\x1b[0m';

const SYSLOG_RULES: HighlightRule[] = [
  {
    pattern: /\b(FATAL|ERROR|ERR|FAIL(?:ED)?|CRITICAL|Exception|Traceback|PANIC)\b/g,
    open: '\x1b[1;91m'
  },
  {
    pattern: /\b(WARN(?:ING)?|DEPRECATED|TIMEOUT|RETRY)\b/g,
    open: '\x1b[1;93m'
  },
  {
    pattern: /\b(OK|SUCCESS|SUCCEEDED|CONNECTED|ACTIVE|RUNNING|PASSED|READY)\b/g,
    open: '\x1b[1;92m'
  },
  {
    pattern: /\bhttps?:\/\/[^\s"'<>]+/g,
    open: '\x1b[4;94m'
  },
  {
    pattern: /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?(?::\d{1,5})?\b/g,
    open: '\x1b[96m'
  },
  {
    pattern: /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g,
    open: '\x1b[90m'
  },
  {
    pattern: /\b(HTTP\/[\d.]+ [45]\d{2}|status[=: ]+[45]\d{2})\b/gi,
    open: '\x1b[91m'
  },
  {
    pattern: /\b(HTTP\/[\d.]+ [23]\d{2}|status[=: ]+[23]\d{2})\b/gi,
    open: '\x1b[92m'
  }
];

const NETWORK_RULES: HighlightRule[] = [
  {
    pattern: /-(?:2[7-9]|[3-9]\d)(?:\.\d+)?\s*dBm\b/gi,
    open: '\x1b[1;91m'
  },
  {
    pattern: /-?\d+(?:\.\d+)?\s*dBm\b/gi,
    open: '\x1b[95m'
  },
  {
    pattern:
      /(?<![A-Za-z0-9_-])(?:\*down|down(?:\([a-zA-Z]+\))?|offline|los|lofi|dying-gasp|err-disabled|shutdown|dropped|deny|block(?:ed)?|fail(?:ed)?|alarm|critical)(?![A-Za-z0-9_-])/gi,
    open: '\x1b[1;91m'
  },
  {
    pattern:
      /(?<![A-Za-z0-9_-])(?:up(?:\([a-zA-Z]+\))?|online|connected|established|active|forwarding|permit|allow|working|normal|full|ok|enabled)(?![A-Za-z0-9_-])/gi,
    open: '\x1b[1;92m'
  },
  {
    pattern: /\b(Interface|PHY|Protocol|Description|Admin|Oper|Status|Speed|Duplex)\b/g,
    open: '\x1b[96m'
  },
  {
    pattern:
      /(?<![A-Za-z0-9_-])(?:100GE|40GE|25GE|10GE|XGE|GE|MEth|Eth-Trunk|Vlanif|Loop(?:Back)?|NULL|Gi|Fa|Te|Ten|Eth|gpon|epon|pon|sfp\+?|ether|vlan|bridge|wlan|tun|wg)[\d./:-]+(?![A-Za-z0-9_-])/gi,
    open: '\x1b[96m'
  },
  {
    pattern:
      /\b(standby|degraded|warn(?:ing)?|half|init|exstart|auto-neg|VLAN\s?\d+|QinQ|BGP|OSPF|IS-IS|EIGRP|RIP|STP|RSTP|MSTP|LACP|BFD|ETHOAM|E-Trunk|DLDP|LBDT|MPLS|VRF|NAT|ACL|GPON|EPON|OLT|ONU|ONT|PTP)\b/gi,
    open: '\x1b[1;93m'
  },
  {
    pattern: /\b(?:(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}|(?:[0-9A-Fa-f]{4}-){2}[0-9A-Fa-f]{4})\b/g,
    open: '\x1b[95m'
  },
  {
    pattern: /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/g,
    open: '\x1b[94m'
  }
];

const UNIX_RULES: HighlightRule[] = [
  { pattern: /\b(Permission denied|No such file|command not found|ERROR|FAIL)\b/g, open: '\x1b[1;91m' },
  { pattern: /\b(drwxr-xr-x|drwx------|-rwxr-xr-x|-rw-r--r--|-rw-------)\b/g, open: '\x1b[90m' },
  { pattern: /\s(--?[a-zA-Z0-9-]+)(?=\s|$)/g, open: '\x1b[96m' },
  { pattern: /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/g, open: '\x1b[94m' }
];

function rulesForProfile(profile: SyntaxProfile): HighlightRule[] {
  if (profile === 'off') return [];
  if (profile === 'network') return NETWORK_RULES;
  if (profile === 'unix') return UNIX_RULES;
  return SYSLOG_RULES;
}

function highlightPlainSegment(segment: string, rules: HighlightRule[]): string {
  if (!segment || rules.length === 0) return segment;

  const matches: Array<{ start: number; end: number; open: string }> = [];

  for (const rule of rules) {
    rule.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.pattern.exec(segment)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (end === start) {
        rule.pattern.lastIndex++;
        continue;
      }
      const overlaps = matches.some((existing) => start < existing.end && end > existing.start);
      if (!overlaps) {
        matches.push({ start, end, open: rule.open });
      }
    }
  }

  if (matches.length === 0) return segment;
  matches.sort((a, b) => a.start - b.start);

  let out = '';
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      out += segment.slice(cursor, m.start);
    }
    out += `${m.open}${segment.slice(m.start, m.end)}${RESET}`;
    cursor = m.end;
  }
  if (cursor < segment.length) {
    out += segment.slice(cursor);
  }
  return out;
}

export function highlightTerminalOutput(chunk: string, profile: SyntaxProfile = 'syslog'): string {
  if (!chunk || profile === 'off') return chunk;
  const rules = rulesForProfile(profile);
  const parts = chunk.split(ANSI_ESCAPE_RE);
  if (parts.length === 1) {
    return highlightPlainSegment(chunk, rules);
  }

  let sgrActive = false;
  let result = '';

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('\x1b')) {
      result += part;
      if (part.startsWith('\x1b[') && part.endsWith('m')) {
        const params = part.slice(2, -1);
        sgrActive = params !== '' && params !== '0' && params !== '00';
      }
    } else {
      result += sgrActive ? part : highlightPlainSegment(part, rules);
    }
  }
  return result;
}
