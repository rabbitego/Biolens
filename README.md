# 🧬 BioLens

> **Explore · Align · Understand**
>
> Production-grade structural biology desktop application — more modern and powerful than PyMOL, built for the AI era.

![BioLens Screenshot](docs/screenshot.png)

---

## 🆕 What's New in v0.3.0

- **Per-chain sequence viewer** — the sequence strip now shows one labelled, scrollable row per chain (instead of a single concatenated strip), keeping secondary-structure colouring and hover tooltips. Click a residue to highlight it in 3D.
- **Pocket → 3D highlighting** — selecting a detected pocket lights up its lining residues and zooms to them in the Mol* viewer.
- **Mutation → 3D highlighting** — running a mutation analysis highlights the mutation site in both the WT and mutant structures at once.
- **Recent-file reload** — recent entries are clickable again: local files re-read from disk, RCSB/AlphaFold entries re-fetch by ID.
- **AlphaFold multi-fragment merging** — large proteins split across fragments (F1, F2, …) are stitched into one model with overlaps de-duplicated, with a clear notice of what happened.

<details>
<summary>What's New in v0.2.0</summary>

- **Remote structure fetching** — search and load directly from **RCSB PDB** or **AlphaFold DB** without leaving the sidebar (`/fetch/pdb/{id}`, `/fetch/alphafold/{uniprot_id}`, `/fetch/search`)
- **Sequence viewer** — collapsible, canvas-rendered amino-acid strip beneath the 3D view, color-coded by secondary structure (helix / sheet / loop), with residue hover tooltips
- **Drag & drop** — drop a `.pdb` / `.cif` / `.mmcif` / `.ent` / `.pdbqt` file anywhere on the viewer to load it into the next open slot
- **Browser/web-mode support** — when not running inside Electron, file loading falls back to a native `<input type="file">` picker so the app still works in a plain browser tab
- **Screenshot export** — capture the current 3D view as a PNG straight from the viewer toolbar
- **Command palette fixes** — full ↑ / ↓ keyboard navigation, mouse-hover sync, and corrected panel routing

</details>

---

## ✨ Features

### 🔬 3D Molecular Visualization
- **Mol\*** powered GPU-accelerated rendering
- Cartoon, Surface, Stick, Sphere, Wireframe representations
- Chain / Residue / B-factor / pLDDT / Electrostatic coloring
- Ambient occlusion, real-time shadows, smooth camera
- AlphaFold pLDDT confidence coloring

### 🔗 Structural Alignment
- **TM-align** integration (gold standard superposition)
- Python fallback (SVD superposition — no binary required)
- TM-score, RMSD, per-residue RMSD heatmap
- Residue correspondence table
- Color-coded RMSD-per-residue bar chart

### 🧪 Interface Analysis
- Distance-based BSA calculation
- Core / Rim / Support residue classification
- Hydrogen bond detection (N–O < 3.5Å, angle > 120°)
- Salt bridge detection (charged residues, < 4.0Å)
- Interactive BSA bar chart

### 🧬 Mutation Analysis
- WT vs Mutant structure comparison
- ΔΔG stability prediction (FoldX-inspired)
- Contact change mapping
- H-bond gain/loss analysis

### 💊 Pocket Detection
- Grid-based pocket detection (fpocket-inspired)
- Drug-likeness scoring (Lipinski-inspired)
- Pocket volume, score, center coordinates
- Lining residue identification

### 🧠 Deep Learning (ESM-2 Powered)
| Model | Task | Reference |
|-------|------|-----------|
| ESM-2 (35M–650M) | Sequence embeddings | Lin et al., 2023 |
| ESM-2 + Physics | Stability ΔG prediction | Meier et al., 2021 |
| ESM-2 + DeepFRI | GO term annotation | Gligorijevic et al., 2021 |
| IUPred-2A (local) | Disorder prediction | Dosztányi et al., 2018 |

### 🤖 AI Assistant
- **Local LLM** via Ollama (llama3.2, mistral, etc.)
- Rule-based expert fallback (always works offline)
- Context-aware: references your loaded structures
- Explains TM-score, RMSD, BSA, pLDDT, mutations

### 📊 Reports
- PDF reports with tables (ReportLab)
- JSON data export
- Screenshot export (PNG)

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** ≥ 18
- **Python** ≥ 3.10
- **Git**

### Installation

```bash
git clone https://github.com/your-org/biolens.git
cd biolens

# Linux/macOS
chmod +x scripts/setup.sh && ./scripts/setup.sh

# Windows
scripts\setup.bat
```

### Development

```bash
npm run dev
```

This starts:
1. **FastAPI backend** on `http://127.0.0.1:8765`
2. **Vite frontend** on `http://localhost:5173`
3. **Electron** wrapping the frontend

### Build Windows Installer

```bash
./scripts/setup.sh --build
# Output: dist-electron/BioLens Setup 0.1.0.exe
```

---

## 🗂 Project Structure

```
biolens/
├── electron/               # Electron main process
│   ├── main.js             # Window management, IPC, backend launcher
│   └── preload.js          # Secure contextBridge API
│
├── frontend/               # React + TypeScript UI
│   └── src/
│       ├── App.tsx          # Root layout (resizable panels)
│       ├── store/           # Zustand global state
│       ├── types/           # TypeScript interfaces
│       ├── utils/api.ts     # Axios API client
│       └── components/
│           ├── viewer/      # Mol* 3D viewer + toolbar
│           ├── sidebar/     # Structure loader + navigation
│           ├── alignment/   # TM-align results + charts
│           ├── analysis/    # Interface, mutation, pocket panels
│           ├── ai/          # Deep learning + AI chat
│           ├── reports/     # PDF/export panel
│           └── ui/          # TitleBar, CommandPalette, StatusBar
│
└── backend/                # Python FastAPI
    └── api/
        └── routes/
            ├── structure.py # BioPython parsing
            ├── alignment.py # TM-align + SVD fallback
            ├── analysis.py  # Interface, pockets, mutations
            ├── dl.py        # ESM-2, stability, disorder
            ├── ai.py        # Ollama + rule-based assistant
            └── reports.py   # ReportLab PDF generation
```

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Ctrl+K` | Command palette |
| `R` | Reset camera |
| Left drag | Rotate |
| Scroll | Zoom |
| Right drag | Pan |

---

## 🔬 Scientific Methods

### TM-align
Zhang Y, Skolnick J. *TM-align: a protein structure alignment algorithm based on the TM-score.* Nucleic Acids Research, 2005.

### ESM-2
Lin Z, et al. *Evolutionary-scale prediction of atomic-level protein structure with a language model.* Science, 2023.

### DeepFRI
Gligorijevic V, et al. *Structure-based protein function prediction using graph convolutional networks.* Nature Communications, 2021.

### IUPred-2A
Dosztányi Z. *Prediction of protein disorder based on IUPred.* Nucleic Acids Research, 2018.

### Mol*
David Sehnal, et al. *Mol* Viewer: modern web app for 3D visualization and analysis of large biomolecular structures.* Nucleic Acids Research, 2021.

---

## 📝 Citation

If you use BioLens in published research:

```bibtex
@software{biolens2026,
  title   = {BioLens: Modern Desktop Application for Structural Biology},
  version = {0.3.0},
  year    = {2026},
  url     = {https://github.com/your-org/biolens}
}
```

---

## 🛠 Adding TM-align Binary (Optional)

BioLens works without TM-align — a Python SVD fallback computes superposition.
For production-quality alignment:

1. Download from: https://zhanggroup.org/TM-align/
2. Place `TMalign` / `TMalign.exe` on your PATH
3. Or set env variable: `TMALIGN_PATH=/path/to/TMalign`

---

## 🤖 Enabling Local LLM

For the AI assistant to use a real LLM:

```bash
# Install Ollama
curl -fsSL https://ollama.ai/install.sh | sh

# Pull a model
ollama pull llama3.2

# BioLens will auto-detect Ollama at localhost:11434
```

Without Ollama, the rule-based expert system handles all structural biology questions offline.

---

## 🪟 Windows Build Notes

- Requires **Python 3.10+** on PATH
- Requires **Node 18+**
- Output: `dist-electron/BioLens Setup 0.1.0.exe` (NSIS installer)
- App installs to `%LOCALAPPDATA%\Programs\BioLens`
- Backend bundled as `resources/backend/`

---

*Made with 🧬 for the structural biology community*
