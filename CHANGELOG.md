# Changelog

## v0.3.0 (current)

### Added
- **Shared viewer-control bridge** (`frontend/src/utils/viewerControl.ts`) — lets any panel drive the Mol* 3D viewer (highlight residues, focus the camera, clear highlights) without prop-drilling the plugin or storing it in the persisted Zustand store. ViewerPanel registers its plugin here on mount and unregisters on unmount. All calls no-op gracefully if the viewer hasn't initialised yet.
  - `highlightResidues(targets, opts)` — visual highlight **and** camera focus (the chosen default for "highlight in 3D"; mirrors PyMOL/ChimeraX click behaviour)
  - `focusResidues(targets)` — camera-only framing
  - `clearHighlight()` — removes BioLens highlight + focus
  - `parseResidueLabel("ALA52")` — turns a backend residue label into a `{ resnum }` target
- **Multi-chain sequence viewer** (`SequenceViewer.tsx`) — the sequence strip now renders **one labelled, independently-scrollable row per chain** instead of a single concatenated strip. Each row has a colour dot matching the 3D chain legend palette; secondary-structure colouring and per-residue hover tooltips are preserved. Clicking a residue highlights it in the 3D viewer.
- **Pocket → 3D highlighting** (`PocketPanel.tsx`) — selecting a detected pocket highlights its lining residues and zooms to them in the viewer; deselecting clears the highlight. The expanded pocket card gains a "Focus in 3D viewer" button.
- **Mutation → 3D highlighting** (`MutationPanel.tsx`) — running an analysis auto-highlights the mutation site (in both the WT/Slot A and mutant/Slot B structures at once); a "3D" button next to the mutation preview re-focuses on demand.
- **Recent-file reload** (`Sidebar.tsx`) — recent-file buttons are now functional. Local Electron files re-read via `electronAPI.readFile(path)`; `remote://{source}/{id}` entries re-fetch from RCSB/AlphaFold using the embedded ID; bare web-mode filenames show a clear "can't reload by path" message. Source icons distinguish remote (RCSB violet / AlphaFold cyan) from local files.
- **AlphaFold multi-fragment support** (`backend/api/routes/fetch.py`) — `fetch_alphafold` now probes for additional fragments (F2, F3, …) at the resolved model version. When a large protein is split, fragments are stitched into a single model with the overlapping residues de-duplicated (keeping the higher-pLDDT copy, read from the B-factor column) and atom serials re-numbered. A `note` field on `FetchResult` reports the merge result to the user via a toast; if merging fails it falls back to fragment 1 and says so explicitly.

### Changed
- `FetchResult` (backend Pydantic model + frontend `types/index.ts`) gained an optional `note` field for informational messages.
- `ViewerPanel.tsx` registers/unregisters the Mol* plugin with `viewerControl` so panels can reach it.
- Version strings bumped to `0.3.0` (`backend/api/main.py` app + `/health`, `TitleBar.tsx`).

### Design notes / choices
- **"Highlight in 3D" = colour highlight + camera focus.** This was the ambiguous point flagged in the hand-off. Both behaviours felt most useful together and match desktop-viewer conventions; either can be requested separately via `focusResidues` / the `focus: false` option.
- The Mol* integration deliberately uses only the version-stable 4.x surface (`MolScriptBuilder` → `compile` → `StructureQuery`, plus `managers.camera.focusLoci` / `managers.interactivity.lociHighlights` / `managers.structure.focus`) and is fully wrapped in try/catch, so a viewer that failed to initialise never breaks a panel click.
- Pocket residue labels from the backend (`analysis.py`) carry no chain, so pocket highlighting matches the residue number in any chain. This is exact for single-chain proteins (the common case) and a reasonable superset otherwise. Adding chain-qualified labels would change the panel/report display format, so it was left for a future pass.

### Notes for future work
- AlphaFold fragment merge keeps the higher-mean-pLDDT copy of each overlapping residue but does not re-run a structural superposition across the fragment seam; for most entries the fragments already share a global coordinate frame, so this is fine, but a seam-aware aligner would be more rigorous.
- Recent-file reload in browser/web mode can't reload local files (no persistent file handle) — only remote (`remote://`) entries reload there. A future option is the File System Access API for browsers that support it.
- Pocket/mutation highlight colour is fixed; a per-feature colour or multi-pocket simultaneous highlight could be added.

## v0.2.0

### Added
- `backend/api/routes/fetch.py` — RCSB PDB + AlphaFold DB fetch and search endpoints
  - `GET /fetch/pdb/{pdb_id}` — download by 4-char PDB ID (tries `.pdb` then `.cif`)
  - `GET /fetch/alphafold/{uniprot_id}` — download AlphaFold prediction (tries model v4 → v3 → v2)
  - `POST /fetch/search` — RCSB full-text search with metadata enrichment; falls back to a small curated offline list if the search API is unreachable
- `frontend/src/components/sidebar/FetchPanel.tsx` — inline search UI embedded in the sidebar (RCSB / AlphaFold toggle, debounced search, one-click load into Slot A or B)
- `frontend/src/components/viewer/SequenceViewer.tsx` — canvas-rendered sequence strip under the 3D viewer; parses `HELIX`/`SHEET` PDB records for secondary-structure coloring, hover-to-inspect residues
- `frontend/src/global.d.ts` — centralized `window.electronAPI` typings (file I/O, shell, window controls, app metadata)
- Drag-and-drop loading directly onto the 3D viewer (`ViewerPanel.tsx`), with a live drop-target overlay showing which slot will receive the file
- Screenshot export — toolbar camera button now captures the Mol* canvas to a downloadable PNG
- Browser/web-mode fallback in `Sidebar.tsx` — hidden `<input type="file">` elements are used when `window.electronAPI` is absent, so the app degrades gracefully outside Electron

### Changed
- `PanelId` type: removed the stale `'structures'` variant that was never rendered by `RightPanel`; all command-palette actions now route to real panels
- `CommandPalette.tsx`: added `selectedIndex` state with full ↑/↓ keyboard support, `Enter` selects the highlighted (not just the first) result, hover syncs selection
- `TitleBar.tsx`: removed a duplicate inline `Window.electronAPI` declaration (superseded by `global.d.ts`); version label bumped to v0.2.0
- `StructureInfo` consumers now read `organism` / `resolution` directly (already optional fields on the type) instead of casting through `any`
- Backend `main.py`: registered the new `fetch` router, bumped app + `/health` version strings to `0.2.0`

### Notes for future work
- RCSB search currently calls the public Search API v2 with no API key/auth; if Anthropic-side network egress ever blocks `search.rcsb.org`, it silently falls back to the curated 12-entry list in `fetch.py`
- AlphaFold fetch assumes the canonical single-fragment `-F1-` naming; very large proteins split across multiple AlphaFold fragments are not yet handled
- `ViewerPanel.tsx` picks the next *empty* slot on drop, defaulting to A if both are full — there's no per-drop slot picker UI yet
