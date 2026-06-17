import { useCallback, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FolderOpen, Layers, GitCompare, Activity,
  Zap, Syringe, FileText, BrainCircuit, Clock,
  Upload, ChevronRight, Globe, CloudDownload,
} from 'lucide-react';
import { useBioLensStore } from '../../store';
import { parseStructure, fetchFromPDB, fetchFromAlphaFold } from '../../utils/api';
import FetchPanel from './FetchPanel';
import toast from 'react-hot-toast';
import type { PanelId } from '../../types';

const NAV_ITEMS: { id: PanelId; label: string; icon: React.ReactNode }[] = [
  { id: 'viewer',    label: 'Viewer',        icon: <Layers size={16} /> },
  { id: 'alignment', label: 'Alignment',     icon: <GitCompare size={16} /> },
  { id: 'analysis',  label: 'Interface',     icon: <Activity size={16} /> },
  { id: 'mutation',  label: 'Mutations',     icon: <Syringe size={16} /> },
  { id: 'pocket',    label: 'Pockets',       icon: <Zap size={16} /> },
  { id: 'reports',   label: 'Reports',       icon: <FileText size={16} /> },
  { id: 'ai',        label: 'AI / DL',       icon: <BrainCircuit size={16} /> },
];

const STRUCT_EXTS = ['pdb', 'cif', 'mmcif', 'ent', 'pdbqt'];

export default function Sidebar() {
  const {
    structureA, structureB, structureAInfo, structureBInfo,
    setStructureA, setStructureB, setStructureAInfo, setStructureBInfo,
    isLoadingA, isLoadingB, setIsLoadingA, setIsLoadingB,
    activePanel, setActivePanel, recentFiles, addRecentFile,
  } = useBioLensStore();

  const [fetchOpen, setFetchOpen] = useState(false);
  const isElectron = !!window.electronAPI;

  // ── Web-mode file input refs ─────────────────────────────────────────────
  const inputARef = useRef<HTMLInputElement>(null);
  const inputBRef = useRef<HTMLInputElement>(null);

  // ── Read a File object into our store ────────────────────────────────────
  const loadFileObject = useCallback(async (file: File, slot: 'A' | 'B') => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!STRUCT_EXTS.includes(ext)) {
      toast.error(`Unsupported format: .${ext}`);
      return;
    }
    const setLoadFlag = slot === 'A' ? setIsLoadingA : setIsLoadingB;
    setLoadFlag(true);
    try {
      const content = await file.text();
      const record = {
        id: `${slot}-${Date.now()}`,
        name: file.name,
        path: file.name,
        format: ext === 'cif' || ext === 'mmcif' ? 'mmcif' as const : 'pdb' as const,
        content,
        loadedAt: Date.now(),
      };
      if (slot === 'A') setStructureA(record);
      else setStructureB(record);

      const info = await parseStructure(content, file.name);
      if (slot === 'A') setStructureAInfo(info);
      else setStructureBInfo(info);
      addRecentFile({ path: file.name, name: file.name, loadedAt: Date.now() });
      toast.success(`Loaded ${file.name}`);
    } catch {
      toast.error(`Failed to parse ${file.name}`);
    } finally {
      setLoadFlag(false);
    }
  }, [setStructureA, setStructureB, setStructureAInfo, setStructureBInfo,
      setIsLoadingA, setIsLoadingB, addRecentFile]);

  // ── Electron file dialog ─────────────────────────────────────────────────
  const loadViaElectron = useCallback(async (slot: 'A' | 'B') => {
    const files = await window.electronAPI!.openFile([
      { name: 'Structure Files', extensions: STRUCT_EXTS },
    ]);
    if (!files?.length) return;
    const f = files[0];
    const setLoadFlag = slot === 'A' ? setIsLoadingA : setIsLoadingB;
    setLoadFlag(true);
    try {
      const record = {
        id: `${slot}-${Date.now()}`,
        name: f.name,
        path: f.path,
        format: f.name.endsWith('.cif') || f.name.endsWith('.mmcif') ? 'mmcif' as const : 'pdb' as const,
        content: f.content,
        loadedAt: Date.now(),
      };
      if (slot === 'A') setStructureA(record);
      else setStructureB(record);
      const info = await parseStructure(f.content, f.name);
      if (slot === 'A') setStructureAInfo(info);
      else setStructureBInfo(info);
      addRecentFile({ path: f.path, name: f.name, loadedAt: Date.now() });
      toast.success(`Loaded ${f.name}`);
    } catch {
      toast.error(`Failed to parse ${f.name}`);
    } finally {
      setLoadFlag(false);
    }
  }, [setStructureA, setStructureB, setStructureAInfo, setStructureBInfo,
      setIsLoadingA, setIsLoadingB, addRecentFile]);

  // ── Web input handler ─────────────────────────────────────────────────────
  const handleWebInput = useCallback((e: React.ChangeEvent<HTMLInputElement>, slot: 'A' | 'B') => {
    const file = e.target.files?.[0];
    if (file) loadFileObject(file, slot);
    e.target.value = '';
  }, [loadFileObject]);

  const triggerLoad = useCallback((slot: 'A' | 'B') => {
    if (isElectron) loadViaElectron(slot);
    else (slot === 'A' ? inputARef : inputBRef).current?.click();
  }, [isElectron, loadViaElectron]);

  // ── Reload a recent file ───────────────────────────────────────────────────
  // Recent entries store a `path` that is either:
  //   • a local Electron filesystem path  → re-read via electronAPI.readFile
  //   • `remote://{source}/{id}`          → re-fetch from RCSB / AlphaFold
  //   • a bare filename (web-mode local)  → cannot be reloaded (no file handle)
  const reloadRecent = useCallback(async (recent: { path: string; name: string }) => {
    const slot: 'A' | 'B' = !structureA ? 'A' : !structureB ? 'B' : 'A';
    const setLoadFlag = slot === 'A' ? setIsLoadingA : setIsLoadingB;

    // Remote structures (RCSB / AlphaFold)
    if (recent.path.startsWith('remote://')) {
      // remote://{source}/{id}
      const rest = recent.path.slice('remote://'.length);
      const [src, id] = rest.split('/');
      if (!id) { toast.error('Malformed remote entry'); return; }
      setLoadFlag(true);
      try {
        const result = src === 'alphafold'
          ? await fetchFromAlphaFold(id)
          : await fetchFromPDB(id);
        const file = {
          id: `${slot}-${Date.now()}`,
          name: result.filename,
          path: `remote://${result.source}/${result.pdb_id}`,
          format: result.filename.endsWith('.cif') ? 'mmcif' as const : 'pdb' as const,
          content: result.content,
          loadedAt: Date.now(),
        };
        if (slot === 'A') setStructureA(file); else setStructureB(file);
        const info = await parseStructure(result.content, result.filename);
        if (result.organism) info.organism = result.organism;
        if (result.resolution && !info.resolution) info.resolution = result.resolution;
        if (slot === 'A') setStructureAInfo(info); else setStructureBInfo(info);
        addRecentFile({ path: file.path, name: file.name, loadedAt: Date.now() });
        toast.success(`Reloaded ${result.filename} into Slot ${slot}`);
        if (result.note) toast(result.note, { icon: 'ℹ️', duration: 6000 });
      } catch (err: any) {
        toast.error(err?.response?.data?.detail ?? `Failed to reload ${recent.name}`);
      } finally {
        setLoadFlag(false);
      }
      return;
    }

    // Local files — only possible in Electron (web mode has no path handle).
    if (!isElectron) {
      toast.error('Re-open this file manually (browser mode can\'t reload by path)');
      return;
    }
    // A bare filename with no path separators isn't a real filesystem path.
    const looksLikePath = recent.path.includes('/') || recent.path.includes('\\') || /^[A-Za-z]:/.test(recent.path);
    if (!looksLikePath) {
      toast.error('Original file location unknown — please re-open it');
      return;
    }

    setLoadFlag(true);
    try {
      const content = await window.electronAPI!.readFile(recent.path);
      if (content == null) { toast.error(`Couldn't read ${recent.name}`); return; }
      const ext = recent.name.split('.').pop()?.toLowerCase() ?? 'pdb';
      const file = {
        id: `${slot}-${Date.now()}`,
        name: recent.name,
        path: recent.path,
        format: (ext === 'cif' || ext === 'mmcif' ? 'mmcif' : 'pdb') as 'pdb' | 'mmcif',
        content,
        loadedAt: Date.now(),
      };
      if (slot === 'A') setStructureA(file); else setStructureB(file);
      const info = await parseStructure(content, recent.name);
      if (slot === 'A') setStructureAInfo(info); else setStructureBInfo(info);
      addRecentFile({ path: recent.path, name: recent.name, loadedAt: Date.now() });
      toast.success(`Reloaded ${recent.name} into Slot ${slot}`);
    } catch {
      toast.error(`Failed to reload ${recent.name} (file may have moved)`);
    } finally {
      setLoadFlag(false);
    }
  }, [structureA, structureB, isElectron, setStructureA, setStructureB,
      setStructureAInfo, setStructureBInfo, setIsLoadingA, setIsLoadingB, addRecentFile]);

  return (
    <div className="flex flex-col h-full bg-panel border-r border-border overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <span className="text-xs font-semibold text-text-muted uppercase tracking-widest">Structures</span>
        <button
          onClick={() => setFetchOpen((v) => !v)}
          title="Fetch from database"
          className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-all ${
            fetchOpen
              ? 'bg-violet-600/20 text-violet-300'
              : 'text-text-muted hover:text-violet-400 hover:bg-violet-600/10'
          }`}
        >
          <CloudDownload size={12} />
          Fetch
        </button>
      </div>

      {/* Fetch panel (inline, collapsible) */}
      <AnimatePresence>
        {fetchOpen && (
          <div className="pt-2">
            <FetchPanel onClose={() => setFetchOpen(false)} />
          </div>
        )}
      </AnimatePresence>

      {/* Hidden web file inputs */}
      <input ref={inputARef} type="file" accept=".pdb,.cif,.mmcif,.ent,.pdbqt" className="hidden"
        onChange={(e) => handleWebInput(e, 'A')} />
      <input ref={inputBRef} type="file" accept=".pdb,.cif,.mmcif,.ent,.pdbqt" className="hidden"
        onChange={(e) => handleWebInput(e, 'B')} />

      {/* Structure slots */}
      <div className="p-3 space-y-2 border-b border-border">
        <StructureSlot
          label="Structure A"
          color="violet"
          info={structureAInfo}
          isLoading={isLoadingA}
          onLoad={() => triggerLoad('A')}
          name={structureA?.name}
          isElectron={isElectron}
        />
        <StructureSlot
          label="Structure B"
          color="cyan"
          info={structureBInfo}
          isLoading={isLoadingB}
          onLoad={() => triggerLoad('B')}
          name={structureB?.name}
          isElectron={isElectron}
        />
      </div>

      {/* Navigation */}
      <div className="p-2 border-b border-border">
        <span className="text-xs text-text-muted px-2 py-1 block uppercase tracking-widest">Analysis</span>
        {NAV_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={activePanel === item.id}
            onClick={() => setActivePanel(item.id)}
          />
        ))}
      </div>

      {/* Recent files */}
      <div className="flex-1 overflow-y-auto p-2">
        <span className="text-xs text-text-muted px-2 py-1 flex items-center gap-1 uppercase tracking-widest">
          <Clock size={10} /> Recent
        </span>
        {recentFiles.length === 0 && (
          <p className="text-xs text-text-muted px-2 py-2 italic">No recent files</p>
        )}
        {recentFiles.slice(0, 8).map((f) => {
          const isRemote = f.path.startsWith('remote://');
          const isAlphaFold = f.path.startsWith('remote://alphafold');
          return (
            <button
              key={f.path}
              onClick={() => reloadRecent(f)}
              title={isRemote ? `Re-fetch ${f.name}` : `Reload ${f.name}`}
              className="w-full flex items-center gap-1.5 text-left px-2 py-1.5 rounded-lg text-xs text-text-secondary hover:bg-muted hover:text-text-primary transition-colors group"
            >
              {isRemote
                ? <CloudDownload size={11} className={`shrink-0 ${isAlphaFold ? 'text-cyan-400' : 'text-violet-400'}`} />
                : <FolderOpen size={11} className="shrink-0 text-text-muted" />}
              <span className="truncate flex-1">{f.name}</span>
              <ChevronRight size={11} className="shrink-0 opacity-0 group-hover:opacity-60 transition-opacity" />
            </button>
          );
        })}
      </div>

      {/* Web-mode hint */}
      {!isElectron && (
        <div className="px-3 py-2 border-t border-border">
          <div className="flex items-center gap-1.5 text-xs text-text-muted">
            <Globe size={10} className="shrink-0" />
            <span>Browser mode — file access via input only</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── StructureSlot ─────────────────────────────────────────────────────────────

function StructureSlot({
  label, color, info, isLoading, onLoad, name, isElectron,
}: {
  label: string; color: 'violet' | 'cyan';
  info: import('../../types').StructureInfo | null;
  isLoading: boolean; onLoad: () => void; name?: string;
  isElectron: boolean;
}) {
  const dot         = color === 'violet' ? 'bg-violet-400' : 'bg-cyan-400';
  const border      = color === 'violet' ? 'border-violet-600/30 hover:border-violet-500/50' : 'border-cyan-600/30 hover:border-cyan-500/50';
  const textAccent  = color === 'violet' ? 'text-violet-400' : 'text-cyan-400';
  const loadLabel   = isElectron ? 'Load' : 'Open';

  return (
    <div className={`rounded-xl border ${border} bg-card p-3 transition-colors`}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${info ? dot : 'bg-muted'}`} />
          <span className="text-xs font-semibold text-text-primary">{label}</span>
        </div>
        <button
          onClick={onLoad}
          className={`flex items-center gap-1 text-xs ${textAccent} hover:opacity-80 transition-opacity`}
        >
          {isElectron ? <FolderOpen size={11} /> : <Upload size={11} />}
          {loadLabel}
        </button>
      </div>

      {isLoading && (
        <div className="h-1 rounded-full bg-border overflow-hidden">
          <motion.div
            className={`h-full ${color === 'violet' ? 'bg-violet-500' : 'bg-cyan-500'} rounded-full`}
            animate={{ x: ['-100%', '200%'] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
          />
        </div>
      )}

      {info && !isLoading && (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-1"
          >
            <p className={`text-xs font-medium ${textAccent} truncate`}>{name}</p>
            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
              <Stat label="Chains"  value={info.chainCount} />
              <Stat label="Residues" value={info.residueCount} />
              <Stat label="Atoms"   value={info.atomCount} />
              {info.resolution && <Stat label="Res" value={`${info.resolution}Å`} />}
              {info.alphafoldMean && (
                <Stat label="pLDDT" value={info.alphafoldMean.toFixed(0)} />
              )}
              {info.organism && (
                <div className="col-span-2">
                  <span className="text-text-muted text-xs italic truncate block">{info.organism}</span>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      {!info && !isLoading && (
        <p className="text-xs text-text-muted italic">No structure loaded</p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-text-muted text-xs">{label}</span>
      <span className="text-text-secondary text-xs font-mono">{value}</span>
    </div>
  );
}

function NavButton({ item, active, onClick }: {
  item: { label: string; icon: React.ReactNode };
  active: boolean; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all ${
        active
          ? 'bg-violet-600/20 text-violet-300 font-medium'
          : 'text-text-secondary hover:bg-muted hover:text-text-primary'
      }`}
    >
      <span className={active ? 'text-violet-400' : 'text-text-muted'}>{item.icon}</span>
      {item.label}
      {active && <ChevronRight size={12} className="ml-auto text-violet-400" />}
    </button>
  );
}
