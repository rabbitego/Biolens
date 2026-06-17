import axios from 'axios';
import type { StructureInfo, AlignmentResult, InterfaceAnalysis, PocketInfo, MutationAnalysis, DLPrediction, FetchResult, SearchResult } from '../types';

const BASE = import.meta.env.DEV ? '/api' : 'http://127.0.0.1:8765';

const client = axios.create({ baseURL: BASE, timeout: 120000 });

// ─── Structure ───────────────────────────────────────────────────────────────
export async function parseStructure(content: string, filename: string): Promise<StructureInfo> {
  const { data } = await client.post('/structure/parse', { content, filename });
  return data;
}

// ─── Alignment ───────────────────────────────────────────────────────────────
export async function runAlignment(
  contentA: string, nameA: string,
  contentB: string, nameB: string
): Promise<AlignmentResult> {
  const { data } = await client.post('/alignment/run', {
    structure_a: { content: contentA, name: nameA },
    structure_b: { content: contentB, name: nameB },
  });
  return data;
}

// ─── Interface Analysis ──────────────────────────────────────────────────────
export async function analyzeInterface(content: string, chainA: string, chainB: string): Promise<InterfaceAnalysis> {
  const { data } = await client.post('/analysis/interface', { content, chain_a: chainA, chain_b: chainB });
  return data;
}

// ─── Pocket Detection ────────────────────────────────────────────────────────
export async function detectPockets(content: string): Promise<PocketInfo[]> {
  const { data } = await client.post('/analysis/pockets', { content });
  return data;
}

// ─── Mutation Analysis ───────────────────────────────────────────────────────
export async function analyzeMutation(
  wtContent: string, mutContent: string,
  position: number, chain: string,
  wtResidue: string, mutResidue: string
): Promise<MutationAnalysis> {
  const { data } = await client.post('/analysis/mutation', {
    wt_content: wtContent, mut_content: mutContent,
    position, chain, wt_residue: wtResidue, mut_residue: mutResidue,
  });
  return data;
}

// ─── Deep Learning ───────────────────────────────────────────────────────────
export async function runStabilityPrediction(content: string, structureId: string): Promise<DLPrediction> {
  const { data } = await client.post('/dl/stability', { content, structure_id: structureId });
  return data;
}

export async function runFunctionAnnotation(content: string, structureId: string): Promise<DLPrediction> {
  const { data } = await client.post('/dl/function', { content, structure_id: structureId });
  return data;
}

export async function runEmbedding(sequence: string, structureId: string): Promise<DLPrediction> {
  const { data } = await client.post('/dl/embedding', { sequence, structure_id: structureId });
  return data;
}

export async function runDisorderPrediction(sequence: string, structureId: string): Promise<DLPrediction> {
  const { data } = await client.post('/dl/disorder', { sequence, structure_id: structureId });
  return data;
}

// ─── AI Assistant ────────────────────────────────────────────────────────────
export async function askAI(
  question: string,
  context: { structureA?: StructureInfo; structureB?: StructureInfo; alignmentResult?: AlignmentResult }
): Promise<string> {
  const { data } = await client.post('/ai/ask', { question, context });
  return data.answer;
}

// ─── Reports ─────────────────────────────────────────────────────────────────
export async function generateReport(payload: Record<string, unknown>): Promise<Blob> {
  const { data } = await client.post('/reports/generate', payload, { responseType: 'blob' });
  return data;
}

// ─── Health check ────────────────────────────────────────────────────────────
export async function healthCheck(): Promise<boolean> {
  try {
    await client.get('/health');
    return true;
  } catch {
    return false;
  }
}

// ─── Remote structure fetch ───────────────────────────────────────────────────

export async function fetchFromPDB(pdbId: string): Promise<FetchResult> {
  const { data } = await client.get(`/fetch/pdb/${pdbId.toUpperCase().trim()}`);
  return data;
}

export async function fetchFromAlphaFold(uniprotId: string): Promise<FetchResult> {
  const { data } = await client.get(`/fetch/alphafold/${uniprotId.toUpperCase().trim()}`);
  return data;
}

export async function searchPDB(query: string, limit = 8): Promise<SearchResult[]> {
  const { data } = await client.post('/fetch/search', { query, limit });
  return data;
}
