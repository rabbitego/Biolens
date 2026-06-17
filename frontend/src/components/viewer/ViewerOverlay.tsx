import { useBioLensStore } from '../../store';

export default function ViewerOverlay() {
  const infoA = useBioLensStore((s) => s.structureAInfo);

  return (
    <>
      {/* Mol* attribution */}
      <div className="absolute bottom-3 right-3 z-30 text-xs text-text-muted/40 select-none">
        Powered by <span className="text-violet-400/50">Mol*</span>
      </div>

      {/* Quick stats overlay */}
      {infoA && (
        <div className="absolute top-3 left-3 z-30 glass rounded-xl px-3 py-2 text-xs space-y-0.5">
          <div className="text-text-muted">Total Residues <span className="text-violet-400 font-mono">{infoA.residueCount}</span></div>
          <div className="text-text-muted">Chains <span className="text-cyan-400 font-mono">{infoA.chainCount}</span></div>
          <div className="text-text-muted">Atoms <span className="text-text-secondary font-mono">{infoA.atomCount}</span></div>
        </div>
      )}
    </>
  );
}
