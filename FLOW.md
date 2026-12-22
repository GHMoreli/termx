# FLOW.md — Mapa Vivo do TermX

## 1. Mapa de Rotas, Modos e Jornadas

```mermaid
flowchart LR
  App["App Shell (Dark / Light / System · Confortável / Compacto)"]
  App --> TitleBar["TitleBar (Sessão, Shell, Ferramentas, Busca, Layout, MultiExec, Tema, Foco)"]
  App --> Sidebar["Sidebar Rail (Sessões · SFTP · Macros · Atalhos)"]
  App --> Workspace["WorkspaceGrid (1 · 2V · 2H · 2x2)"]
  App --> StatusBar["StatusBar (Status, Túneis, Servidores, X11, Métricas, Syntax, Tema, Densidade)"]

  Workspace --> StartView["StartView (Quick Connect multi-protocolo, Protocolos, Recentes, Shells, Ferramentas)"]
  Workspace --> Terminal["TerminalPane (Local, SSH, SCP, Mosh, Telnet, Rlogin, Rsh, Serial)"]
  Workspace --> Editor["RemoteEditorTab (Monaco local / SFTP / FTP + Salvar como)"]
  Workspace --> Diff["DiffToolTab (Arquivos e pastas)"]
  Workspace --> Image["ImageViewerTab (Local / SFTP / FTP)"]
  Workspace --> Ftp["FtpBrowserTab (FTP / FTPS)"]
  Workspace --> Vnc["VncTab (RFB / DES)"]
  Workspace --> Web["WebBrowserTab (HTTP / HTTPS)"]

  TitleBar --> Modals["Modais (Session, Tunnel, Vault, NetworkTools, Daemons/Cron, Plugins, Customizer, QuickSearch, PasswordPrompt)"]
  Sidebar --> Modals
  StartView --> Modals
```

## 2. Contratos e Fluxo de Dados

- **Persistência de configurações (`settings.json`):** `AppSettings` em `src/shared/types.ts` via `VaultStore` (`window.termx.saveSettings`), incluindo `uiTheme`, `density`, `terminalTheme`, `cursorStyle`, `cursorBlink`, `copyOnSelect`, `rightClickPaste`, `defaultShell`, `fontSize`, `fontFamily`, `scrollback`, `defaultSyntaxHighlight`, `defaultSyntaxProfile`, `autoLockMinutes`, `autoMigrationDone`.
- **Protocolos suportados (13):** `local` (`pwsh`, `powershell`, `cmd`, `wsl`, `bash`), `ssh` (builtin `ssh2` + OpenSSH nativo, Jump Host, X11-Forwarding), `scp`, `mosh`, `telnet`, `rlogin`, `rsh`, `rdp`, `vnc`, `xdmcp`, `ftp`/`ftps`, `serial` (COM/UART), `web`.
- **Modos de interface:**
  - Tema UI: `dark` | `light` | `system` (`data-theme` em `<html>` + tema Monaco sincronizado + tema xterm `auto`).
  - Densidade: `comfortable` | `compact` (`data-density` em `<html>`).
  - Layout: `single` (1) | `split-v` (2V) | `split-h` (2H) | `grid-4` (2x2) — sem abas órfãs ao reduzir painéis.
  - Modo Foco/Zen (`F11`): oculta Sidebar e StatusBar.
  - MultiExec: checkboxes por painel, Todos/Nenhum e barra de comando broadcast.
- **IPC adicionais:** `tools:save-text-dialog` (salvar saída de terminal / arquivo sem título), `window:toggle-fullscreen`.
- **4 estados de UX:** loading, empty, error (com retry/reconexão) e feedback via toasts.

## 3. Componentes e Tokens Ativos

- **Tokens:** `src/renderer/styles/globals.css` (`:root`, `:root[data-theme="light"]`, `:root[data-density="compact"]`, `@theme inline`).
- **Temas xterm:** `src/renderer/utils/terminal-themes.ts`.
- **Quick Connect multi-protocolo:** `src/renderer/utils/quick-connect.ts`.
- **Primitivas UI:** `.surface-input`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-ghost`.
- **Estado central:** `src/renderer/store/useAppStore.ts`.

## 4. Backlog de Verificação

- [x] Auditar 0 hexes fixos de superfície em `src/renderer/**/*.tsx`
- [x] Validar contraste e ausência de erros de console em Dark e Light via CDP
- [x] Validar transições de layout (`single`, `split-v`, `split-h`, `grid-4`), MultiExec e Modo Foco via CDP
- [x] Validar `TermX-Portable-1.0.0-x64.exe` (11,88 s) e `TermX-Setup-1.0.0-x64.exe` (2,55 s)
