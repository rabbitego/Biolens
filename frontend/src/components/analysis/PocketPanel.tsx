import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, Loader2, Crosshair } from 'lucide-react';
import { useBioLensStore } from '../../store';
import { detectPockets } from '../../utils/api';
import {
  highlightResidues, clearHighlight, parseResidueLabel, isViewerReady,
} from '../../utils/viewerControl';
import PanelHeader from '../panels/PanelHeader';
import toast from 'react-hot-toast';

export default function PocketPanel() {
  const { structureA, pockets, setPockets } = useBioLensStore();
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);

  const handleDetect = async () => {
    if (!structureA) return toast.error('Load Structure A first');
    setLoading(true);
    try {
      const result = await detectPockets(structureA.content);
      setPockets(result);
      toast.success(`Found ${result.length} pocket(s)`);
    } catch {
      toast.error('Pocket detection failed');
    } finally {
      setLoading(false);
    }
  };

  // Highlight a pocket's lining residues in the 3D viewer (colour + zoom).
  const highlightPocket = (pocketId: number) => {
    const pocket = pockets.find((p) => p.id === pocketId);
    if (!pocket) return;
    const targets = pocket.residues
      .map(parseResidueLabel)
      .filter((t): t is NonNullable<typeof t> => t !== null);
    if (!targets.length) {
      toast.error('No residue numbers to highlight for this pocket');
      return;
    }
    if (!isViewerReady()) {
      toast.error('3D viewer not ready yet');
      return;
    }
    highlightResidues(targets, { focus: true });
  };

  // Toggle selection; sync the 3D viewer to match.
  const handleSelect = (pocketId: number) => {
    if (selected === pocketId) {
      setSelected(null);
      clearHighlight();
    } else {
      setSelected(pocketId);
      highlightPocket(pocketId);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PanelHeader title="Pocket Detection" subtitle="Ligand binding site analysis" />

      <div className="p-3 space-y-4">
        <button
          onClick={handleDetect}
          disabled={loading || !structureA}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? <><Loader2 size={15} className="animate-spin" /> Detecting…</> : <><Zap size={15} /> Detect Pockets</>}
        </button>

        <AnimatePresence>
          {pockets.length > 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2">
              <span className="text-xs text-text-muted uppercase tracking-wider">{pockets.length} pockets found</span>

              {pockets.map((pocket) => (
                <motion.button
                  key={pocket.id}
                  onClick={() => handleSelect(pocket.id)}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: pocket.id * 0.05 }}
                  className={`w-full text-left rounded-2xl border p-3 transition-all ${
                    selected === pocket.id
                      ? 'border-violet-500/50 bg-violet-600/10'
                      : 'border-border bg-card hover:border-violet-600/30'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-text-primary">Pocket {pocket.id}</span>
                    {pocket.isDrugLike && (
                      <span className="text-xs bg-emerald-500/20 text-emerald-400 rounded-full px-2 py-0.5">Drug-like</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
                    <span className="text-text-muted">Volume</span>
                    <span className="text-violet-400 font-mono">{pocket.volume.toFixed(1)} Å³</span>
                    <span className="text-text-muted">Score</span>
                    <span className="text-cyan-400 font-mono">{pocket.score.toFixed(3)}</span>
                    <span className="text-text-muted">Residues</span>
                    <span className="text-text-secondary">{pocket.residues.length}</span>
                  </div>

                  {/* Score bar */}
                  <div className="mt-2 h-1 bg-border rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-600 to-cyan-500 rounded-full transition-all"
                      style={{ width: `${Math.min(pocket.score * 100, 100)}%` }}
                    />
                  </div>

                  <AnimatePresence>
                    {selected === pocket.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="mt-3 pt-3 border-t border-border overflow-hidden"
                      >
                        <div className="text-xs text-text-muted mb-1">Center (Å)</div>
                        <div className="text-xs font-mono text-text-secondary">
                          X: {pocket.centerX.toFixed(2)} Y: {pocket.centerY.toFixed(2)} Z: {pocket.centerZ.toFixed(2)}
                        </div>
                        <div className="text-xs text-text-muted mt-2 mb-1">Lining residues</div>
                        <div className="flex flex-wrap gap-1">
                          {pocket.residues.slice(0, 12).map((r, i) => (
                            <span key={i} className="text-xs bg-muted rounded px-1.5 py-0.5 text-text-secondary font-mono">{r}</span>
                          ))}
                          {pocket.residues.length > 12 && (
                            <span className="text-xs text-text-muted">+{pocket.residues.length - 12} more</span>
                          )}
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); highlightPocket(pocket.id); }}
                          className="mt-3 w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/30 transition-all"
                        >
                          <Crosshair size={12} /> Focus in 3D viewer
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
