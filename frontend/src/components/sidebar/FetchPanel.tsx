/**
 * FetchPanel — search RCSB PDB or AlphaFold DB and load directly into slot A or B.
 * Embedded in the sidebar; no modals needed.
 */
import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, X, Loader2, Database, Dna, ArrowRightCircle, ExternalLink,
} from 'lucide-react';
import { searchPDB, fetchFromPDB, fetchFromAlphaFold, parseStructure } from '../../utils/api';
import { useBioLensStore } from '../../store';
import toast from 'react-hot-toast';
import type { SearchResult } from '../../types';

type Source = 'rcsb' | 'alphafold';
type Slot = 'A' | 'B';

interface Props {
  onClose: () => void;
}

export default function FetchPanel({ onClose }: Props) {
  const [source, setSource] = useState<Source>('rcsb');
  const [query, setQuery]   = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading]     = useState<string | null>(null);   // "1ABC-A" etc.
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    setStructureA, setStructureB,
    setStructureAInfo, setStructureBInfo,
    setIsLoadingA, setIsLoadingB,
    addRecentFile,
  } = useBioLensStore();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim() || source === 'alphafold') {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchPDB(query.trim(), 8);
        setResults(res);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 400);
  }, [query, source]);

  const handleLoad = useCallback(async (pdbOrUniprot: string, slot: Slot) => {
    const key = `${pdbOrUniprot}-${slot}`;
    setLoading(key);
    const setLoaderFlag = slot === 'A' ? setIsLoadingA : setIsLoadingB;
    setLoaderFlag(true);

    try {
      const result = source === 'rcsb'
        ? await fetchFromPDB(pdbOrUniprot)
        : await fetchFromAlphaFold(pdbOrUniprot);

      const file = {
        id: `${slot}-${Date.now()}`,
        name: result.filename,
        path: `remote://${result.source}/${result.pdb_id}`,
        format: result.filename.endsWith('.cif') ? 'mmcif' as const : 'pdb' as const,
        content: result.content,
        loadedAt: Date.now(),
      };

      if (slot === 'A') setStructureA(file);
      else setStructureB(file);

      const info = await parseStructure(result.content, result.filename);
      // Inject metadata from the fetch result when the parser can't extract them
      if (result.organism) info.organism = result.organism;
      if (result.resolution && !info.resolution) info.resolution = result.resolution;

      if (slot === 'A') setStructureAInfo(info);
      else setStructureBInfo(info);

      addRecentFile({ path: file.path, name: file.name, loadedAt: Date.now() });
      toast.success(`Loaded ${result.filename} into Slot ${slot}`);
      // Surface any backend note (e.g. AlphaFold multi-fragment merge result).
      if (result.note) {
        toast(result.note, { icon: 'ℹ️', duration: 6000 });
      }
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? `Failed to fetch ${pdbOrUniprot}`);
    } finally {
      setLoading(null);
      setLoaderFlag(false);
    }
  }, [source, setStructureA, setStructureB, setStructureAInfo, setStructureBInfo,
      setIsLoadingA, setIsLoadingB, addRecentFile, onClose]);

  const placeholder = source === 'rcsb'
    ? 'PDB ID (e.g. 1UBQ) or search…'
    : 'UniProt ID (e.g. P04637)';

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2 }}
      className="overflow-hidden"
    >
      <div className="mx-3 mb-3 bg-card border border-border rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <span className="text-xs font-semibold text-text-primary">Fetch from Database</span>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary transition-colors">
            <X size={13} />
          </button>
        </div>

        {/* Source toggle */}
        <div className="flex mx-3 mt-2 bg-surface rounded-xl p-0.5">
          {(['rcsb', 'alphafold'] as Source[]).map((src) => (
            <button
              key={src}
              onClick={() => { setSource(src); setQuery(''); setResults([]); }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                source === src ? 'bg-violet-600 text-white' : 'text-text-muted hover:text-text-primary'
              }`}
            >
              {src === 'rcsb'
                ? <><Database size={10} /> RCSB PDB</>
                : <><Dna size={10} /> AlphaFold</>}
            </button>
          ))}
        </div>

        {/* Search input */}
        <div className="px-3 py-2">
          <div className="flex items-center gap-2 bg-surface border border-border rounded-xl px-3 py-1.5 focus-within:border-violet-500/60 transition-colors">
            {searching
              ? <Loader2 size={12} className="text-violet-400 animate-spin shrink-0" />
              : <Search size={12} className="text-text-muted shrink-0" />}
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onClose();
                if (e.key === 'Enter' && query.trim() && source === 'alphafold') {
                  handleLoad(query.trim(), 'A');
                }
              }}
              placeholder={placeholder}
              className="flex-1 bg-transparent text-xs text-text-primary outline-none placeholder-text-muted"
            />
            {query && (
              <button onClick={() => { setQuery(''); setResults([]); }} className="text-text-muted hover:text-text-primary">
                <X size={11} />
              </button>
            )}
          </div>

          {source === 'alphafold' && (
            <p className="text-xs text-text-muted mt-1.5">
              Enter a UniProt ID and press Enter or use Load buttons.
            </p>
          )}
        </div>

        {/* AlphaFold quick-load buttons */}
        {source === 'alphafold' && query.trim() && (
          <div className="flex gap-2 px-3 pb-2">
            <LoadBtn label="→ Slot A" loading={loading === `${query.trim()}-A`}
              onClick={() => handleLoad(query.trim(), 'A')} color="violet" />
            <LoadBtn label="→ Slot B" loading={loading === `${query.trim()}-B`}
              onClick={() => handleLoad(query.trim(), 'B')} color="cyan" />
          </div>
        )}

        {/* RCSB results */}
        {source === 'rcsb' && results.length > 0 && (
          <div className="max-h-72 overflow-y-auto border-t border-border">
            {results.map((r) => (
              <ResultRow
                key={r.pdb_id}
                result={r}
                loadingA={loading === `${r.pdb_id}-A`}
                loadingB={loading === `${r.pdb_id}-B`}
                onLoadA={() => handleLoad(r.pdb_id, 'A')}
                onLoadB={() => handleLoad(r.pdb_id, 'B')}
              />
            ))}
          </div>
        )}

        {/* Empty search hint */}
        {source === 'rcsb' && !query && (
          <div className="px-3 pb-3">
            <p className="text-xs text-text-muted">Suggested</p>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {['1UBQ', '6LU7', '1CRN', '2LZM', '1GFL'].map((id) => (
                <button
                  key={id}
                  onClick={() => setQuery(id)}
                  className="text-xs bg-surface border border-border rounded-lg px-2 py-0.5 text-violet-400 hover:bg-violet-600/15 transition-colors font-mono"
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* "Powered by RCSB" note */}
        <div className="px-3 pb-2 flex items-center gap-1">
          <a
            href="https://www.rcsb.org"
            target="_blank"
            rel="noreferrer"
            className="text-xs text-text-muted hover:text-violet-400 flex items-center gap-1 transition-colors"
            onClick={(e) => {
              e.preventDefault();
              window.electronAPI?.openExternal('https://www.rcsb.org');
            }}
          >
            Powered by RCSB PDB &amp; AlphaFold EBI
            <ExternalLink size={9} />
          </a>
        </div>
      </div>
    </motion.div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ResultRow({
  result, loadingA, loadingB, onLoadA, onLoadB,
}: {
  result: SearchResult;
  loadingA: boolean; loadingB: boolean;
  onLoadA: () => void; onLoadB: () => void;
}) {
  return (
    <div className="px-3 py-2 border-b border-border/50 hover:bg-surface/50 transition-colors">
      <div className="flex items-start gap-2">
        <span className="text-xs font-mono font-bold text-violet-400 w-10 shrink-0 mt-px">{result.pdb_id}</span>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-text-primary leading-tight truncate">{result.title}</p>
          <div className="flex items-center gap-2 mt-0.5">
            {result.organism && (
              <span className="text-xs text-text-muted italic truncate">{result.organism}</span>
            )}
            {result.resolution && (
              <span className="text-xs text-cyan-400 font-mono shrink-0">{result.resolution.toFixed(1)}Å</span>
            )}
            {result.year && (
              <span className="text-xs text-text-muted shrink-0">{result.year}</span>
            )}
          </div>
        </div>
      </div>
      <div className="flex gap-1.5 mt-1.5">
        <LoadBtn label="→ A" loading={loadingA} onClick={onLoadA} color="violet" small />
        <LoadBtn label="→ B" loading={loadingB} onClick={onLoadB} color="cyan" small />
      </div>
    </div>
  );
}

function LoadBtn({
  label, loading, onClick, color, small = false,
}: {
  label: string; loading: boolean; onClick: () => void;
  color: 'violet' | 'cyan'; small?: boolean;
}) {
  const cls = color === 'violet'
    ? 'bg-violet-600/20 text-violet-300 hover:bg-violet-600/40 border-violet-600/30'
    : 'bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/30 border-cyan-600/30';

  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={`flex items-center gap-1 border rounded-lg text-xs font-medium transition-all disabled:opacity-50 ${cls} ${
        small ? 'px-2 py-0.5' : 'flex-1 justify-center py-1'
      }`}
    >
      {loading
        ? <Loader2 size={10} className="animate-spin" />
        : <ArrowRightCircle size={10} />}
      {label}
    </button>
  );
}
