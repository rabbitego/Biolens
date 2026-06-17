import { motion } from 'framer-motion';
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { useBioLensStore } from '../../store';
import PanelHeader from './PanelHeader';

export default function DataPanel() {
  const infoA = useBioLensStore((s) => s.structureAInfo);
  const infoB = useBioLensStore((s) => s.structureBInfo);

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PanelHeader title="Structure Data" subtitle="Metadata & composition" />

      <div className="flex-1 p-3 space-y-4">
        {!infoA && !infoB && (
          <div className="text-center py-12 text-text-muted text-sm">
            Load a structure to view data
          </div>
        )}

        {infoA && <StructureCard info={infoA} label="Structure A" color="violet" />}
        {infoB && <StructureCard info={infoB} label="Structure B" color="cyan" />}
      </div>
    </div>
  );
}

function StructureCard({ info, label, color }: {
  info: import('../../types').StructureInfo;
  label: string;
  color: 'violet' | 'cyan';
}) {
  const accent = color === 'violet' ? '#a78bfa' : '#67e8f9';
  const borderClass = color === 'violet' ? 'border-violet-600/20' : 'border-cyan-600/20';

  const ssData = [
    { name: 'Helix', value: info.secondaryStructure.helixPct, fill: '#a78bfa' },
    { name: 'Sheet', value: info.secondaryStructure.sheetPct, fill: '#22d3ee' },
    { name: 'Loop',  value: info.secondaryStructure.loopPct,  fill: '#5a5a7a' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl border ${borderClass} bg-card p-4 space-y-4`}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-widest text-text-muted">{label}</span>
        <span className="text-xs font-semibold" style={{ color: accent }}>{info.name}</span>
      </div>

      {/* Key stats grid */}
      <div className="grid grid-cols-2 gap-2">
        {[
          { k: 'Chains',   v: info.chainCount },
          { k: 'Residues', v: info.residueCount },
          { k: 'Atoms',    v: info.atomCount },
          { k: 'Res.',     v: info.resolution ? `${info.resolution}Å` : '—' },
        ].map((s) => (
          <div key={s.k} className="bg-surface rounded-xl px-3 py-2">
            <div className="text-xs text-text-muted">{s.k}</div>
            <div className="text-sm font-bold font-mono mt-0.5" style={{ color: accent }}>{s.v}</div>
          </div>
        ))}
      </div>

      {/* Organism */}
      {info.organism && (
        <div className="text-xs text-text-muted italic">{info.organism}</div>
      )}

      {/* Secondary structure donut */}
      <div>
        <span className="text-xs text-text-muted uppercase tracking-wider block mb-2">Secondary Structure</span>
        <div className="flex items-center gap-3">
          <div style={{ width: 80, height: 80 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={ssData} dataKey="value" cx="50%" cy="50%" innerRadius={22} outerRadius={36} strokeWidth={0}>
                  {ssData.map((entry) => <Cell key={entry.name} fill={entry.fill} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1 text-xs">
            {ssData.map((s) => (
              <div key={s.name} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: s.fill }} />
                <span className="text-text-secondary w-8">{s.name}</span>
                <span className="font-mono text-text-primary">{s.value.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AlphaFold pLDDT if available */}
      {info.alphafoldMean && (
        <div className="bg-surface rounded-xl p-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-text-muted">Mean pLDDT</span>
            <span className={`text-sm font-bold font-mono ${info.alphafoldMean > 70 ? 'text-emerald-400' : 'text-amber-400'}`}>
              {info.alphafoldMean.toFixed(1)}
            </span>
          </div>
          <div className="h-1.5 bg-border rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${info.alphafoldMean}%`,
                background: info.alphafoldMean > 70 ? '#34d399' : '#fbbf24',
              }}
            />
          </div>
          <div className="flex justify-between text-xs text-text-muted mt-1">
            <span>Very low</span><span>High</span>
          </div>
        </div>
      )}
    </motion.div>
  );
}
