import {
  FolderOpen,
  Globe,
  Monitor,
  Radio,
  Server,
  Terminal,
  Usb,
  type LucideIcon
} from 'lucide-react';
import type { SessionProtocol } from '../../shared/types';

export interface ProtocolMeta {
  shortLabel: string;
  label: string;
  badgeClass: string;
  iconClass: string;
  icon: LucideIcon;
  category: 'ssh' | 'desktop' | 'file' | 'serial' | 'web' | 'local';
}

export const PROTOCOL_ORDER: SessionProtocol[] = [
  'ssh',
  'scp',
  'mosh',
  'telnet',
  'rlogin',
  'rsh',
  'rdp',
  'vnc',
  'xdmcp',
  'ftp',
  'serial',
  'web',
  'local'
];

export const PROTOCOL_META: Record<SessionProtocol, ProtocolMeta> = {
  ssh: {
    shortLabel: 'SSH',
    label: 'SSH (Terminal, SFTP, Túneis, X11)',
    badgeClass: 'bg-proto-ssh-bg text-proto-ssh-fg',
    iconClass: 'text-proto-ssh-fg',
    icon: Server,
    category: 'ssh'
  },
  scp: {
    shortLabel: 'SCP',
    label: 'SCP (Terminal + Arquivos via shell)',
    badgeClass: 'bg-proto-file-bg text-proto-file-fg',
    iconClass: 'text-proto-file-fg',
    icon: FolderOpen,
    category: 'file'
  },
  mosh: {
    shortLabel: 'Mosh',
    label: 'Mosh (Roaming SSH/UDP)',
    badgeClass: 'bg-proto-ssh-bg text-proto-ssh-fg',
    iconClass: 'text-proto-ssh-fg',
    icon: Radio,
    category: 'ssh'
  },
  telnet: {
    shortLabel: 'Telnet',
    label: 'Telnet',
    badgeClass: 'bg-proto-ssh-bg text-proto-ssh-fg',
    iconClass: 'text-proto-ssh-fg',
    icon: Terminal,
    category: 'ssh'
  },
  rlogin: {
    shortLabel: 'Rlogin',
    label: 'Rlogin',
    badgeClass: 'bg-proto-ssh-bg text-proto-ssh-fg',
    iconClass: 'text-proto-ssh-fg',
    icon: Terminal,
    category: 'ssh'
  },
  rsh: {
    shortLabel: 'Rsh',
    label: 'Rsh (Remote Shell)',
    badgeClass: 'bg-proto-ssh-bg text-proto-ssh-fg',
    iconClass: 'text-proto-ssh-fg',
    icon: Terminal,
    category: 'ssh'
  },
  rdp: {
    shortLabel: 'RDP',
    label: 'RDP (Área de Trabalho Windows)',
    badgeClass: 'bg-proto-desktop-bg text-proto-desktop-fg',
    iconClass: 'text-proto-desktop-fg',
    icon: Monitor,
    category: 'desktop'
  },
  vnc: {
    shortLabel: 'VNC',
    label: 'VNC (Área de Trabalho Remota)',
    badgeClass: 'bg-proto-desktop-bg text-proto-desktop-fg',
    iconClass: 'text-proto-desktop-fg',
    icon: Monitor,
    category: 'desktop'
  },
  xdmcp: {
    shortLabel: 'XDMCP',
    label: 'XDMCP (Sessão gráfica Unix/X11)',
    badgeClass: 'bg-proto-desktop-bg text-proto-desktop-fg',
    iconClass: 'text-proto-desktop-fg',
    icon: Monitor,
    category: 'desktop'
  },
  ftp: {
    shortLabel: 'FTP',
    label: 'FTP / FTPS',
    badgeClass: 'bg-proto-file-bg text-proto-file-fg',
    iconClass: 'text-proto-file-fg',
    icon: FolderOpen,
    category: 'file'
  },
  serial: {
    shortLabel: 'Serial',
    label: 'Serial (COM/UART)',
    badgeClass: 'bg-proto-serial-bg text-proto-serial-fg',
    iconClass: 'text-proto-serial-fg',
    icon: Usb,
    category: 'serial'
  },
  web: {
    shortLabel: 'Web',
    label: 'Navegador Web (HTTP/HTTPS)',
    badgeClass: 'bg-proto-web-bg text-proto-web-fg',
    iconClass: 'text-proto-web-fg',
    icon: Globe,
    category: 'web'
  },
  local: {
    shortLabel: 'Local',
    label: 'Shell Local',
    badgeClass: 'bg-proto-local-bg text-proto-local-fg',
    iconClass: 'text-proto-local-fg',
    icon: Terminal,
    category: 'local'
  }
};
