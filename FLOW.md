# FLOW.md — Mapa Vivo do TermX

## 1. Mapa de Rotas, Modos e Jornadas

```mermaid
flowchart LR
  App["App Shell (Dark / Light / System · Confortável / Compacto)"]
  App --> TitleBar["TitleBar (Sessão, Shell, Ferramentas, Busca, Layout, MultiExec, Tema, Foco)"]
  App --> Sidebar["Sidebar Rail (Sessões · SFTP · Macros · Atalhos)"]
  App --> Workspace["WorkspaceGrid (1 · 2V · 2H · 2x2)"]
  App --> StatusBar["StatusBar (Status, Túneis, Servidores, X11, Métricas, Syntax, Tema, Densidade)"]

  Sidebar --> SessionTree["SessionTree (Badges de protocolo, Menu de contexto, Conectar como...)"]
  Sidebar --> Sftp["SftpBrowser (Breadcrumbs clicáveis, Ícones por tipo, Rename com colisão/sobrescrita, Barra de progresso)"]

  Workspace --> StartView["StartView (Quick Connect multi-protocolo, Faixa visual de protocolos, Recentes, Shells, Ferramentas)"]
  Workspace --> Terminal["TerminalPane (Local, SSH, SCP, Mosh, Telnet, Rlogin, Rsh, Serial + RemoteMetricsStrip + Trocar usuário)"]
  Workspace --> Editor["RemoteEditorTab (Monaco local / SFTP / FTP + Salvar como)"]
  Workspace --> Diff["DiffToolTab (Arquivos e pastas)"]
  Workspace --> Image["ImageViewerTab (Local / SFTP / FTP)"]
  Workspace --> Ftp["FtpBrowserTab (FTP / FTPS)"]
  Workspace --> Vnc["VncTab (RFB / DES)"]
  Workspace --> Web["WebBrowserTab (HTTP / HTTPS)"]

  Auth["PasswordPromptModal (Seletor rápido de credenciais · Editar usuário · Salvar no cofre · Definir padrão)"]
  Vault["VaultStore (DPAPI automático Windows / safeStorage · Senha Mestra opcional AES-256-GCM)"]
  Auth --> Vault
  TitleBar --> Modals["Modais (Session, Tunnel, Vault, NetworkTools, Daemons/Cron, Plugins, Customizer, QuickSearch, Auth)"]
  SessionTree --> Auth
  Terminal --> Auth
  StartView --> Modals
```

## 2. Contratos e Fluxo de Dados

- **Credenciais e Cofre:**
  - Padrão no Windows: `mode = 'dpapi'` (`vault.dpapi.json` via Electron `safeStorage`, desbloqueado automaticamente para o usuário Windows).
  - Opcional: `mode = 'master'` (`vault.enc` via `scrypt` + `AES-256-GCM`).
  - Migração bidirecional sem perda via `vault:setup` (DPAPI → Master) e `vault:disable-master` (Master → DPAPI).
- **SFTP Rename Seguro:**
  - `sftp:rename` aceita `overwrite?: boolean`.
  - Detecta colisão via `stat(newPath)` e retorna `SFTP_TARGET_EXISTS:` para confirmação inline na UI.
  - Sobrescrita usa `ext_openssh_rename` (`posix-rename@openssh.com`) com fallback `mv -f --`.
  - Códigos SFTP v3 (`2`, `3`, `4`, `8`) traduzidos em português por `formatSftpError`.
- **Protocolos (13):** `local`, `ssh` (`ssh2` BoringSSL-safe + `keyboard-interactive` + OpenSSH nativo, Jump Host, X11), `scp`, `mosh`, `telnet`, `rlogin`, `rsh`, `rdp`, `vnc`, `xdmcp`, `ftp`/`ftps`, `serial`, `web`.
- **Modos de interface:** `dark` / `light` / `system`, `comfortable` / `compact`, `single` / `split-v` / `split-h` / `grid-4`, `MultiExec`, Modo Foco (`F11`).

## 3. Componentes e Tokens Ativos

- **Tokens:** `src/renderer/styles/globals.css` (Dark/Light, densidade e tokens semânticos `--proto-*`).
- **Metadados visuais de protocolo:** `src/renderer/utils/protocol-meta.ts`.
- **Métricas visuais:** `src/renderer/components/Workspace/RemoteMetricsStrip.tsx` (barras CPU/RAM/Disco + sparkline SVG RX/TX).
- **Temas xterm:** `src/renderer/utils/terminal-themes.ts`.
- **Quick Connect multi-protocolo:** `src/renderer/utils/quick-connect.ts`.

## 4. Backlog de Verificação

- [x] `sftp:rename` com colisão (`SFTP_TARGET_EXISTS:`), sobrescrita e erros PT-BR validado em loopback
- [x] Cofre DPAPI (`safeStorage`) auto-unlock + migração DPAPI ↔ Senha Mestra validados
- [x] Troca rápida de usuário (`PasswordPromptModal`, `SessionTree`, `TerminalPane`) e senha inline (`SessionModal`)
- [x] `RemoteMetricsStrip` (barras + sparkline) e badges semânticos por protocolo validados
- [x] Validação 100% somente-leitura na VM `10.101.57.238` (zero escrita)
