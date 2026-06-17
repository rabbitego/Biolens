import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Loader2, TrendingUp, TrendingDown, Crosshair } from 'lucide-react';
import { useBioLensStore } from '../../store';
import { analyzeMutation } from '../../utils/api';
import { highlightResidues, isViewerReady } from '../../utils/viewerControl';
import PanelHeader from '../panels/PanelHeader';
import toast from 'react-hot-toast';

const RESIDUES = ['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL'];

export default function MutationPanel() {
  const { structureA, structureB, mutationAnalysis, setMutationAnalysis } = useBioLensStore();
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState('');
  const [chain, setChain] = useState('A');
  const [wtRes, setWtRes] = useState('ALA');
  const [mutRes, setMutRes] = useState('GLY');

  // Highlight the mutation site (WT + mutant share the same position/chain) in
  // the 3D viewer. Highlights in both loaded structures so the WT context (Slot
  // A) and mutant context (Slot B) light up together at the same residue.
  const focusMutationSite = (pos: number, ch: string) => {
    if (!isViewerReady()) {
      toast.error('3D viewer not ready yet');
      return;
    }
    if (!pos) {
      toast.error('Enter a mutation position first');
      return;
    }
    highlightResidues([{ chain: ch, resnum: pos }], { focus: true });
  };

  const handleAnalyze = async () => {
    if (!structureA || !structureB) return toast.error('Load both structures');
    if (!position) return toast.error('Enter mutation position');
    setLoading(true);
    try {
      const result = await analyzeMutation(
        structureA.content, structureB.content,
        parseInt(position), chain, wtRes, mutRes
      );
      setMutationAnalysis(result);
      toast.success('Mutation analysis complete');
      // Auto-highlight the mutation site once results land.
      focusMutationSite(parseInt(position), chain);
    } catch {
      toast.error('Mutation analysis failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PanelHeader title="Mutation Analysis" subtitle="WT vs Mutant comparison" />

      <div className="p-3 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-text-muted block mb-1">Position</label>
            <input
              value={position} onChange={(e) => setPosition(e.target.value)}
              placeholder="e.g. 52"
              className="w-full bg-card border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="text-xs text-text-muted block mb-1">Chain</label>
            <input value={chain} onChange={(e) => setChain(e.target.value.toUpperCase())}
              className="w-full bg-card border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary outline-none focus:border-violet-500" />
          </div>
          <div>
            <label className="text-xs text-text-muted block mb-1">WT Residue</label>
            <select value={wtRes} onChange={(e) => setWtRes(e.target.value)}
              className="w-full bg-card border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary outline-none">
              {RESIDUES.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-text-muted block mb-1">Mut Residue</label>
            <select value={mutRes} onChange={(e) => setMutRes(e.target.value)}
              className="w-full bg-card border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary outline-none">
              {RESIDUES.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3 text-sm font-mono py-2 bg-card rounded-xl border border-border">
          <span className="text-violet-400">{wtRes}{position || '?'}</span>
          <span className="text-text-muted">→</span>
          <span className="text-cyan-400">{mutRes}{position || '?'}</span>
          <span className="text-text-muted text-xs">Chain {chain}</span>
          <button
            onClick={() => focusMutationSite(parseInt(position), chain)}
            disabled={!position}
            title="Highlight this residue in the 3D viewer"
            className="ml-1 flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Crosshair size={12} /> 3D
          </button>
        </div>

        <button
          onClick={handleAnalyze}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-all disabled:opacity-50"
        >
          {loading ? <><Loader2 size={15} className="animate-spin" /> Analyzing…</> : <><Play size={15} /> Analyze Mutation</>}
        </button>

        <AnimatePresence>
          {mutationAnalysis && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              {/* ΔΔG */}
              {mutationAnalysis.ddg !== undefined && (
                <div className="bg-card rounded-2xl p-4 border border-border text-center">
                  <div className="text-xs text-text-muted mb-1">ΔΔG (stability)</div>
                  <div className={`text-2xl font-bold font-mono flex items-center justify-center gap-2 ${
                    mutationAnalysis.ddg < 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}>
                    {mutationAnalysis.ddg < 0 ? <TrendingDown size={20} /> : <TrendingUp size={20} />}
                    {mutationAnalysis.ddg > 0 ? '+' : ''}{mutationAnalysis.ddg.toFixed(2)} kcal/mol
                  </div>
                  <div className="text-xs text-text-muted mt-1">
                    {mutationAnalysis.ddg < 0 ? 'Destabilizing' : 'Stabilizing'}
                  </div>
                </div>
              )}

              {/* Contact changes */}
              {mutationAnalysis.contactChanges.length > 0 && (
                <div className="bg-card rounded-2xl p-3">
                  <span className="text-xs text-text-muted uppercase tracking-wider block mb-2">Contact Changes</span>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {mutationAnalysis.contactChanges.map((c, i) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span className="text-text-secondary font-mono">{c.residue}</span>
                        <span className={`font-medium ${
                          c.change === 'gained' ? 'text-emerald-400' :
                          c.change === 'lost' ? 'text-rose-400' : 'text-text-muted'
                        }`}>
                          {c.change === 'gained' ? '+' : c.change === 'lost' ? '-' : '='} {c.residue}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* H-bond changes */}
              {mutationAnalysis.hbondChanges.length > 0 && (
                <div className="bg-card rounded-2xl p-3">
                  <span className="text-xs text-text-muted uppercase tracking-wider block mb-2">H-Bond Changes</span>
                  {mutationAnalysis.hbondChanges.map((h, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs mb-1">
                      <span className={h.change === 'gained' ? 'text-emerald-400' : 'text-rose-400'}>
                        {h.change === 'gained' ? '▲' : '▼'}
                      </span>
                      <span className="text-text-secondary font-mono">{h.bond}</span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
