/**
 * SequenceViewer
 * A collapsible strip below the 3D viewer that renders the amino-acid sequence
 * of Structure A, colour-coded by secondary structure (helix / sheet / loop).
 *
 * v0.3.0 — multi-chain support: instead of one continuous concatenated strip,
 * each chain now gets its own labelled horizontal row. Hover tooltips and SS
 * colouring are preserved per residue, and clicking a residue highlights it in
 * the 3D viewer.
 */
import { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useBioLensStore } from '../../store';
import { highlightResidues, isViewerReady } from '../../utils/viewerControl';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Residue {
  index: number;       // index within its chain
  resnum: number;
  aa: string;          // single-letter
  chain: string;
  ss: 'H' | 'E' | '-'; // helix / sheet / loop
}

interface ChainRow {
  chain: string;
  residues: Residue[];
}

// ── Constants ─────────────────────────────────────────────────────────────────

const SS_COLOR: Record<'H' | 'E' | '-', string> = {
  H: '#a78bfa',   // violet — helix
  E: '#22d3ee',   // cyan   — sheet
  '-': '#3a3a54', // muted  — loop
};

const TICK_INTERVAL = 10;     // residue number every N residues
const RES_WIDTH     = 6;      // px per residue block
const RES_HEIGHT    = 18;
const NUM_ROW_H     = 14;
const ROW_LABEL_W   = 28;     // px reserved on the left of each row for the chain label
const ROW_GAP       = 8;      // px between chain rows

// Same palette ViewerPanel's ChainLegend uses, so the row label dot matches the
// chain colour in the 3D scene.
const CHAIN_COLORS = ['#a78bfa', '#67e8f9', '#34d399', '#fbbf24', '#fb7185', '#818cf8'];

// ── Helpers ───────────────────────────────────────────────────────────────────

const AA_MAP: Record<string, string> = {
  ALA:'A', ARG:'R', ASN:'N', ASP:'D', CYS:'C', GLN:'Q', GLU:'E',
  GLY:'G', HIS:'H', ILE:'I', LEU:'L', LYS:'K', MET:'M', PHE:'F',
  PRO:'P', SER:'S', THR:'T', TRP:'W', TYR:'Y', VAL:'V',
};

/**
 * Parse residues from PDB content, grouped into per-chain rows.
 * Secondary structure is read from HELIX/SHEET records; the residue list comes
 * from Cα atoms (de-duplicated per chain+resnum).
 */
function parseChainRows(content: string): ChainRow[] {
  const helixRanges: Array<[string, number, number]> = [];
  const sheetRanges: Array<[string, number, number]> = [];
  const seen = new Set<string>();
  const byChain = new Map<string, Residue[]>();

  // Parse SS records
  for (const line of content.split('\n')) {
    if (line.startsWith('HELIX')) {
      try {
        const chain = line[19];
        const start = parseInt(line.slice(21, 25).trim());
        const end   = parseInt(line.slice(33, 37).trim());
        helixRanges.push([chain, start, end]);
      } catch { /* skip */ }
    } else if (line.startsWith('SHEET')) {
      try {
        const chain = line[21];
        const start = parseInt(line.slice(22, 26).trim());
        const end   = parseInt(line.slice(33, 37).trim());
        sheetRanges.push([chain, start, end]);
      } catch { /* skip */ }
    }
  }

  // Parse CA atoms, grouping by chain
  for (const line of content.split('\n')) {
    if (!line.startsWith('ATOM')) continue;
    if (line.slice(12, 16).trim() !== 'CA') continue;
    try {
      const chain   = line[21];
      const resnum  = parseInt(line.slice(22, 26).trim());
      const resname = line.slice(17, 20).trim();
      const key     = `${chain}${resnum}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const aa = AA_MAP[resname] ?? 'X';
      let ss: 'H' | 'E' | '-' = '-';
      if (helixRanges.some(([c, s, e]) => c === chain && resnum >= s && resnum <= e)) ss = 'H';
      else if (sheetRanges.some(([c, s, e]) => c === chain && resnum >= s && resnum <= e)) ss = 'E';

      if (!byChain.has(chain)) byChain.set(chain, []);
      const arr = byChain.get(chain)!;
      arr.push({ index: arr.length, resnum, aa, chain, ss });
    } catch { /* skip */ }
  }

  // Stable, alphabetical chain order
  return Array.from(byChain.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([chain, residues]) => ({ chain, residues }));
}

// ── Single chain row ──────────────────────────────────────────────────────────

function ChainStrip({
  row, color, onHover, onLeave, onClick, hovered,
}: {
  row: ChainRow;
  color: string;
  hovered: Residue | null;
  onHover: (r: Residue | null) => void;
  onLeave: () => void;
  onClick: (r: Residue) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !row.residues.length) return;

    const totalW = row.residues.length * RES_WIDTH;
    const totalH = RES_HEIGHT + NUM_ROW_H;
    canvas.width  = Math.max(totalW, canvas.parentElement?.clientWidth ?? 600);
    canvas.height = totalH;

    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Residue blocks
    row.residues.forEach((r) => {
      const x = r.index * RES_WIDTH;
      const isHovered = hovered?.chain === r.chain && hovered?.resnum === r.resnum;
      ctx.fillStyle = isHovered ? '#fff' : SS_COLOR[r.ss];
      ctx.globalAlpha = isHovered ? 1 : 0.85;
      ctx.fillRect(x, 0, RES_WIDTH - 1, RES_HEIGHT);
      ctx.globalAlpha = 1;
    });

    // Residue-number ticks
    ctx.font = '9px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    row.residues.forEach((r) => {
      if (r.resnum % TICK_INTERVAL === 0 || r.index === 0) {
        const x = r.index * RES_WIDTH;
        ctx.fillStyle = '#5a5a7a';
        ctx.fillRect(x, RES_HEIGHT, 1, 4);
        ctx.fillText(String(r.resnum), x, totalH - 2);
      }
    });
  }, [row, hovered]);

  useEffect(() => { draw(); }, [draw]);

  const residueAt = useCallback((e: React.MouseEvent<HTMLCanvasElement>): Residue | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = e.clientX - rect.left + (containerRef.current?.scrollLeft ?? 0);
    const idx = Math.floor(x / RES_WIDTH);
    return row.residues[idx] ?? null;
  }, [row]);

  return (
    <div className="flex items-stretch gap-1.5">
      {/* Chain label */}
      <div
        className="shrink-0 flex flex-col items-center justify-center"
        style={{ width: ROW_LABEL_W }}
        title={`Chain ${row.chain} · ${row.residues.length} residues`}
      >
        <span className="w-2.5 h-2.5 rounded-sm mb-0.5" style={{ background: color }} />
        <span className="text-xs font-mono font-semibold text-text-secondary leading-none">{row.chain}</span>
      </div>

      {/* Scrollable strip */}
      <div
        ref={containerRef}
        className="overflow-x-auto overflow-y-hidden flex-1"
        style={{ height: RES_HEIGHT + NUM_ROW_H }}
      >
        <canvas
          ref={canvasRef}
          style={{ display: 'block', height: RES_HEIGHT + NUM_ROW_H, cursor: 'pointer' }}
          onMouseMove={(e) => onHover(residueAt(e))}
          onMouseLeave={onLeave}
          onClick={(e) => { const r = residueAt(e); if (r) onClick(r); }}
        />
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function SequenceViewer() {
  const structureA = useBioLensStore((s) => s.structureA);
  const [expanded, setExpanded] = useState(true);
  const [rows, setRows] = useState<ChainRow[]>([]);
  const [hovered, setHovered] = useState<Residue | null>(null);

  // Parse residues when structure changes
  useEffect(() => {
    if (!structureA?.content) { setRows([]); return; }
    setRows(parseChainRows(structureA.content));
  }, [structureA?.content]);

  const totalResidues = useMemo(
    () => rows.reduce((n, r) => n + r.residues.length, 0),
    [rows],
  );

  // Click a residue → highlight it in the 3D viewer (best-effort).
  const handleResidueClick = useCallback((r: Residue) => {
    if (!isViewerReady()) return;
    highlightResidues([{ chain: r.chain, resnum: r.resnum }], { focus: true });
  }, []);

  // Total height of the expanded panel (one block per chain row + gaps).
  const stripHeight = rows.length
    ? rows.length * (RES_HEIGHT + NUM_ROW_H) + (rows.length - 1) * ROW_GAP + 12
    : 0;

  if (!structureA) return null;

  return (
    <div className="border-t border-border bg-surface shrink-0">
      {/* Toggle row */}
      <div
        className="flex items-center justify-between px-3 py-1 cursor-pointer select-none hover:bg-muted/30 transition-colors"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-text-muted uppercase tracking-widest">Sequence</span>
          {totalResidues > 0 && (
            <span className="text-xs text-text-muted">
              {rows.length} chain{rows.length === 1 ? '' : 's'} · {totalResidues} residues
            </span>
          )}
          {/* Legend */}
          {expanded && (
            <div className="flex items-center gap-3 ml-2">
              {([['H', 'Helix'], ['E', 'Sheet'], ['-', 'Loop']] as const).map(([ss, lbl]) => (
                <div key={ss} className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: SS_COLOR[ss] }} />
                  <span className="text-xs text-text-muted">{lbl}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {hovered && (
            <span className="text-xs font-mono text-violet-300">
              {hovered.chain}:{hovered.aa}{hovered.resnum}
            </span>
          )}
          {expanded ? <ChevronDown size={12} className="text-text-muted" /> : <ChevronUp size={12} className="text-text-muted" />}
        </div>
      </div>

      {/* Per-chain strips */}
      <AnimatePresence>
        {expanded && rows.length > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: stripHeight, opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div
              className="px-3 pb-2 pt-1 space-y-2 overflow-y-auto"
              style={{ maxHeight: 4 * (RES_HEIGHT + NUM_ROW_H + ROW_GAP) + 12 }}
            >
              {rows.map((row, i) => (
                <ChainStrip
                  key={row.chain}
                  row={row}
                  color={CHAIN_COLORS[i % CHAIN_COLORS.length]}
                  hovered={hovered}
                  onHover={setHovered}
                  onLeave={() => setHovered(null)}
                  onClick={handleResidueClick}
                />
              ))}
            </div>
          </motion.div>
        )}
        {expanded && rows.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="px-3 pb-2 text-xs text-text-muted italic"
          >
            No Cα atoms parsed — check structure format
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
