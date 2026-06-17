import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UploadCloud } from 'lucide-react';
import { useBioLensStore } from '../../store';
import { parseStructure } from '../../utils/api';
import ViewerToolbar from './ViewerToolbar';
import ViewerOverlay from './ViewerOverlay';
import SequenceViewer from './SequenceViewer';
import { registerViewerPlugin, unregisterViewerPlugin } from '../../utils/viewerControl';
import toast from 'react-hot-toast';

const STRUCT_EXTS = ['pdb', 'cif', 'mmcif', 'ent', 'pdbqt'];

export default function ViewerPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const pluginRef = useRef<any>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeTool, setActiveTool] = useState<'rotate' | 'zoom' | 'pan'>('rotate');
  const [dragOver, setDragOver] = useState(false);
  const dragCounter = useRef(0);

  const structureA = useBioLensStore((s) => s.structureA);
  const structureB = useBioLensStore((s) => s.structureB);
  const viewerSettings = useBioLensStore((s) => s.viewerSettings);
  const setStructureA = useBioLensStore((s) => s.setStructureA);
  const setStructureB = useBioLensStore((s) => s.setStructureB);
  const setStructureAInfo = useBioLensStore((s) => s.setStructureAInfo);
  const setStructureBInfo = useBioLensStore((s) => s.setStructureBInfo);
  const setIsLoadingA = useBioLensStore((s) => s.setIsLoadingA);
  const setIsLoadingB = useBioLensStore((s) => s.setIsLoadingB);
  const addRecentFile = useBioLensStore((s) => s.addRecentFile);

  // Initialize Mol*
  useEffect(() => {
    if (!containerRef.current) return;
    let destroyed = false;

    const init = async () => {
      try {
        const { PluginContext } = await import('molstar/lib/mol-plugin/context');
        const { DefaultPluginSpec } = await import('molstar/lib/mol-plugin/spec');

        if (destroyed || !containerRef.current) return;

        const container = containerRef.current;
        const canvas = document.createElement('canvas');
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        container.appendChild(canvas);

        const plugin = new PluginContext(DefaultPluginSpec());
        await plugin.init();

        if (destroyed) { plugin.dispose(); return; }

        const ok = plugin.initViewer(canvas, container);
        if (!ok) { console.warn('Mol* canvas init failed'); return; }

        pluginRef.current = plugin;
        registerViewerPlugin(plugin);

        // Load any structures that were already in state before Mol* finished init.
        const { structureA: sA, structureB: sB } = useBioLensStore.getState();
        if (sA) loadStructureInViewer(plugin, sA.content, sA.name, 'A');
        if (sB) loadStructureInViewer(plugin, sB.content, sB.name, 'B');
      } catch (err) {
        console.warn('Mol* init error:', err);
      }
    };

    init();
    return () => {
      destroyed = true;
      unregisterViewerPlugin();
      if (pluginRef.current) {
        pluginRef.current.dispose?.();
        pluginRef.current = null;
      }
    };
  }, []);

  // Load structure A when it changes
  useEffect(() => {
    if (!pluginRef.current || !structureA) return;
    loadStructureInViewer(pluginRef.current, structureA.content, structureA.name, 'A');
  }, [structureA]);

  // Load structure B when it changes
  useEffect(() => {
    if (!pluginRef.current || !structureB) return;
    loadStructureInViewer(pluginRef.current, structureB.content, structureB.name, 'B');
  }, [structureB]);

  const handleReset = useCallback(() => {
    pluginRef.current?.canvas3d?.resetCamera();
  }, []);

  // ── Screenshot ────────────────────────────────────────────────────────────
  const handleScreenshot = useCallback(() => {
    const plugin = pluginRef.current;
    try {
      // Mol* renders to a WebGL canvas nested inside the mount point
      const canvas: HTMLCanvasElement | null | undefined =
        plugin?.canvas3d?.webgl?.gl?.canvas ?? containerRef.current?.querySelector('canvas');

      if (!canvas) {
        toast.error('Nothing to capture — load a structure first');
        return;
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      link.href = dataUrl;
      link.download = `biolens-${structureA?.name?.replace(/\.[^.]+$/, '') ?? 'view'}-${stamp}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Screenshot saved');
    } catch (e) {
      console.error('Screenshot failed:', e);
      toast.error('Screenshot failed — try again after the model finishes rendering');
    }
  }, [structureA]);

  // ── Drag & drop ──────────────────────────────────────────────────────────
  const loadDroppedFile = useCallback(async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!STRUCT_EXTS.includes(ext)) {
      toast.error(`Unsupported format: .${ext} (expected .pdb, .cif, .mmcif, .ent, .pdbqt)`);
      return;
    }

    // Prefer the empty slot; if both are full, overwrite A
    const slot: 'A' | 'B' = !structureA ? 'A' : !structureB ? 'B' : 'A';
    const setFlag = slot === 'A' ? setIsLoadingA : setIsLoadingB;
    setFlag(true);

    try {
      const content = await file.text();
      const record = {
        id: `${slot}-${Date.now()}`,
        name: file.name,
        path: file.name,
        format: (ext === 'cif' || ext === 'mmcif' ? 'mmcif' : 'pdb') as 'pdb' | 'mmcif',
        content,
        loadedAt: Date.now(),
      };

      if (slot === 'A') setStructureA(record);
      else setStructureB(record);

      const info = await parseStructure(content, file.name);
      if (slot === 'A') setStructureAInfo(info);
      else setStructureBInfo(info);

      addRecentFile({ path: file.name, name: file.name, loadedAt: Date.now() });
      toast.success(`Loaded ${file.name} into Slot ${slot}`);
    } catch (err) {
      console.error(err);
      toast.error(`Failed to parse ${file.name}`);
    } finally {
      setFlag(false);
    }
  }, [structureA, structureB, setStructureA, setStructureB,
      setStructureAInfo, setStructureBInfo, setIsLoadingA, setIsLoadingB, addRecentFile]);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current += 1;
    if (e.dataTransfer.types.includes('Files')) setDragOver(true);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setDragOver(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current = 0;
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadDroppedFile(file);
  }, [loadDroppedFile]);

  const nextSlot: 'A' | 'B' = !structureA ? 'A' : !structureB ? 'B' : 'A';

  return (
    <div
      className="flex flex-col h-full bg-void relative"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Toolbar */}
      <ViewerToolbar
        activeTool={activeTool}
        onToolChange={setActiveTool}
        onReset={handleReset}
        onScreenshot={handleScreenshot}
      />

      {/* Viewer container */}
      <div className="flex-1 relative overflow-hidden">
        {/* Background ambient */}
        <div className="absolute inset-0 bg-gradient-radial from-violet-900/5 via-transparent to-transparent pointer-events-none z-0" />

        {/* Mol* mounts here */}
        <div ref={containerRef} className="absolute inset-0 z-10" id="mol-viewer" />

        {/* Placeholder when no structure */}
        <AnimatePresence>
          {!structureA && !structureB && !dragOver && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none"
            >
              <div className="text-center space-y-4 max-w-xs">
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                  className="text-8xl opacity-10"
                >
                  🧬
                </motion.div>
                <div>
                  <p className="text-text-muted text-sm font-medium">No structure loaded</p>
                  <p className="text-text-muted text-xs mt-1">Load a PDB or mmCIF file from the sidebar</p>
                </div>
                <div className="flex flex-col gap-1 text-xs text-text-muted/60">
                  <span>Supported: .pdb · .cif · .mmcif · .ent</span>
                  <span>Drag &amp; drop files anywhere here to load</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Overlay info */}
        <ViewerOverlay />

        {/* Axis cube */}
        <div className="absolute top-3 right-3 z-30 pointer-events-none">
          <AxisCube />
        </div>
      </div>

      {/* Chain legend */}
      <ChainLegend />

      {/* Sequence strip */}
      <SequenceViewer />

      {/* Drag & drop overlay */}
      <AnimatePresence>
        {dragOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-void/80 backdrop-blur-sm pointer-events-none"
          >
            <div className="border-2 border-dashed border-violet-500/60 rounded-2xl px-10 py-8 flex flex-col items-center gap-3 bg-violet-600/10">
              <UploadCloud size={36} className="text-violet-400" />
              <p className="text-sm font-medium text-text-primary">
                Drop to load into Slot {nextSlot}
              </p>
              <p className="text-xs text-text-muted">.pdb · .cif · .mmcif · .ent · .pdbqt</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

async function loadStructureInViewer(plugin: any, content: string, name: string, slot: 'A' | 'B') {
  try {
    const data = await plugin.builders.data.rawData({ data: content, label: name });
    const trajectory = await plugin.builders.structure.parseTrajectory(data, 'pdb');
    await plugin.builders.structure.hierarchy.applyPreset(trajectory, 'default');
  } catch (e) {
    console.error('Failed to load structure in viewer:', e);
  }
}

function AxisCube() {
  return (
    <div className="w-12 h-12 relative opacity-60">
      <svg viewBox="0 0 48 48" className="w-full h-full">
        <g transform="translate(24,24)">
          {/* Simplified axis cube */}
          <line x1="0" y1="0" x2="14" y2="-6" stroke="#ef4444" strokeWidth="2" />
          <text x="16" y="-5" fill="#ef4444" fontSize="7" fontWeight="bold">X</text>
          <line x1="0" y1="0" x2="0" y2="-16" stroke="#22c55e" strokeWidth="2" />
          <text x="-4" y="-18" fill="#22c55e" fontSize="7" fontWeight="bold">Y</text>
          <line x1="0" y1="0" x2="-12" y2="-6" stroke="#3b82f6" strokeWidth="2" />
          <text x="-20" y="-5" fill="#3b82f6" fontSize="7" fontWeight="bold">Z</text>
        </g>
      </svg>
    </div>
  );
}

function ChainLegend() {
  const infoA = useBioLensStore((s) => s.structureAInfo);
  const infoB = useBioLensStore((s) => s.structureBInfo);
  if (!infoA && !infoB) return null;

  const chainColors = ['#a78bfa', '#67e8f9', '#34d399', '#fbbf24', '#fb7185', '#818cf8'];

  return (
    <div className="absolute bottom-4 left-4 z-30 glass rounded-xl p-3 text-xs space-y-1 max-w-xs">
      <span className="text-text-muted text-xs uppercase tracking-wider block mb-1">Chains</span>
      {infoA?.chains.slice(0, 4).map((ch, i) => (
        <div key={`A-${ch.id}`} className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm" style={{ background: chainColors[i % chainColors.length] }} />
          <span className="text-text-secondary">{ch.name || ch.id}</span>
          <span className="text-text-muted">{ch.residueCount} res</span>
        </div>
      ))}
    </div>
  );
}
