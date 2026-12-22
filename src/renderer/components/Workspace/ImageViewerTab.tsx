import { useState } from 'react';
import { FolderOpen, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { useAppStore, type ImageTab } from '../../store/useAppStore';

export function ImageViewerTab({ tab }: { tab?: ImageTab }) {
  const addToast = useAppStore((s) => s.addToast);
  const [filePath, setFilePath] = useState(tab?.initialPath ?? '');
  const [dataUrl, setDataUrl] = useState(tab?.initialDataUrl ?? '');
  const [size, setSize] = useState(tab?.initialSize ?? 0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const pickImage = async () => {
    const picked = await window.termx.toolsPickFile('Abrir imagem');
    if (!picked) return;
    try {
      const res = await window.termx.toolsReadImage(picked);
      setFilePath(picked);
      setDataUrl(res.dataUrl);
      setSize(res.size);
      setZoom(1);
      setRotation(0);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Falha ao carregar imagem');
    }
  };

  return (
    <div className="flex h-full flex-col bg-canvas">
      <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-3 py-2 text-[12px]">
        <div className="flex items-center gap-2 truncate">
          <button onClick={() => void pickImage()} className="btn-primary py-1 text-[11px]">
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Abrir imagem</span>
          </button>
          <span className="truncate font-mono text-[11px] text-fg-secondary">
            {filePath || 'Nenhuma imagem aberta'}
          </span>
          {size > 0 && (
            <span className="text-[11px] text-fg-muted tabular-nums">{Math.round(size / 1024)} KB</span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button onClick={() => setZoom((z) => Math.max(0.2, z - 0.2))} className="btn-secondary p-1">
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-12 text-center text-[11px] text-fg-secondary tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button onClick={() => setZoom((z) => Math.min(4, z + 0.2))} className="btn-secondary p-1">
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => setRotation((r) => (r + 90) % 360)} className="btn-secondary p-1">
            <RotateCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-auto bg-canvas p-4">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={filePath}
            style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
            className="max-h-full max-w-full transition-transform duration-150"
          />
        ) : (
          <div className="text-[12px] text-fg-muted">
            Abra uma imagem local ou dê duplo clique em uma imagem via SFTP/FTP.
          </div>
        )}
      </div>
    </div>
  );
}
