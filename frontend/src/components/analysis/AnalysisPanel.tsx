import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useBioLensStore } from '../../store';
import { analyzeInterface } from '../../utils/api';
import PanelHeader from '../panels/PanelHeader';
import toast from 'react-hot-toast';

export default function AnalysisPanel() {
  const { structureA, interfaceAnalysis, setInterfaceAnalysis } = useBioLensStore();
  const [loading, setLoading] = useState(false);
  const [chainA, setChainA] = useState('A');
  const [chainB, setChainB] = useState('B');

  const handleAnalyze = async () => {
    if (!structureA) return toast.error('Load Structure A first');
    setLoading(true);
    try {
      const result = await analyzeInterface(structureA.content, chainA, chainB);
      setInterfaceAnalysis(result);
      toast.success('Interface analysis complete');
    } catch {
      toast.error('Interface analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const bsaData = interfaceAnalysis?.interfaceResidues
    .slice(0, 15)
    .map((r) => ({ name: `${r.resname}${r.resnum}`, bsa: r.bsa, type: r.type })) ?? [];

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PanelHeader title="Interface Analysis" subtitle="BSA · H-bonds · Salt bridges" />

      <div className="p-3 space-y-4">
        {/* Chain selectors */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-text-muted block mb-1">Chain A</label>
            <input value={chainA} onChange={(e) => setChainA(e.target.value.toUpperCase())}
              className="w-full bg-card border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary outline-none focus:border-violet-500" />
          </div>
          <div>
            <label className="text-xs text-text-muted block mb-1">Chain B</label>
            <input value={chainB} onChange={(e) => setChainB(e.target.value.toUpperCase())}
              className="w-full bg-card border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary outline-none focus:border-violet-500" />
          </div>
        </div>

        <button
          onClick={handleAnalyze}
          disabled={loading || !structureA}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? <><Loader2 size={15} className="animate-spin" /> Analyzing…</> : <><Play size={15} /> Analyze Interface</>}
        </button>

        <AnimatePresence>
          {interfaceAnalysis && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              {/* Summary cards */}
              <div className="grid grid-cols-2 gap-2">
                <StatCard label="Buried SA" value={`${interfaceAnalysis.buriedSurfaceArea.toFixed(0)} Å²`} color="violet" />
                <StatCard label="Interface Res." value={interfaceAnalysis.interfaceResidues.length} color="cyan" />
                <StatCard label="H-bonds" value={interfaceAnalysis.hbonds.length} color="emerald" />
                <StatCard label="Salt Bridges" value={interfaceAnalysis.saltBridges.length} color="amber" />
              </div>

              {/* Interface residue types */}
              <div className="bg-card rounded-2xl p-3">
                <span className="text-xs text-text-muted uppercase tracking-wider block mb-2">Residue Types</span>
                <div className="flex gap-3 text-xs mb-3">
                  {[
                    { t: 'core',    c: '#a78bfa', n: interfaceAnalysis.coreResidues.length },
                    { t: 'rim',     c: '#22d3ee', n: interfaceAnalysis.rimResidues.length },
                    { t: 'support', c: '#34d399', n: interfaceAnalysis.supportResidues.length },
                  ].map((x) => (
                    <div key={x.t} className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm" style={{ background: x.c }} />
                      <span className="text-text-secondary capitalize">{x.t}</span>
                      <span className="font-mono text-text-primary">{x.n}</span>
                    </div>
                  ))}
                </div>

                {/* BSA bar chart */}
                {bsaData.length > 0 && (
                  <div style={{ height: 120 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={bsaData} barSize={8} layout="vertical">
                        <XAxis type="number" tick={{ fontSize: 9, fill: '#5a5a7a' }} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: '#9898b8' }} axisLine={false} tickLine={false} width={45} />
                        <Tooltip
                          contentStyle={{ background: '#161625', border: '1px solid #1e1e32', borderRadius: 8, fontSize: 11 }}
                          formatter={(v: number) => [`${v.toFixed(1)} Å²`, 'BSA']}
                        />
                        <Bar dataKey="bsa" radius={[0, 4, 4, 0]}>
                          {bsaData.map((d, i) => (
                            <Cell key={i} fill={d.type === 'core' ? '#a78bfa' : d.type === 'rim' ? '#22d3ee' : '#34d399'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* H-bonds list */}
              {interfaceAnalysis.hbonds.length > 0 && (
                <div className="bg-card rounded-2xl p-3">
                  <span className="text-xs text-text-muted uppercase tracking-wider block mb-2">Hydrogen Bonds</span>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {interfaceAnalysis.hbonds.map((hb, i) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span className="text-text-secondary font-mono">{hb.donor}</span>
                        <span className="text-text-muted">→</span>
                        <span className="text-text-secondary font-mono">{hb.acceptor}</span>
                        <span className="text-cyan-400 font-mono">{hb.distance.toFixed(2)}Å</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string | number; color: string }) {
  const colorMap: Record<string, string> = { violet: 'text-violet-400', cyan: 'text-cyan-400', emerald: 'text-emerald-400', amber: 'text-amber-400' };
  return (
    <div className="bg-card rounded-xl p-3 border border-border">
      <div className="text-xs text-text-muted">{label}</div>
      <div className={`text-base font-bold font-mono mt-1 ${colorMap[color] ?? 'text-text-primary'}`}>{value}</div>
    </div>
  );
}
