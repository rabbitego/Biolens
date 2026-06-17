import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import type {
  StructureFile, StructureInfo, AlignmentResult,
  ViewerSettings, PanelId, RecentFile, DLPrediction,
  InterfaceAnalysis, PocketInfo, MutationAnalysis
} from '../types';

interface BioLensState {
  // ── Structures ────────────────────────────────────
  structureA: StructureFile | null;
  structureB: StructureFile | null;
  structureAInfo: StructureInfo | null;
  structureBInfo: StructureInfo | null;
  setStructureA: (s: StructureFile | null) => void;
  setStructureB: (s: StructureFile | null) => void;
  setStructureAInfo: (info: StructureInfo | null) => void;
  setStructureBInfo: (info: StructureInfo | null) => void;

  // ── Alignment ─────────────────────────────────────
  alignmentResult: AlignmentResult | null;
  isAligning: boolean;
  setAlignmentResult: (r: AlignmentResult | null) => void;
  setIsAligning: (v: boolean) => void;

  // ── Analysis ──────────────────────────────────────
  interfaceAnalysis: InterfaceAnalysis | null;
  pockets: PocketInfo[];
  mutationAnalysis: MutationAnalysis | null;
  setInterfaceAnalysis: (a: InterfaceAnalysis | null) => void;
  setPockets: (p: PocketInfo[]) => void;
  setMutationAnalysis: (m: MutationAnalysis | null) => void;

  // ── Deep Learning ─────────────────────────────────
  dlPredictions: DLPrediction[];
  isDLRunning: boolean;
  addDLPrediction: (p: DLPrediction) => void;
  setIsDLRunning: (v: boolean) => void;

  // ── Viewer Settings ───────────────────────────────
  viewerSettings: ViewerSettings;
  updateViewerSettings: (partial: Partial<ViewerSettings>) => void;

  // ── UI State ──────────────────────────────────────
  activePanel: PanelId;
  setActivePanel: (p: PanelId) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (v: boolean) => void;
  sidebarWidth: number;
  setSidebarWidth: (w: number) => void;
  rightPanelWidth: number;
  setRightPanelWidth: (w: number) => void;

  // ── Recent Files ──────────────────────────────────
  recentFiles: RecentFile[];
  addRecentFile: (f: RecentFile) => void;

  // ── Loading ───────────────────────────────────────
  isLoadingA: boolean;
  isLoadingB: boolean;
  setIsLoadingA: (v: boolean) => void;
  setIsLoadingB: (v: boolean) => void;

  // ── AI Chat ───────────────────────────────────────
  aiMessages: { role: 'user' | 'assistant'; content: string }[];
  addAiMessage: (m: { role: 'user' | 'assistant'; content: string }) => void;
  clearAiMessages: () => void;
}

const defaultViewerSettings: ViewerSettings = {
  representation: 'cartoon',
  colorScheme: 'byChain',
  showHydrogens: false,
  showWater: false,
  showLigands: true,
  showUnitCell: false,
  backgroundColor: '#0a0a12',
  ambientOcclusion: true,
  fog: false,
  clipFar: 100,
};

export const useBioLensStore = create<BioLensState>()(
  devtools(
    persist(
      (set) => ({
        // Structures
        structureA: null, structureB: null,
        structureAInfo: null, structureBInfo: null,
        setStructureA: (s) => set({ structureA: s }),
        setStructureB: (s) => set({ structureB: s }),
        setStructureAInfo: (info) => set({ structureAInfo: info }),
        setStructureBInfo: (info) => set({ structureBInfo: info }),

        // Alignment
        alignmentResult: null, isAligning: false,
        setAlignmentResult: (r) => set({ alignmentResult: r }),
        setIsAligning: (v) => set({ isAligning: v }),

        // Analysis
        interfaceAnalysis: null, pockets: [], mutationAnalysis: null,
        setInterfaceAnalysis: (a) => set({ interfaceAnalysis: a }),
        setPockets: (p) => set({ pockets: p }),
        setMutationAnalysis: (m) => set({ mutationAnalysis: m }),

        // Deep Learning
        dlPredictions: [], isDLRunning: false,
        addDLPrediction: (p) => set((s) => ({ dlPredictions: [...s.dlPredictions, p] })),
        setIsDLRunning: (v) => set({ isDLRunning: v }),

        // Viewer
        viewerSettings: defaultViewerSettings,
        updateViewerSettings: (partial) =>
          set((s) => ({ viewerSettings: { ...s.viewerSettings, ...partial } })),

        // UI
        activePanel: 'viewer',
        setActivePanel: (p) => set({ activePanel: p }),
        commandPaletteOpen: false,
        setCommandPaletteOpen: (v) => set({ commandPaletteOpen: v }),
        sidebarWidth: 280,
        setSidebarWidth: (w) => set({ sidebarWidth: w }),
        rightPanelWidth: 320,
        setRightPanelWidth: (w) => set({ rightPanelWidth: w }),

        // Recent files
        recentFiles: [],
        addRecentFile: (f) =>
          set((s) => ({
            recentFiles: [f, ...s.recentFiles.filter((r) => r.path !== f.path)].slice(0, 10),
          })),

        // Loading
        isLoadingA: false, isLoadingB: false,
        setIsLoadingA: (v) => set({ isLoadingA: v }),
        setIsLoadingB: (v) => set({ isLoadingB: v }),

        // AI
        aiMessages: [],
        addAiMessage: (m) => set((s) => ({ aiMessages: [...s.aiMessages, m] })),
        clearAiMessages: () => set({ aiMessages: [] }),
      }),
      {
        name: 'biolens-store',
        partialize: (s) => ({
          recentFiles: s.recentFiles,
          viewerSettings: s.viewerSettings,
          sidebarWidth: s.sidebarWidth,
          rightPanelWidth: s.rightPanelWidth,
        }),
      }
    )
  )
);
