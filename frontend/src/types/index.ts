// ─── Structure Types ─────────────────────────────────────────────────────────
export interface StructureFile {
  id: string;
  name: string;
  path: string;
  format: 'pdb' | 'mmcif' | 'pdbqt';
  content: string;
  loadedAt: number;
}

export interface StructureInfo {
  id: string;
  name: string;
  organism?: string;
  resolution?: number;
  chainCount: number;
  residueCount: number;
  atomCount: number;
  molecularWeight?: number;
  secondaryStructure: SecondaryStructureStats;
  chains: ChainInfo[];
  source?: 'pdb' | 'alphafold' | 'local';
  alphafoldMean?: number; // mean pLDDT score
}

export interface ChainInfo {
  id: string;
  name: string;
  residueCount: number;
  sequence?: string;
}

export interface SecondaryStructureStats {
  helix: number;
  sheet: number;
  loop: number;
  helixPct: number;
  sheetPct: number;
  loopPct: number;
}

export interface ResidueInfo {
  index: number;
  resnum: number;
  resname: string;
  chain: string;
  bfactor?: number;
  plddt?: number;
  isSelected: boolean;
}

// ─── Alignment Types ─────────────────────────────────────────────────────────
export interface AlignmentResult {
  id: string;
  structureAId: string;
  structureBId: string;
  tmScore: number;
  rmsd: number;
  alignedResidues: number;
  totalResiduesA: number;
  totalResiduesB: number;
  seqIdentity: number;
  residueCorrespondence: ResidueCorrespondence[];
  transformMatrix?: number[][];
  createdAt: number;
}

export interface ResidueCorrespondence {
  resA: number;
  resB: number;
  chainA: string;
  chainB: string;
  distance: number;
}

// ─── Analysis Types ──────────────────────────────────────────────────────────
export interface InterfaceAnalysis {
  buriedSurfaceArea: number;
  interfaceResidues: InterfaceResidue[];
  coreResidues: number[];
  rimResidues: number[];
  supportResidues: number[];
  hbonds: HBond[];
  saltBridges: SaltBridge[];
}

export interface InterfaceResidue {
  resnum: number;
  resname: string;
  chain: string;
  bsa: number;
  type: 'core' | 'rim' | 'support';
}

export interface HBond {
  donor: string;
  acceptor: string;
  distance: number;
  angle: number;
}

export interface SaltBridge {
  residue1: string;
  residue2: string;
  distance: number;
}

export interface PocketInfo {
  id: number;
  volume: number;
  score: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  residues: string[];
  isDrugLike: boolean;
}

export interface MutationAnalysis {
  wildType: string;
  mutant: string;
  position: number;
  chain: string;
  contactChanges: ContactChange[];
  hbondChanges: HBondChange[];
  stabilityDelta?: number;
  ddg?: number;
}

export interface ContactChange {
  residue: string;
  distBefore: number;
  distAfter: number;
  change: 'gained' | 'lost' | 'maintained';
}

export interface HBondChange {
  bond: string;
  change: 'gained' | 'lost';
}

// ─── Deep Learning Types ─────────────────────────────────────────────────────
export interface DLPrediction {
  modelName: string;
  predictionType: 'stability' | 'binding' | 'function' | 'disorder' | 'embedding';
  confidence: number;
  result: Record<string, unknown>;
  computedAt: number;
}

export interface ProteinEmbedding {
  structureId: string;
  model: 'esm2' | 'protbert' | 'alphafold';
  embedding: number[];
  dimension: number;
}

export interface StabilityPrediction {
  foldingFreeEnergy: number;
  meltingTemp?: number;
  stabilityClass: 'stable' | 'unstable' | 'marginal';
  perResidueScore: number[];
  confidence: number;
}

export interface FunctionAnnotation {
  goTerms: GOTerm[];
  ecNumber?: string;
  activeSite?: number[];
  bindingSite?: number[];
  confidence: number;
}

export interface GOTerm {
  id: string;
  name: string;
  namespace: 'biological_process' | 'molecular_function' | 'cellular_component';
  score: number;
}

// ─── UI State Types ──────────────────────────────────────────────────────────
export interface ViewerSettings {
  representation: 'cartoon' | 'surface' | 'stick' | 'sphere' | 'wire';
  colorScheme: 'byChain' | 'byResidue' | 'byBfactor' | 'byPlddt' | 'electrostatic' | 'uniform';
  showHydrogens: boolean;
  showWater: boolean;
  showLigands: boolean;
  showUnitCell: boolean;
  backgroundColor: string;
  ambientOcclusion: boolean;
  fog: boolean;
  clipFar: number;
}

export interface AppTab {
  id: string;
  label: string;
  icon: string;
}

export type PanelId =
  | 'viewer'
  | 'alignment'
  | 'analysis'
  | 'mutation'
  | 'pocket'
  | 'reports'
  | 'ai';

// ─── Fetch / Remote Loading Types ────────────────────────────────────────────

export interface FetchResult {
  pdb_id: string;
  filename: string;
  content: string;
  source: 'rcsb' | 'alphafold';
  title?: string;
  organism?: string;
  resolution?: number;
  note?: string; // informational message (e.g. fragment merge result)
}

export interface SearchResult {
  pdb_id: string;
  title: string;
  organism?: string;
  resolution?: number;
  year?: number;
}

export interface Notification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  timestamp: number;
}

export interface RecentFile {
  path: string;
  name: string;
  loadedAt: number;
}
