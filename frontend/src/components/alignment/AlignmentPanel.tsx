import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Loader2, AlertCircle } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ScatterChart, Scatter, CartesianGrid, Cell
} from 'recharts';
import { useBioLensStore } from '../../store';
import { runAlignment } from '../../utils/api';
import PanelHeader from '../panels/PanelHeader';
import toast from 'react-hot-toast';

export default function AlignmentPanel() {
  const {
    structureA, structureB, alignmentResult, isAligning,
    setAlignmentResult, setIsAligning,
  } = useBioLensStore();

  const canAlign = !!structureA && !!structureB && !isAligning;

  const handleAlign = async () => {
    if (!structureA || !structureB) return;
    setIsAligning(true);
    try {
      const result = await runAlignment(
        structureA.content, structureA.name,
        structureB.content, structureB.name
      );
      setAlignmentResult(result);
      toast.success('Alignment complete');
    } catch (e) {
      toast.error('Alignment failed. Is backend running?');
    } finally {
      setIsAligning(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PanelHeader title="Structural Alignment" subtitle="TM-align / MM-align" />

      <div className="p-3 space-y-4">
        {/* Structures loaded status */}
        <div className="grid grid-cols-2 gap-2">
          <StructureChip label="A" name={structureA?.name} />
          <StructureChip label="B" name={structureB?.name} />
        </div>

        {/* Run button */}
        <button
          onClick={handleAlign}
          disabled={!canAlign}
          className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all ${
            canAlign
              ? 'bg-violet-600 hover:bg-violet-500 text-white shadow-glow-violet'
              : 'bg-muted text-text-muted cursor-not-allowed'
          }`}
        >
          {isAligning
            ? <><Loader2 size={15} className="animate-spin" /> Aligning…</>
            : <><Play size={15} /> Run Alignment</>}
        </button>

        {!structureA || !structureB ? (
          <div className="flex items-center gap-2 text-xs text-text-muted bg-muted/50 rounded-xl p-3">
            <AlertCircle size={13} className="text-amber-400 shrink-0" />
            Load both structures to run alignment
          </div>
        ) : null}

        {/* Results */}
        <AnimatePresence>
          {alignmentResult && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              {/* Score cards */}
              <div className="grid grid-cols-2 gap-2">
                <ScoreCard label="TM-Score" value={alignmentResult.tmScore.toFixed(3)} color="emerald" hint={alignmentResult.tmScore > 0.5 ? 'Same fold' : 'Different fold'} />
                <ScoreCard label="RMSD" value={`${alignmentResult.rmsd.toFixed(2)}Å`} color="cyan" hint={alignmentResult.rmsd < 2 ? 'Good' : 'Moderate'} />
                <ScoreCard label="Seq. Identity" value={`${alignmentResult.seqIdentity.toFixed(1)}%`} color="violet" />
                <ScoreCard label="Aligned Res." value={`${alignmentResult.alignedResidues}`} color="amber" />
              </div>

              {/* RMSD per residue bar chart */}
              {alignmentResult.residueCorrespondence.length > 0 && (
                <div className="bg-card rounded-2xl p-3">
                  <span className="text-xs text-text-muted uppercase tracking-wider block mb-2">RMSD per Residue</span>
                  <div style={{ height: 100 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={alignmentResult.residueCorrespondence.slice(0, 50)} barSize={3}>
                        <XAxis dataKey="resA" tick={false} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 9, fill: '#5a5a7a' }} axisLine={false} tickLine={false} width={25} />
                        <Tooltip
                          contentStyle={{ background: '#161625', border: '1px solid #1e1e32', borderRadius: 8, fontSize: 11 }}
                          formatter={(v: number) => [`${v.toFixed(2)}Å`, 'RMSD']}
                        />
                        <Bar dataKey="distance" radius={[2, 2, 0, 0]}>
                          {alignmentResult.residueCorrespondence.slice(0, 50).map((entry, i) => (
                            <Cell
                              key={i}
                              fill={entry.distance < 1 ? '#34d399' : entry.distance < 3 ? '#fbbf24' : '#fb7185'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex items-center gap-3 mt-2 text-xs text-text-muted">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-400 inline-block" /> &lt;1Å</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-400 inline-block" /> 1–3Å</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-400 inline-block" /> &gt;3Å</span>
                  </div>
                </div>
              )}

              {/* Residue correspondence table */}
              <div className="bg-card rounded-2xl p-3">
                <span className="text-xs text-text-muted uppercase tracking-wider block mb-2">Residue Correspondence</span>
                <div className="overflow-y-auto max-h-48">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-text-muted border-b border-border">
                        <th className="text-left py-1 font-normal">Res A</th>
                        <th className="text-left py-1 font-normal">Chain</th>
                        <th className="text-left py-1 font-normal">Res B</th>
                        <th className="text-right py-1 font-normal">Dist</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alignmentResult.residueCorrespondence.slice(0, 30).map((r, i) => (
                        <tr key={i} className="border-b border-border/30 hover:bg-muted/30">
                          <td className="py-0.5 text-text-secondary font-mono">{r.resA}</td>
                          <td className="py-0.5 text-violet-400 font-mono">{r.chainA}</td>
                          <td className="py-0.5 text-text-secondary font-mono">{r.resB}</td>
                          <td className={`py-0.5 text-right font-mono ${r.distance < 1 ? 'text-emerald-400' : r.distance < 3 ? 'text-amber-400' : 'text-rose-400'}`}>
                            {r.distance.toFixed(2)}Å
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function StructureChip({ label, name }: { label: string; name?: string }) {
  return (
    <div className={`rounded-xl border px-3 py-2 ${name ? 'border-violet-600/30 bg-violet-600/5' : 'border-border bg-card'}`}>
      <span className="text-xs text-text-muted">Struct {label}</span>
      <p className="text-xs font-medium text-text-primary truncate mt-0.5">{name ?? 'Not loaded'}</p>
    </div>
  );
}

function ScoreCard({ label, value, color, hint }: {
  label: string; value: string;
  color: 'emerald' | 'cyan' | 'violet' | 'amber';
  hint?: string;
}) {
  const colorMap = {
    emerald: 'text-emerald-400',
    cyan:    'text-cyan-400',
    violet:  'text-violet-400',
    amber:   'text-amber-400',
  };
  return (
    <div className="bg-card rounded-xl p-3 border border-border">
      <div className="text-xs text-text-muted">{label}</div>
      <div className={`text-lg font-bold font-mono mt-1 ${colorMap[color]}`}>{value}</div>
      {hint && <div className="text-xs text-text-muted mt-0.5">{hint}</div>}
    </div>
  );
}
