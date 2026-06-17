import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Search, FolderOpen, Play, BarChart2, Zap, BrainCircuit, FileText, CloudDownload,
} from 'lucide-react';
import { useBioLensStore } from '../../store';

interface Command { id: string; label: string; description: string; icon: React.ReactNode; action: () => void; }

interface Props { onClose: () => void; }

export default function CommandPalette({ onClose }: Props) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const setActivePanel = useBioLensStore((s) => s.setActivePanel);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const commands: Command[] = useMemo(() => [
    {
      id: 'fetch', label: 'Fetch from Database',
      description: 'Search RCSB PDB or AlphaFold and load a structure',
      icon: <CloudDownload size={15} />,
      action: () => { setActivePanel('viewer'); onClose(); },
    },
    {
      id: 'load-a', label: 'Load Structure A',
      description: 'Open a local PDB or mmCIF file as Structure A',
      icon: <FolderOpen size={15} />,
      action: () => { setActivePanel('viewer'); onClose(); },
    },
    {
      id: 'load-b', label: 'Load Structure B',
      description: 'Open a second structure for comparison',
      icon: <FolderOpen size={15} />,
      action: () => { setActivePanel('viewer'); onClose(); },
    },
    {
      id: 'align', label: 'Run Alignment',
      description: 'Align structures A and B using TM-align',
      icon: <Play size={15} />,
      action: () => { setActivePanel('alignment'); onClose(); },
    },
    {
      id: 'interface', label: 'Interface Analysis',
      description: 'Analyze protein-protein interface',
      icon: <BarChart2 size={15} />,
      action: () => { setActivePanel('analysis'); onClose(); },
    },
    {
      id: 'pocket', label: 'Pocket Detection',
      description: 'Detect and visualize binding pockets',
      icon: <Zap size={15} />,
      action: () => { setActivePanel('pocket'); onClose(); },
    },
    {
      id: 'dl', label: 'Run Deep Learning',
      description: 'Stability, function and embedding predictions',
      icon: <BrainCircuit size={15} />,
      action: () => { setActivePanel('ai'); onClose(); },
    },
    {
      id: 'report', label: 'Generate Report',
      description: 'Export analysis as PDF',
      icon: <FileText size={15} />,
      action: () => { setActivePanel('reports'); onClose(); },
    },
  ], [setActivePanel, onClose]);

  const filtered = useMemo(() => commands.filter(
    (c) => c.label.toLowerCase().includes(query.toLowerCase()) ||
           c.description.toLowerCase().includes(query.toLowerCase())
  ), [commands, query]);

  // Reset selection whenever the filtered list changes
  useEffect(() => { setSelectedIndex(0); }, [query]);

  // Keep selected item clamped if the list shrinks
  useEffect(() => {
    if (selectedIndex > filtered.length - 1) {
      setSelectedIndex(Math.max(filtered.length - 1, 0));
    }
  }, [filtered.length, selectedIndex]);

  // Scroll the selected item into view
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${selectedIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      filtered[selectedIndex]?.action();
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      <motion.div
        initial={{ opacity: 0, y: -20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.97 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="relative w-full max-w-xl glass-strong rounded-2xl shadow-glow-violet overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border">
          <Search size={16} className="text-text-muted shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search commands…"
            className="flex-1 bg-transparent text-text-primary text-sm outline-none placeholder-text-muted font-inter"
            onKeyDown={handleKeyDown}
          />
          <kbd className="text-xs text-text-muted border border-border rounded px-1.5 py-0.5 font-mono">ESC</kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="p-2 max-h-80 overflow-y-auto">
          {filtered.length === 0 && (
            <div className="text-center text-text-muted text-sm py-8">No commands found</div>
          )}
          {filtered.map((cmd, i) => (
            <button
              key={cmd.id}
              data-idx={i}
              onClick={cmd.action}
              onMouseEnter={() => setSelectedIndex(i)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                i === selectedIndex
                  ? 'bg-violet-600/20 text-violet-300'
                  : 'text-text-secondary hover:bg-muted hover:text-text-primary'
              }`}
            >
              <span className="text-violet-400 shrink-0">{cmd.icon}</span>
              <div>
                <div className="text-sm font-medium">{cmd.label}</div>
                <div className="text-xs text-text-muted">{cmd.description}</div>
              </div>
            </button>
          ))}
        </div>

        {/* Footer hint */}
        <div className="border-t border-border px-4 py-2 flex items-center gap-3 text-xs text-text-muted">
          <span><kbd className="border border-border rounded px-1 py-0.5 font-mono">↑↓</kbd> navigate</span>
          <span><kbd className="border border-border rounded px-1 py-0.5 font-mono">↵</kbd> select</span>
          <span><kbd className="border border-border rounded px-1 py-0.5 font-mono">Ctrl+K</kbd> toggle</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
