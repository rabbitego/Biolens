/**
 * viewerControl — a small bridge between the analysis panels and the Mol*
 * plugin that lives inside ViewerPanel.
 *
 * Why this exists
 * ---------------
 * The Mol* plugin is created inside ViewerPanel and held in a local ref. Other
 * panels (PocketPanel, MutationPanel, …) need to drive that viewer — highlight
 * residues, zoom to a pocket — without prop-drilling the plugin through the tree
 * or putting a non-serialisable object into the (persisted) Zustand store.
 *
 * ViewerPanel registers its plugin here on mount; any component can then import
 * `highlightResidues()` / `clearHighlight()` and call it. Before a structure or
 * plugin exists, every call no-ops gracefully.
 *
 * "Highlight in 3D" is implemented as BOTH a selection highlight (the residues
 * light up in Mol*'s highlight colour) AND a camera focus (the view frames the
 * selection). That matches what PyMOL / ChimeraX users expect from a click.
 *
 * Implementation notes
 * --------------------
 * We deliberately stick to the most version-stable Mol* 4.x surface:
 *   - MolScriptBuilder to describe a residue set
 *   - compile() + StructureQuery to turn it into Loci per loaded structure
 *   - managers.camera.focusLoci()        → camera framing
 *   - managers.interactivity.lociHighlights.highlightOnly() → visual highlight
 *   - managers.structure.focus.setFromLoci() → residue label + focus ring
 * All of these have been stable across the 4.x line. Everything is wrapped in
 * try/catch so a viewer that failed to initialise never breaks a panel click.
 */

// ── Plugin registry ───────────────────────────────────────────────────────────

let pluginRef: any = null;

/** Called by ViewerPanel once Mol* has finished initialising. */
export function registerViewerPlugin(plugin: any) {
  pluginRef = plugin;
}

/** Called by ViewerPanel on unmount so stale references are dropped. */
export function unregisterViewerPlugin() {
  pluginRef = null;
}

export function getViewerPlugin(): any {
  return pluginRef;
}

export function isViewerReady(): boolean {
  return !!pluginRef;
}

// ── Selection target ──────────────────────────────────────────────────────────

export interface ResidueTarget {
  /** Chain (auth_asym_id). Optional — if omitted, matches the resnum in any chain. */
  chain?: string;
  /** Residue sequence number (auth_seq_id). */
  resnum: number;
}

export interface HighlightOptions {
  /** Move the camera to frame the selection. Default true. */
  focus?: boolean;
}

// ── Internal: build Loci for a set of residues across all structures ──────────

async function buildLoci(targets: ResidueTarget[]): Promise<any[]> {
  const plugin = pluginRef;
  if (!plugin || !targets.length) return [];

  const { MolScriptBuilder: MS } = await import(
    'molstar/lib/mol-script/language/builder'
  );
  const { StructureSelection, StructureElement } = await import(
    'molstar/lib/mol-model/structure'
  );
  const { QueryContext } = await import(
    'molstar/lib/mol-model/structure/query/context'
  );
  const { compile } = await import(
    'molstar/lib/mol-script/runtime/query/compiler'
  );

  // OR together a per-residue (chain? + seq-id) test.
  const residueTests = targets.map((t) => {
    const seqTest = MS.core.rel.eq([
      MS.ammp('auth_seq_id'),
      t.resnum,
    ]);
    if (t.chain) {
      return MS.core.logic.and([
        MS.core.rel.eq([MS.ammp('auth_asym_id'), t.chain]),
        seqTest,
      ]);
    }
    return seqTest;
  });

  const expression = MS.struct.generator.atomGroups({
    'residue-test':
      residueTests.length === 1 ? residueTests[0] : MS.core.logic.or(residueTests),
    'group-by': MS.ammp('residueKey'),
  });

  const compiled = compile<any>(expression);

  const structures = plugin.managers.structure.hierarchy.current.structures;
  if (!structures?.length) return [];

  const lociList: any[] = [];
  for (const s of structures) {
    const structure = s.cell?.obj?.data;
    if (!structure) continue;
    try {
      const ctx = new QueryContext(structure);
      const sel = compiled(ctx);
      const loci = StructureSelection.toLociWithSourceUnits(sel);
      if (!StructureElement.Loci.isEmpty(loci)) lociList.push(loci);
    } catch {
      /* skip this structure */
    }
  }
  return lociList;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Highlight residues in the 3D viewer (visual highlight + camera focus).
 * Safe to call before a structure is loaded — it simply no-ops.
 */
export async function highlightResidues(
  targets: ResidueTarget[],
  opts: HighlightOptions = {},
): Promise<void> {
  const plugin = pluginRef;
  if (!plugin || !targets.length) return;
  const { focus = true } = opts;

  try {
    const lociList = await buildLoci(targets);
    if (!lociList.length) return;

    // Combined visual highlight across every matched structure.
    const interactivity = plugin.managers.interactivity;
    interactivity?.lociHighlights?.clearHighlights?.();
    for (const loci of lociList) {
      interactivity?.lociHighlights?.highlightOnly?.({ loci }, false);
    }

    // Persisted focus on the first match (shows the residue label + halo) and
    // frames the camera there.
    const primary = lociList[0];
    plugin.managers.structure.focus?.setFromLoci?.(primary);
    if (focus) {
      plugin.managers.camera?.focusLoci?.(primary);
    }
  } catch (err) {
    console.warn('[viewerControl] highlightResidues failed:', err);
    // Last-ditch: at least try to frame the selection.
    if (opts.focus !== false) {
      try {
        const lociList = await buildLoci(targets);
        if (lociList[0]) plugin.managers.camera?.focusLoci?.(lociList[0]);
      } catch { /* give up quietly */ }
    }
  }
}

/** Frame a set of residues with the camera without persisting a highlight. */
export async function focusResidues(targets: ResidueTarget[]): Promise<void> {
  const plugin = pluginRef;
  if (!plugin || !targets.length) return;
  try {
    const lociList = await buildLoci(targets);
    if (lociList[0]) plugin.managers.camera?.focusLoci?.(lociList[0]);
  } catch (err) {
    console.warn('[viewerControl] focusResidues failed:', err);
  }
}

/** Clear any BioLens highlight + focus from the viewer. */
export async function clearHighlight(): Promise<void> {
  const plugin = pluginRef;
  if (!plugin) return;
  try {
    plugin.managers.interactivity?.lociHighlights?.clearHighlights?.();
    plugin.managers.structure.focus?.clear?.();
  } catch (err) {
    console.warn('[viewerControl] clearHighlight failed:', err);
  }
}

// ── Helpers shared with panels ────────────────────────────────────────────────

/**
 * Parse a backend residue label such as "ALA52" or "LYS128" into a residue
 * target. The pocket endpoint returns labels as `${resname}${resnum}` with no
 * chain, so chain is left undefined (matches the number in any chain).
 * Returns null if no trailing number can be extracted.
 */
export function parseResidueLabel(label: string): ResidueTarget | null {
  const m = label.match(/(-?\d+)\s*$/);
  if (!m) return null;
  const resnum = parseInt(m[1], 10);
  if (Number.isNaN(resnum)) return null;
  return { resnum };
}
