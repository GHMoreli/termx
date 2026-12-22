# TermX

Estação de trabalho desktop para Windows com terminal remoto, transferência de arquivos, área de trabalho remota, servidores locais e utilitários de rede.

## Funcionalidades

- **Protocolos e conexões:** SSH (`ssh2` e OpenSSH nativo, Jump Host e X11-Forwarding), SCP, Mosh, Telnet, Rlogin, Rsh, RDP (`mstsc.exe`), VNC (RFB/DES), XDMCP, FTP/FTPS, Serial (COM/UART), shells locais (`pwsh`, `powershell`, `cmd`, `wsl`, `bash`) e navegador web em abas.
- **Terminal e produtividade:** painéis em `1`, `2V`, `2H` ou grade `2x2` (sem abas órfãs), `MultiExec` com broadcast, gravação/edição de macros, destaque de sintaxe configurável (`syslog`, `network`, `unix`, `off`), busca avançada (`Aa`, `.*`, anterior/próximo), salvar saída (`.log`) e temas Dark/Light/Sistema com densidade Confortável/Compacta e Modo Foco (`F11`).
- **Arquivos e edição:** navegador lateral SFTP/SCP (com acompanhar pasta do terminal, drag-and-drop e ações inline), cliente FTP/FTPS, editor Monaco offline (local, SFTP e FTP com `Salvar como`), comparador Diff de arquivos e pastas e visualizador de imagens.
- **Rede, segurança e daemons:** túneis SSH (`-L`, `-R`, SOCKS5 `-D`), barra de métricas remotas, cofre criptografado (`scrypt` + `AES-256-GCM`), gerenciador de chaves (Ed25519/RSA-4096, importação `.ppk` e `known_hosts`), servidores locais (HTTP, WebDAV, FTP, TFTP, SSH/SFTP, Telnet, TCP Proxy) e agendador Cron, scanner LAN/portas, portas locais, Wake-on-LAN, ping/traceroute e detecção de captura de pacotes.
- **Migração automática:** descobre e importa de forma idempotente sessões, pastas, túneis e macros de MobaXterm (`MobaXterm.ini`), PuTTY (registro) e `~/.ssh/config`.
- **Arquitetura e fluxo:** veja [FLOW.md](FLOW.md).

## Scripts

```bash
npm run dev            # Desenvolvimento com hot-reload
npm run typecheck      # Verificação estática TypeScript
npm test               # Testes unitários e E2E loopback (Vitest)
npm run build          # Build Electron (main, preload, renderer)
npm run dist:win       # Gera instalador NSIS e executável portátil em dist/
```

## Modo portátil

Quando executado como `TermX-Portable-1.0.0-x64.exe` (ou na presença de um arquivo sentinela `termx.portable` ao lado do executável), os dados são armazenados na pasta `termx-data/` junto ao executável em vez de `%APPDATA%\termx`.
