import { useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, Download, Image, FileJson, Loader2 } from 'lucide-react';
import { useBioLensStore } from '../../store';
import { generateReport } from '../../utils/api';
import PanelHeader from '../panels/PanelHeader';
import toast from 'react-hot-toast';

const REPORT_TYPES = [
  { id: 'full', label: 'Full Analysis Report', desc: 'Structure, alignment, interface, pockets', icon: <FileText size={16} />, ext: 'pdf' },
  { id: 'alignment', label: 'Alignment Report', desc: 'TM-score, RMSD, residue correspondence', icon: <FileText size={16} />, ext: 'pdf' },
  { id: 'interface', label: 'Interface Report', desc: 'BSA, H-bonds, salt bridges', icon: <FileText size={16} />, ext: 'pdf' },
  { id: 'screenshot', label: 'Viewer Screenshot', desc: 'High-res PNG of current view', icon: <Image size={16} />, ext: 'png' },
  { id: 'json', label: 'Raw Data Export', desc: 'All analysis results as JSON', icon: <FileJson size={16} />, ext: 'json' },
];

export default function ReportsPanel() {
  const [generating, setGenerating] = useState<string | null>(null);
  const { structureAInfo, structureBInfo, alignmentResult, interfaceAnalysis, pockets } = useBioLensStore();

  const handleGenerate = async (type: string, ext: string) => {
    setGenerating(type);
    try {
      if (type === 'json') {
        const data = { structureA: structureAInfo, structureB: structureBInfo, alignment: alignmentResult, interface: interfaceAnalysis, pockets };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        downloadBlob(blob, `biolens-report-${Date.now()}.json`);
        toast.success('JSON exported');
      } else {
        const blob = await generateReport({ type, structureA: structureAInfo, structureB: structureBInfo, alignment: alignmentResult, interface: interfaceAnalysis, pockets });
        downloadBlob(blob, `biolens-${type}-${Date.now()}.${ext}`);
        toast.success('Report generated');
      }
    } catch {
      toast.error('Report generation failed');
    } finally {
      setGenerating(null);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <PanelHeader title="Reports & Export" subtitle="Publication-ready outputs" />

      <div className="p-3 space-y-3">
        {/* Analysis summary */}
        <div className="bg-card rounded-2xl border border-border p-3 space-y-2">
          <span className="text-xs text-text-muted uppercase tracking-wider block">Analysis Status</span>
          {[
            { label: 'Structure A', ok: !!structureAInfo },
            { label: 'Structure B', ok: !!structureBInfo },
            { label: 'Alignment',   ok: !!alignmentResult },
            { label: 'Interface',   ok: !!interfaceAnalysis },
            { label: 'Pockets',     ok: pockets.length > 0 },
          ].map((s) => (
            <div key={s.label} className="flex items-center justify-between text-xs">
              <span className="text-text-secondary">{s.label}</span>
              <span className={s.ok ? 'text-emerald-400' : 'text-text-muted'}>{s.ok ? '✓ Ready' : '— Missing'}</span>
            </div>
          ))}
        </div>

        {/* Report buttons */}
        {REPORT_TYPES.map((rt) => (
          <motion.button
            key={rt.id}
            onClick={() => handleGenerate(rt.id, rt.ext)}
            disabled={!!generating}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            className="w-full flex items-center gap-3 bg-card hover:bg-muted border border-border hover:border-violet-600/30 rounded-2xl p-3 transition-all disabled:opacity-50 text-left"
          >
            <span className="text-violet-400 shrink-0">{rt.icon}</span>
            <div className="flex-1">
              <div className="text-xs font-semibold text-text-primary">{rt.label}</div>
              <div className="text-xs text-text-muted">{rt.desc}</div>
            </div>
            {generating === rt.id
              ? <Loader2 size={14} className="animate-spin text-violet-400 shrink-0" />
              : <Download size={13} className="text-text-muted shrink-0" />}
          </motion.button>
        ))}

        {/* Publication tips */}
        <div className="bg-surface rounded-2xl p-3 text-xs text-text-muted space-y-1 border border-border">
          <p className="font-medium text-text-secondary">Publication tips</p>
          <p>• Use 300 DPI PNG for journal figures</p>
          <p>• Include TM-score ≥ 0.5 threshold note</p>
          <p>• Cite Mol* viewer in methods section</p>
        </div>
      </div>
    </div>
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
