export const IPC = {
  // Local PTY / Mosh / OpenSSH
  PTY_DETECT_SHELLS: 'pty:detect-shells',
  PTY_SPAWN: 'pty:spawn',
  PTY_SPAWN_MOSH: 'pty:spawn-mosh',
  PTY_SPAWN_OPENSSH: 'pty:spawn-openssh',
  PTY_WRITE: 'pty:write',
  PTY_RESIZE: 'pty:resize',
  PTY_KILL: 'pty:kill',
  PTY_DATA: 'pty:data',
  PTY_EXIT: 'pty:exit',

  // SSH
  SSH_CONNECT: 'ssh:connect',
  SSH_WRITE: 'ssh:write',
  SSH_RESIZE: 'ssh:resize',
  SSH_DISCONNECT: 'ssh:disconnect',
  SSH_DATA: 'ssh:data',
  SSH_EXIT: 'ssh:exit',
  SSH_STATUS: 'ssh:status',

  // Telnet, Rlogin & Rsh
  TELNET_CONNECT: 'telnet:connect',
  TELNET_WRITE: 'telnet:write',
  TELNET_RESIZE: 'telnet:resize',
  TELNET_DISCONNECT: 'telnet:disconnect',
  TELNET_DATA: 'telnet:data',
  TELNET_EXIT: 'telnet:exit',

  // Serial (COM/UART)
  SERIAL_LIST_PORTS: 'serial:list-ports',
  SERIAL_OPEN: 'serial:open',
  SERIAL_WRITE: 'serial:write',
  SERIAL_CLOSE: 'serial:close',
  SERIAL_DATA: 'serial:data',
  SERIAL_EXIT: 'serial:exit',

  // FTP / FTPS
  FTP_CONNECT: 'ftp:connect',
  FTP_DISCONNECT: 'ftp:disconnect',
  FTP_LIST: 'ftp:list',
  FTP_MKDIR: 'ftp:mkdir',
  FTP_CREATE_FILE: 'ftp:create-file',
  FTP_RENAME: 'ftp:rename',
  FTP_REMOVE: 'ftp:remove',
  FTP_READ_TEXT: 'ftp:read-text',
  FTP_WRITE_TEXT: 'ftp:write-text',
  FTP_READ_BINARY_DATA_URL: 'ftp:read-binary-data-url',
  FTP_UPLOAD: 'ftp:upload',
  FTP_PICK_AND_UPLOAD: 'ftp:pick-and-upload',
  FTP_PICK_AND_DOWNLOAD: 'ftp:pick-and-download',

  // VNC, RDP & XDMCP
  VNC_START_PROXY: 'vnc:start-proxy',
  VNC_STOP_PROXY: 'vnc:stop-proxy',
  VNC_GET_CREDENTIAL: 'vnc:get-credential',
  RDP_LAUNCH: 'rdp:launch',
  X11_LAUNCH_XDMCP: 'x11:launch-xdmcp',

  // SFTP & SCP Fallback
  SFTP_LIST: 'sftp:list',
  SFTP_MKDIR: 'sftp:mkdir',
  SFTP_CREATE_FILE: 'sftp:create-file',
  SFTP_CHMOD: 'sftp:chmod',
  SFTP_RENAME: 'sftp:rename',
  SFTP_REMOVE: 'sftp:remove',
  SFTP_UPLOAD: 'sftp:upload',
  SFTP_DOWNLOAD: 'sftp:download',
  SFTP_READ_TEXT: 'sftp:read-text',
  SFTP_WRITE_TEXT: 'sftp:write-text',
  SFTP_READ_BINARY_DATA_URL: 'sftp:read-binary-data-url',
  SFTP_GET_CWD: 'sftp:get-cwd',
  SFTP_PICK_AND_UPLOAD: 'sftp:pick-and-upload',
  SFTP_PICK_AND_DOWNLOAD: 'sftp:pick-and-download',
  SFTP_PROGRESS: 'sftp:progress',

  // Tunnels
  TUNNEL_LIST: 'tunnel:list',
  TUNNEL_SAVE: 'tunnel:save',
  TUNNEL_DELETE: 'tunnel:delete',
  TUNNEL_START: 'tunnel:start',
  TUNNEL_STOP: 'tunnel:stop',
  TUNNEL_STATUS_LIST: 'tunnel:status-list',
  TUNNEL_STATUS_EVENT: 'tunnel:status-event',

  // Monitor
  MONITOR_START: 'monitor:start',
  MONITOR_STOP: 'monitor:stop',
  MONITOR_METRICS: 'monitor:metrics',

  // Vault & Persistence
  VAULT_STATUS: 'vault:status',
  VAULT_SETUP: 'vault:setup',
  VAULT_UNLOCK: 'vault:unlock',
  VAULT_LOCK: 'vault:lock',
  VAULT_CHANGE_PASSWORD: 'vault:change-password',
  VAULT_DISABLE_MASTER: 'vault:disable-master',
  VAULT_LIST_CREDENTIALS: 'vault:list-credentials',
  VAULT_SAVE_CREDENTIAL: 'vault:save-credential',
  VAULT_DELETE_CREDENTIAL: 'vault:delete-credential',

  // Sessions, Folders, Macros, Settings
  SESSIONS_LOAD_ALL: 'sessions:load-all',
  FOLDER_SAVE: 'sessions:folder-save',
  FOLDER_DELETE: 'sessions:folder-delete',
  SESSION_SAVE: 'sessions:save',
  SESSION_DELETE: 'sessions:delete',
  SESSIONS_EXPORT: 'sessions:export',
  SESSIONS_IMPORT_DIALOG: 'sessions:import-dialog',
  SESSIONS_AUTO_IMPORT: 'sessions:auto-import',
  MACRO_SAVE: 'macros:save',
  MACRO_DELETE: 'macros:delete',
  SETTINGS_GET: 'settings:get',
  SETTINGS_SAVE: 'settings:save',

  // SSH Keys & Known Hosts
  KEYS_LIST: 'keys:list',
  KEYS_GENERATE: 'keys:generate',
  KEYS_IMPORT_PPK: 'keys:import-ppk',
  KEYS_PICK_FILE: 'keys:pick-file',
  KNOWN_HOSTS_LIST: 'keys:known-hosts-list',
  KNOWN_HOSTS_REMOVE: 'keys:known-hosts-remove',

  // Tools (Diff, Image, Network)
  TOOLS_PICK_FILE: 'tools:pick-file',
  TOOLS_PICK_DIR: 'tools:pick-dir',
  TOOLS_READ_LOCAL_TEXT: 'tools:read-local-text',
  TOOLS_WRITE_LOCAL_TEXT: 'tools:write-local-text',
  TOOLS_SAVE_TEXT_DIALOG: 'tools:save-text-dialog',
  TOOLS_COMPARE_FOLDERS: 'tools:compare-folders',
  TOOLS_READ_IMAGE: 'tools:read-image',
  TOOLS_WOL: 'tools:wol',
  TOOLS_WOL_LIST: 'tools:wol-list',
  TOOLS_WOL_SAVE: 'tools:wol-save',
  TOOLS_WOL_DELETE: 'tools:wol-delete',
  TOOLS_LOCAL_PORTS: 'tools:local-ports',
  TOOLS_KILL_PID: 'tools:kill-pid',
  TOOLS_SCAN_PORTS: 'tools:scan-ports',
  TOOLS_SCAN_LAN: 'tools:scan-lan',
  TOOLS_PING: 'tools:ping',
  TOOLS_TRACEROUTE: 'tools:traceroute',
  TOOLS_CAPTURE_DETECT: 'tools:capture-detect',
  TOOLS_CAPTURE_RUN: 'tools:capture-run',

  // Daemons & Cron
  DAEMON_LIST_STATUS: 'daemon:list-status',
  DAEMON_START: 'daemon:start',
  DAEMON_STOP: 'daemon:stop',
  DAEMON_STATUS_EVENT: 'daemon:status-event',
  CRON_LIST: 'cron:list',
  CRON_SAVE: 'cron:save',
  CRON_DELETE: 'cron:delete',

  // Plugins, Unix Aliases & tpkg Package Manager
  PLUGIN_LIST: 'plugin:list',
  PLUGIN_INSTALL_DIALOG: 'plugin:install-dialog',
  PLUGIN_DELETE: 'plugin:delete',
  PLUGIN_TOGGLE_UNIX: 'plugin:toggle-unix',
  PLUGIN_UNIX_STATUS: 'plugin:unix-status',
  TPKG_CATALOG: 'tpkg:catalog',
  TPKG_INSTALL: 'tpkg:install',

  // X11 & Customizer
  X11_STATUS: 'x11:status',
  X11_START: 'x11:start',
  X11_STOP: 'x11:stop',
  CUSTOMIZER_GET: 'customizer:get',
  CUSTOMIZER_SAVE: 'customizer:save',
  CUSTOMIZER_EXPORT_PORTABLE: 'customizer:export-portable',

  // Window
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:is-maximized',
  WINDOW_TOGGLE_FULLSCREEN: 'window:toggle-fullscreen'
} as const;
