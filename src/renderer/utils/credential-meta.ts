import {
  Box,
  Cable,
  Cpu,
  Eye,
  HardDrive,
  Network,
  RadioTower,
  Router,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  User,
  type LucideIcon
} from 'lucide-react';
import type { CredentialRole, DeviceType, SessionEnvironment } from '../../shared/types';

export interface RoleMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  icon: LucideIcon;
  description: string;
}

export const ROLE_ORDER: CredentialRole[] = ['root', 'admin', 'user', 'readonly', 'service'];

export const ROLE_META: Record<CredentialRole, RoleMeta> = {
  root: {
    label: 'Root',
    shortLabel: 'ROOT',
    badgeClass: 'bg-role-root-bg text-role-root-fg',
    icon: ShieldAlert,
    description: 'Superusuário com acesso total'
  },
  admin: {
    label: 'Admin',
    shortLabel: 'ADMIN',
    badgeClass: 'bg-role-admin-bg text-role-admin-fg',
    icon: ShieldCheck,
    description: 'Administrador / sudo'
  },
  user: {
    label: 'User',
    shortLabel: 'USER',
    badgeClass: 'bg-role-user-bg text-role-user-fg',
    icon: User,
    description: 'Usuário padrão'
  },
  readonly: {
    label: 'Read Only',
    shortLabel: 'RO',
    badgeClass: 'bg-role-readonly-bg text-role-readonly-fg',
    icon: Eye,
    description: 'Somente leitura / consulta'
  },
  service: {
    label: 'Service',
    shortLabel: 'SVC',
    badgeClass: 'bg-role-service-bg text-role-service-fg',
    icon: Cpu,
    description: 'Conta de serviço ou automação'
  }
};

export function inferCredentialRole(username?: string): CredentialRole {
  const u = (username || '').trim().toLowerCase();
  if (!u) return 'user';
  if (u === 'root' || u === 'toor') return 'root';
  if (/(admin|administrator|sudo|sysadmin|devops|super)/.test(u)) return 'admin';
  if (/(readonly|read[-_]?only|viewer|audit|monitor|ro$|guest)/.test(u)) return 'readonly';
  if (/^(svc|service|bot|deploy|ci|runner|backup|automation)/.test(u)) return 'service';
  return 'user';
}

export interface EnvMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
}

export const ENV_ORDER: SessionEnvironment[] = ['prod', 'staging', 'dev', 'lab'];

export const ENV_META: Record<SessionEnvironment, EnvMeta> = {
  prod: {
    label: 'Produção',
    shortLabel: 'PROD',
    badgeClass: 'bg-env-prod-bg text-env-prod-fg'
  },
  staging: {
    label: 'Homologação',
    shortLabel: 'HML',
    badgeClass: 'bg-env-staging-bg text-env-staging-fg'
  },
  dev: {
    label: 'Dev',
    shortLabel: 'DEV',
    badgeClass: 'bg-env-dev-bg text-env-dev-fg'
  },
  lab: {
    label: 'Lab',
    shortLabel: 'LAB',
    badgeClass: 'bg-env-lab-bg text-env-lab-fg'
  }
};

export interface DeviceTypeMeta {
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  badgeClass: string;
  isNetworkEquipment: boolean;
}

export const DEVICE_TYPE_ORDER: DeviceType[] = [
  'vm',
  'server',
  'olt',
  'switch',
  'router',
  'firewall',
  'radio',
  'other'
];

export const DEVICE_TYPE_META: Record<DeviceType, DeviceTypeMeta> = {
  vm: {
    label: 'VM',
    shortLabel: 'VM',
    icon: Box,
    badgeClass: 'bg-proto-desktop-bg text-proto-desktop-fg',
    isNetworkEquipment: false
  },
  server: {
    label: 'Servidor',
    shortLabel: 'SRV',
    icon: Server,
    badgeClass: 'bg-proto-ssh-bg text-proto-ssh-fg',
    isNetworkEquipment: false
  },
  olt: {
    label: 'OLT',
    shortLabel: 'OLT',
    icon: Cable,
    badgeClass: 'bg-proto-serial-bg text-proto-serial-fg',
    isNetworkEquipment: true
  },
  switch: {
    label: 'Switch',
    shortLabel: 'SW',
    icon: Network,
    badgeClass: 'bg-proto-web-bg text-proto-web-fg',
    isNetworkEquipment: true
  },
  router: {
    label: 'Router',
    shortLabel: 'RTR',
    icon: Router,
    badgeClass: 'bg-proto-ssh-bg text-proto-ssh-fg',
    isNetworkEquipment: true
  },
  firewall: {
    label: 'Firewall',
    shortLabel: 'FW',
    icon: Shield,
    badgeClass: 'bg-proto-file-bg text-proto-file-fg',
    isNetworkEquipment: true
  },
  radio: {
    label: 'Rádio/PTP',
    shortLabel: 'PTP',
    icon: RadioTower,
    badgeClass: 'bg-proto-file-bg text-proto-file-fg',
    isNetworkEquipment: true
  },
  other: {
    label: 'Outro',
    shortLabel: 'EQP',
    icon: HardDrive,
    badgeClass: 'bg-proto-local-bg text-proto-local-fg',
    isNetworkEquipment: false
  }
};
