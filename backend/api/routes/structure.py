"""Structure parsing and metadata extraction."""
import io
import tempfile
import os
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from loguru import logger

router = APIRouter()


class ParseRequest(BaseModel):
    content: str
    filename: str


class ChainInfo(BaseModel):
    id: str
    name: str
    residueCount: int
    sequence: Optional[str] = None


class SecondaryStructureStats(BaseModel):
    helix: int
    sheet: int
    loop: int
    helixPct: float
    sheetPct: float
    loopPct: float


class StructureInfoResponse(BaseModel):
    id: str
    name: str
    organism: Optional[str] = None
    resolution: Optional[float] = None
    chainCount: int
    residueCount: int
    atomCount: int
    molecularWeight: Optional[float] = None
    secondaryStructure: SecondaryStructureStats
    chains: list[ChainInfo]
    source: str = "local"
    alphafoldMean: Optional[float] = None


@router.post("/parse", response_model=StructureInfoResponse)
async def parse_structure(req: ParseRequest):
    """Parse a PDB/mmCIF structure and return metadata."""
    try:
        from Bio import PDB
        from Bio.SeqUtils.ProtParam import ProteinAnalysis
        import numpy as np

        # Write to temp file for BioPython
        suffix = ".cif" if req.filename.endswith((".cif", ".mmcif")) else ".pdb"
        with tempfile.NamedTemporaryFile(mode="w", suffix=suffix, delete=False) as f:
            f.write(req.content)
            tmp_path = f.name

        try:
            parser = PDB.MMCIFParser(QUIET=True) if suffix == ".cif" else PDB.PDBParser(QUIET=True)
            structure = parser.get_structure("protein", tmp_path)
        finally:
            os.unlink(tmp_path)

        model = list(structure.get_models())[0]
        chains_data = []
        total_residues = 0
        total_atoms = 0
        helix_count = 0
        sheet_count = 0

        for chain in model.get_chains():
            residues = [r for r in chain.get_residues() if PDB.is_aa(r)]
            total_residues += len(residues)
            total_atoms += sum(len(list(r.get_atoms())) for r in chain.get_residues())

            # Build sequence
            seq = ""
            aa_map = {
                "ALA": "A", "ARG": "R", "ASN": "N", "ASP": "D", "CYS": "C",
                "GLN": "Q", "GLU": "E", "GLY": "G", "HIS": "H", "ILE": "I",
                "LEU": "L", "LYS": "K", "MET": "M", "PHE": "F", "PRO": "P",
                "SER": "S", "THR": "T", "TRP": "W", "TYR": "Y", "VAL": "V",
            }
            for r in residues:
                seq += aa_map.get(r.get_resname(), "X")

            chains_data.append(ChainInfo(
                id=chain.get_id(),
                name=chain.get_id(),
                residueCount=len(residues),
                sequence=seq[:200] if seq else None,
            ))

        # Parse secondary structure from HETATM/SS records
        for line in req.content.split("\n"):
            if line.startswith("HELIX"):
                helix_count += max(1, _parse_ss_length(line))
            elif line.startswith("SHEET"):
                sheet_count += max(1, _parse_sheet_length(line))

        loop_count = max(0, total_residues - helix_count - sheet_count)
        total = total_residues or 1

        # Extract resolution from PDB header
        resolution = None
        for line in req.content.split("\n"):
            if "RESOLUTION" in line and "ANGSTROM" in line.upper():
                try:
                    parts = line.split()
                    for i, p in enumerate(parts):
                        if "ANGSTROM" in p.upper() and i > 0:
                            resolution = float(parts[i - 1])
                            break
                except (ValueError, IndexError):
                    pass
            if line.startswith("REMARK   2 RESOLUTION"):
                try:
                    resolution = float(line.split()[3])
                except (ValueError, IndexError):
                    pass

        # Molecular weight estimate (avg residue ~110 Da)
        mw = total_residues * 110.0

        # Check for AlphaFold pLDDT in B-factors
        plddt_scores = []
        for line in req.content.split("\n"):
            if line.startswith("ATOM") and len(line) > 60:
                try:
                    bfactor = float(line[60:66].strip())
                    if 0 <= bfactor <= 100:
                        plddt_scores.append(bfactor)
                except (ValueError, IndexError):
                    pass

        alphafold_mean = None
        if plddt_scores and np.mean(plddt_scores) > 0:
            mean_b = np.mean(plddt_scores)
            # Heuristic: if mean B-factor is in pLDDT range (0-100) and named AF
            if 0 < mean_b <= 100 and "AF" in req.filename.upper():
                alphafold_mean = float(np.mean(plddt_scores))

        ss = SecondaryStructureStats(
            helix=helix_count,
            sheet=sheet_count,
            loop=loop_count,
            helixPct=round(helix_count / total * 100, 1),
            sheetPct=round(sheet_count / total * 100, 1),
            loopPct=round(loop_count / total * 100, 1),
        )

        return StructureInfoResponse(
            id=f"struct_{hash(req.content) & 0xFFFFFF}",
            name=req.filename.replace(".pdb", "").replace(".cif", "").replace(".mmcif", ""),
            resolution=resolution,
            chainCount=len(chains_data),
            residueCount=total_residues,
            atomCount=total_atoms,
            molecularWeight=round(mw, 0),
            secondaryStructure=ss,
            chains=chains_data,
            alphafoldMean=alphafold_mean,
        )

    except ImportError as e:
        logger.warning(f"BioPython not installed, using fallback: {e}")
        return _fallback_parse(req)
    except Exception as e:
        logger.error(f"Structure parse error: {e}")
        raise HTTPException(status_code=422, detail=str(e))


def _parse_ss_length(line: str) -> int:
    try:
        return int(line[71:76].strip())
    except (ValueError, IndexError):
        return 1


def _parse_sheet_length(line: str) -> int:
    try:
        return abs(int(line[33:37].strip()) - int(line[22:26].strip())) + 1
    except (ValueError, IndexError):
        return 1


def _fallback_parse(req: ParseRequest) -> StructureInfoResponse:
    """Minimal parser when BioPython is not available."""
    atoms = [l for l in req.content.split("\n") if l.startswith("ATOM")]
    chains = list({l[21] for l in atoms if len(l) > 21})
    residues = list({(l[21], l[22:26].strip()) for l in atoms if len(l) > 26})

    return StructureInfoResponse(
        id=f"struct_{hash(req.content) & 0xFFFFFF}",
        name=req.filename,
        chainCount=len(chains),
        residueCount=len(residues),
        atomCount=len(atoms),
        secondaryStructure=SecondaryStructureStats(
            helix=0, sheet=0, loop=len(residues),
            helixPct=0, sheetPct=0, loopPct=100,
        ),
        chains=[ChainInfo(id=c, name=c, residueCount=sum(1 for r in residues if r[0] == c)) for c in chains],
    )
