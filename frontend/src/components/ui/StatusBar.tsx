import { useBioLensStore } from '../../store';
import { Cpu, Wifi, WifiOff, Layers } from 'lucide-react';

interface Props { backendOnline: boolean; }

export default function StatusBar({ backendOnline }: Props) {
  const structureA = useBioLensStore((s) => s.structureAInfo);
  const structureB = useBioLensStore((s) => s.structureBInfo);
  const alignmentResult = useBioLensStore((s) => s.alignmentResult);
  const isDLRunning = useBioLensStore((s) => s.isDLRunning);

  return (
    <div className="flex items-center justify-between h-6 bg-surface border-t border-border px-3 shrink-0 text-xs text-text-muted select-none">
      <div className="flex items-center gap-4">
        {/* Backend status */}
        <div className="flex items-center gap-1">
          {backendOnline
            ? <Wifi size={10} className="text-emerald-400" />
            : <WifiOff size={10} className="text-rose-400" />}
          <span>{backendOnline ? 'Backend online' : 'Backend offline'}</span>
        </div>

        {/* Structure info */}
        {structureA && (
          <div className="flex items-center gap-1">
            <Layers size={10} className="text-violet-400" />
            <span>{structureA.name} — {structureA.residueCount} res</span>
          </div>
        )}
        {structureB && (
          <div className="flex items-center gap-1">
            <Layers size={10} className="text-cyan-400" />
            <span>{structureB.name} — {structureB.residueCount} res</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4">
        {/* Alignment result */}
        {alignmentResult && (
          <div className="flex items-center gap-2">
            <span>TM: <span className="text-emerald-400">{alignmentResult.tmScore.toFixed(3)}</span></span>
            <span>RMSD: <span className="text-cyan-400">{alignmentResult.rmsd.toFixed(2)}Å</span></span>
          </div>
        )}

        {/* DL status */}
        {isDLRunning && (
          <div className="flex items-center gap-1 text-violet-400 animate-pulse">
            <Cpu size={10} />
            <span>DL running…</span>
          </div>
        )}

        <span className="text-text-muted">BioLens v0.1.0</span>
      </div>
    </div>
  );
}
