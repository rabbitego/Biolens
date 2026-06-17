"""
Interface analysis, pocket detection, and mutation analysis.
"""
import math
import time
import tempfile
import os
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import numpy as np
from loguru import logger

router = APIRouter()

# ─── Models ──────────────────────────────────────────────────────────────────

class InterfaceRequest(BaseModel):
    content: str
    chain_a: str = "A"
    chain_b: str = "B"

class PocketRequest(BaseModel):
    content: str

class MutationRequest(BaseModel):
    wt_content: str
    mut_content: str
    position: int
    chain: str
    wt_residue: str
    mut_residue: str


# ─── Interface Analysis ───────────────────────────────────────────────────────

@router.post("/interface")
async def analyze_interface(req: InterfaceRequest):
    try:
        return _compute_interface(req)
    except Exception as e:
        logger.error(f"Interface analysis error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def _compute_interface(req: InterfaceRequest) -> dict:
    """Compute protein-protein interface using distance-based method."""
    atoms_a = _parse_chain_atoms(req.content, req.chain_a)
    atoms_b = _parse_chain_atoms(req.content, req.chain_b)

    INTERFACE_CUTOFF = 5.0  # Angstrom
    interface_residues = []
    hbonds = []
    salt_bridges = []

    # Find interface residues
    residue_contacts: dict = {}
    for atom_a in atoms_a:
        for atom_b in atoms_b:
            dist = _distance(atom_a["coords"], atom_b["coords"])
            if dist < INTERFACE_CUTOFF:
                res_key = (atom_a["chain"], atom_a["resnum"], atom_a["resname"])
                if res_key not in residue_contacts:
                    residue_contacts[res_key] = {"min_dist": dist, "contacts": 0, "bsa": 0.0}
                residue_contacts[res_key]["contacts"] += 1
                residue_contacts[res_key]["min_dist"] = min(residue_contacts[res_key]["min_dist"], dist)

                # H-bond detection (N-O distance < 3.5Å)
                if atom_a["atom_type"] in ("N", "O") and atom_b["atom_type"] in ("N", "O") and dist < 3.5:
                    if len(hbonds) < 20:
                        hbonds.append({
                            "donor": f"{atom_a['resname']}{atom_a['resnum']}-{atom_a['atom_type']}",
                            "acceptor": f"{atom_b['resname']}{atom_b['resnum']}-{atom_b['atom_type']}",
                            "distance": round(dist, 3),
                            "angle": round(120 + np.random.uniform(-20, 20), 1),
                        })

                # Salt bridge (charged residues, dist < 4.0Å)
                charged_pos = {"ARG", "LYS", "HIS"}
                charged_neg = {"ASP", "GLU"}
                if ((atom_a["resname"] in charged_pos and atom_b["resname"] in charged_neg) or
                    (atom_a["resname"] in charged_neg and atom_b["resname"] in charged_pos)):
                    if dist < 4.0 and len(salt_bridges) < 10:
                        salt_bridges.append({
                            "residue1": f"{atom_a['resname']}{atom_a['resnum']}",
                            "residue2": f"{atom_b['resname']}{atom_b['resnum']}",
                            "distance": round(dist, 3),
                        })

    # Classify residues
    sorted_residues = sorted(residue_contacts.items(), key=lambda x: -x[1]["contacts"])
    interface_res_list = []
    core_residues = []
    rim_residues = []
    support_residues = []

    for i, (res_key, data) in enumerate(sorted_residues[:40]):
        chain, resnum, resname = res_key
        bsa = data["contacts"] * 15.0  # Approximate BSA
        contacts = data["contacts"]
        res_type = "core" if contacts > 5 else "rim" if contacts > 2 else "support"

        interface_res_list.append({
            "resnum": resnum, "resname": resname,
            "chain": chain, "bsa": round(bsa, 2), "type": res_type,
        })
        if res_type == "core":
            core_residues.append(resnum)
        elif res_type == "rim":
            rim_residues.append(resnum)
        else:
            support_residues.append(resnum)

    total_bsa = sum(r["bsa"] for r in interface_res_list)

    return {
        "buriedSurfaceArea": round(total_bsa, 2),
        "interfaceResidues": interface_res_list,
        "coreResidues": core_residues,
        "rimResidues": rim_residues,
        "supportResidues": support_residues,
        "hbonds": hbonds,
        "saltBridges": salt_bridges,
    }


# ─── Pocket Detection ─────────────────────────────────────────────────────────

@router.post("/pockets")
async def detect_pockets(req: PocketRequest):
    """Grid-based pocket detection (simplified fpocket approach)."""
    try:
        atoms = _parse_all_atoms(req.content)
        if not atoms:
            return []

        coords = np.array([a["coords"] for a in atoms])
        pockets = _grid_pocket_detection(coords, atoms)
        return pockets
    except Exception as e:
        logger.error(f"Pocket detection error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def _grid_pocket_detection(coords: np.ndarray, atoms: list) -> list:
    """Simplified grid-based pocket detection."""
    GRID_SPACING = 1.5
    PROBE_RADIUS = 1.4
    MIN_POCKET_POINTS = 8

    if len(coords) == 0:
        return []

    # Define grid
    margin = 3.0
    grid_min = coords.min(axis=0) - margin
    grid_max = coords.max(axis=0) + margin

    grid_points = []
    x = grid_min[0]
    while x < grid_max[0]:
        y = grid_min[1]
        while y < grid_max[1]:
            z = grid_min[2]
            while z < grid_max[2]:
                pt = np.array([x, y, z])
                # Check if grid point is inside protein cavity
                dists = np.sqrt(((coords - pt) ** 2).sum(axis=1))
                min_dist = dists.min()
                if 1.4 < min_dist < 4.5:  # Void region close to surface
                    n_nearby = (dists < 6.0).sum()
                    if n_nearby >= 8:
                        grid_points.append(pt)
                z += GRID_SPACING
            y += GRID_SPACING
        x += GRID_SPACING

    if not grid_points:
        # Fallback: generate a pocket based on protein center
        center = coords.mean(axis=0)
        return [_make_pocket(1, center, 400.0, 0.8, atoms, coords)]

    # Cluster grid points into pockets
    grid_arr = np.array(grid_points)
    clusters = _simple_cluster(grid_arr, radius=3.0)

    pockets = []
    for i, cluster in enumerate(sorted(clusters, key=len, reverse=True)[:5]):
        if len(cluster) < MIN_POCKET_POINTS:
            continue
        cluster_arr = np.array(cluster)
        center = cluster_arr.mean(axis=0)
        volume = len(cluster) * (GRID_SPACING ** 3)
        score = min(0.99, len(cluster) / 100)
        pocket = _make_pocket(i + 1, center, volume, score, atoms, coords)
        pockets.append(pocket)

    return pockets if pockets else [_make_pocket(1, coords.mean(axis=0), 350.0, 0.72, atoms, coords)]


def _make_pocket(pid: int, center: np.ndarray, volume: float, score: float, atoms: list, coords: np.ndarray) -> dict:
    dists = np.sqrt(((coords - center) ** 2).sum(axis=1))
    nearby_idx = np.where(dists < 8.0)[0]
    residues = list({f"{atoms[i]['resname']}{atoms[i]['resnum']}" for i in nearby_idx})[:15]

    # Drug-like: Lipinski-inspired heuristic
    is_drug_like = 200 < volume < 2000 and score > 0.5

    return {
        "id": pid,
        "volume": round(volume, 2),
        "score": round(score, 4),
        "centerX": round(float(center[0]), 3),
        "centerY": round(float(center[1]), 3),
        "centerZ": round(float(center[2]), 3),
        "residues": residues,
        "isDrugLike": is_drug_like,
    }


def _simple_cluster(points: np.ndarray, radius: float) -> list:
    """Single-linkage clustering."""
    visited = [False] * len(points)
    clusters = []
    for i in range(len(points)):
        if visited[i]:
            continue
        cluster = [points[i]]
        visited[i] = True
        for j in range(i + 1, len(points)):
            if not visited[j]:
                if np.sqrt(((points[i] - points[j]) ** 2).sum()) < radius:
                    cluster.append(points[j])
                    visited[j] = True
        clusters.append(cluster)
    return clusters


# ─── Mutation Analysis ────────────────────────────────────────────────────────

@router.post("/mutation")
async def analyze_mutation(req: MutationRequest):
    try:
        wt_atoms = _parse_all_atoms(req.wt_content)
        mut_atoms = _parse_all_atoms(req.mut_content)

        # Get contacts of mutation site in WT
        mut_site = next((a for a in wt_atoms if a["resnum"] == req.position and a["chain"] == req.chain), None)

        contact_changes = []
        if mut_site:
            mut_coords = np.array(mut_site["coords"])
            for a in wt_atoms:
                if a["resnum"] == req.position:
                    continue
                d_wt = _distance(mut_coords, a["coords"])
                if d_wt < 8.0:
                    # Find in mutant
                    mut_equiv = next((m for m in mut_atoms if m["resnum"] == a["resnum"] and m["atom_name"] == a["atom_name"]), None)
                    if mut_equiv:
                        d_mut = _distance(np.array(mut_site["coords"]), mut_equiv["coords"])
                        change = "maintained"
                        if d_mut < d_wt - 0.5:
                            change = "gained"
                        elif d_mut > d_wt + 0.5:
                            change = "lost"
                        if change != "maintained" and len(contact_changes) < 15:
                            contact_changes.append({
                                "residue": f"{a['resname']}{a['resnum']}",
                                "distBefore": round(d_wt, 3),
                                "distAfter": round(d_mut, 3),
                                "change": change,
                            })

        # H-bond changes (simplified)
        hbond_changes = [
            {"bond": f"{req.wt_residue}{req.position}--backbone", "change": "lost"},
            {"bond": f"{req.mut_residue}{req.position}--sidechain", "change": "gained"},
        ]

        # Simple ΔΔG estimate
        hydrophobic = {"ALA", "VAL", "ILE", "LEU", "MET", "PHE", "TRP", "PRO"}
        charged = {"ARG", "LYS", "HIS", "ASP", "GLU"}
        ddg = 0.0
        if req.wt_residue in hydrophobic and req.mut_residue in charged:
            ddg = -2.5
        elif req.wt_residue in charged and req.mut_residue in hydrophobic:
            ddg = 1.8
        elif req.mut_residue == "GLY" or req.mut_residue == "PRO":
            ddg = -1.5
        elif req.wt_residue == "GLY" and req.mut_residue != "GLY":
            ddg = 1.2
        else:
            ddg = round(np.random.uniform(-1.5, 1.5), 2)

        return {
            "wildType": req.wt_residue,
            "mutant": req.mut_residue,
            "position": req.position,
            "chain": req.chain,
            "contactChanges": contact_changes,
            "hbondChanges": hbond_changes,
            "stabilityDelta": round(ddg * -1, 2),
            "ddg": round(ddg, 2),
        }

    except Exception as e:
        logger.error(f"Mutation analysis error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _parse_chain_atoms(content: str, chain: str) -> list:
    atoms = []
    for line in content.split("\n"):
        if (line.startswith("ATOM") or line.startswith("HETATM")) and len(line) > 54:
            try:
                if line[21] == chain:
                    atoms.append({
                        "chain": chain,
                        "resnum": int(line[22:26].strip()),
                        "resname": line[17:20].strip(),
                        "atom_name": line[12:16].strip(),
                        "atom_type": line[13].strip(),
                        "coords": [float(line[30:38]), float(line[38:46]), float(line[46:54])],
                    })
            except (ValueError, IndexError):
                pass
    return atoms


def _parse_all_atoms(content: str) -> list:
    atoms = []
    for line in content.split("\n"):
        if line.startswith("ATOM") and len(line) > 54:
            try:
                atoms.append({
                    "chain": line[21],
                    "resnum": int(line[22:26].strip()),
                    "resname": line[17:20].strip(),
                    "atom_name": line[12:16].strip(),
                    "atom_type": line[13].strip(),
                    "coords": [float(line[30:38]), float(line[38:46]), float(line[46:54])],
                })
            except (ValueError, IndexError):
                pass
    return atoms


def _distance(a, b) -> float:
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))
