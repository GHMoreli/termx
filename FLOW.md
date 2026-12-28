# FLOW.md — Mapa Vivo do TermX

## 1. Mapa de Rotas, Modos e Jornadas

```mermaid
flowchart LR
  App["App Shell (Dark / Light / System · Confortável / Compacto)"]
  App --> TitleBar["TitleBar (Sessão, Shell, Ferramentas, Busca, Layout, MultiExec, Tema, Foco)"]
  App --> Sidebar["Sidebar Rail (Sessões · SFTP · Macros · Atalhos)"]
  Workspace --> WorkspaceGrid["WorkspaceGrid (1 · 2V · 2H · 2x2 · Sair do foco inline na TabBar)"]
  App --> StatusBar["StatusBar (Status, Túneis, Servidores, X11, Métricas, Syntax, Tema, Densidade)"]

  Sidebar --> SessionTree["SessionTree (Badges protocolo/equipamento/ambiente/role, Notas, Menu de contexto, Conectar como...)"]
  Sidebar --> Sftp["SftpBrowser (Breadcrumbs clicáveis, Ícones por tipo, Rename com colisão/sobrescrita, Barra de progresso)"]

  Workspace --> StartView["StartView (Quick Connect multi-protocolo, Faixa visual de protocolos, Recentes, Shells, Ferramentas)"]
  Workspace --> Terminal["TerminalPane (Local, SSH, SCP, Mosh, Telnet, Rlogin, Rsh, Serial + RemoteMetricsStrip + Badge Role + Notas + Syntax ISP/NOC)"]
  Workspace --> Editor["RemoteEditorTab (Monaco local / SFTP / FTP + Salvar como)"]
  Workspace --> Diff["DiffToolTab (Arquivos e pastas)"]
  Workspace --> Image["ImageViewerTab (Local / SFTP / FTP)"]
  Workspace --> Ftp["FtpBrowserTab (FTP / FTPS)"]
  Workspace --> Vnc["VncTab (RFB / DES)"]
  Workspace --> Web["WebBrowserTab (HTTP / HTTPS)"]

  Auth["PasswordPromptModal (Seletor rápido com Roles/Notas · Exclusão confirmada · Salvar no cofre com nível de acesso)"]
  Vault["VaultStore (DPAPI automático Windows · Senha Mestra opcional · Roles Root/Admin/User/Read Only/Service · Notas · Exclusão confirmada)"]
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
  - `SftpBrowser` ignora abas OpenSSH nativo (`usesPty`), verifica estado live antes de listar/consultar `cwd`, remove prefixo bruto de IPC (`cleanIpcError`), sincroniza status `closed` se o canal SSH cair, exibe painel informativo calmo (`"Equipamento CLI sem subsistema SFTP/POSIX"`) com `"Voltar para Sessões"` / `"Tentar novamente"` em dispositivos não-SFTP (`unsupportedIds`), e `MonitorService` para automaticamente após 2 falhas em equipamentos não-Linux (MikroTik/switch/OLT).
- **Protocolos (13):** `local`, `ssh` (`ssh2` BoringSSL-safe + `keyboard-interactive` + OpenSSH nativo, Jump Host, X11), `scp`, `mosh`, `telnet`, `rlogin`, `rsh`, `rdp`, `vnc`, `xdmcp`, `ftp`/`ftps`, `serial`, `web`.
- **Modos de interface:** `dark` / `light` / `system`, `comfortable` / `compact`, `single` / `split-v` / `split-h` / `grid-4`, `MultiExec`, Modo Foco (`F11` com botão inline na TabBar, zero sobreposição), **249 temas** (244 oficiais ParksNM v4.0.0 + 5 TermX) com tokens estruturais (`chrome`/`radius`/`canvas`) em modo **Unificado** ou **Separado** (UI ≠ Terminal).

## 3. Componentes e Tokens Ativos

- **Tokens:** `src/renderer/styles/globals.css` (Dark/Light, densidade, `@layer components`, tokens `--proto-*`, `--role-*`, `--env-*`).
- **Metadados visuais de protocolo, roles, ambientes e equipamentos ISP/NOC:** `src/renderer/utils/protocol-meta.ts`, `src/renderer/utils/credential-meta.ts`.
- **Syntax Highlighting ISP/NOC (Universal & Coerente com o Tema):** `src/renderer/utils/syntax-dictionary.ts` e `src/renderer/utils/syntax-highlighter.ts` (7 categorias TrueColor adaptadas automaticamente ao tema ativo via contraste WCAG, perfis `Universal`/`Rede/OLT`/`MikroTik`/`Logs`/`Unix`/`Off`, migração automática única do legado `syslog` → `universal`, recolorização instantânea do buffer no `TerminalPane` via `\x1b[2J\x1b[3J\x1b[H` + `term.refresh` compatível com WebGL e coalescência anti-quebra de pacote, palavras personalizadas no `CustomizerModal`).
- **Terminal WebGL, Unicode 11, Nerd Font & Detecção Automática:** `TerminalPane` carrega `@xterm/addon-unicode11` (`activeVersion = '11'`) e `@xterm/addon-webgl` (com fallback DOM em `onContextLoss`), fonte padrão `CaskaydiaMono NF`, e `src/renderer/utils/cli-detector.ts` detecta fabricante/perfil (`huawei`, `mikrotik`, `datacom`, `olt`, `cisco`, `juniper`, `linux`, `windows`) por sessão ou texto CLI ao vivo (sem ANSI), aplicando perfil de syntax e tema por vendor (configurável em `CustomizerModal`) com badge `Auto · <Vendor>`.
- **Métricas visuais:** `src/renderer/components/Workspace/RemoteMetricsStrip.tsx` (barras CPU/RAM/Disco + sparkline SVG RX/TX).
- **Catálogo de 249 temas (ParksNM v4.0.0 + TermX):** `src/renderer/utils/theme-catalog-data.ts` (249 tuplas compactas 1:1 com `CATALOGO_TEMAS_COMPLETO.md` + 5 exclusivas TermX), `src/renderer/utils/theme-catalog.ts` (motor determinístico com 6 cores + `chrome`/`radius`/`canvas`, paletas ANSI icônicas/harmonizadas WCAG, `exportThemeCssSnippet`, anti-flicker 2-RAF) e `src/renderer/utils/terminal-themes.ts`; padrões `.termx-canvas-pattern` em `globals.css` / `StartView`; modo Unificado/Separado, cópia de tokens CSS e busca por perfil estrutural em `CustomizerModal` e `QuickSearchModal`.
- **Temas xterm:** `src/renderer/utils/terminal-themes.ts`.
- **Quick Connect multi-protocolo:** `src/renderer/utils/quick-connect.ts`.

## 4. Backlog de Verificação

- [x] `sftp:rename` com colisão (`SFTP_TARGET_EXISTS:`), sobrescrita e erros PT-BR validado em loopback
- [x] Cofre DPAPI (`safeStorage`) auto-unlock + migração DPAPI ↔ Senha Mestra validados
- [x] Troca rápida de usuário (`PasswordPromptModal`, `SessionTree`, `TerminalPane`) e senha inline (`SessionModal`)
- [x] `RemoteMetricsStrip` (barras + sparkline) e badges semânticos por protocolo validados
- [x] Validação 100% somente-leitura na VM `10.101.57.238` (zero escrita)
- [x] Exclusão confirmada inline de usuários (`VaultModal` / `PasswordPromptModal`) e desvinculação de `credentialId` nas sessões
- [x] Badges visuais de nível de acesso (`Root`, `Admin`, `User`, `Read Only`, `Service`), tipos ISP/NOC (`VM`, `Servidor`, `OLT`, `Switch`, `Router`, `Firewall`, `Rádio/PTP`), ambientes (`PROD`/`HML`/`DEV`/`LAB`) e notas em VMs/usuários
- [x] Syntax highlighting ISP/NOC (`*down`, `up(s)`, `Eth-Trunk`, `XGE`, `100GE`, `Vlanif`, `OLT`/`ONU`/`ONT`, `dBm`) + alternador 1-clique no `TerminalPane`
- [x] Auditoria CDP zero-overlap em `1420x900` e `960x620` (Dark e Light, `0` erros de console)
- [x] Modo Foco (`F11`) com botão inline na TabBar sem sobrepor abas/toolbar (`FOCUS_MODE_CHECK` `overlaps: []`)
- [x] Catálogo oficial de 249 temas (244 ParksNM v4.0.0 + 5 TermX) com contrato universal de tokens (`chrome`/`radius`/`canvas`), `TurboX_Dark`, `Parks_Atelier`, modo Separado (`Nord` UI + `Dracula` Term), `Copiar CSS` e padrões de canvas validados via Vitest e CDP
- [x] Dicionário Universal de Cores (MikroTik, Huawei, Datacom, Cisco, Juniper, OLTs Parks/ZTE/FiberHome, Unix, Logs) em TrueColor coerente com o tema ativo + 7 categorias + regras customizadas validadas via Vitest e CDP
- [x] Renderização `@xterm/addon-webgl` (com fix `loadCell` no recolor) + `@xterm/addon-unicode11` + fonte `CaskaydiaMono NF` + detecção automática de CLI/perfil/tema por fabricante (`cli-detector.ts`) + painel informativo calmo para dispositivos sem SFTP (`SftpBrowser.tsx`) validados via Vitest (`15/15`, `62/62`) e CDP (`CONSOLE_ERRORS=0`)
