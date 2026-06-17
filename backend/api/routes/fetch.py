"""
Structure fetching from RCSB PDB and AlphaFold DB.
Endpoints:
  GET  /fetch/pdb/{pdb_id}           — download PDB by 4-char ID
  GET  /fetch/alphafold/{uniprot_id} — download AlphaFold model
  POST /fetch/search                 — search RCSB full-text / by ID
"""
from __future__ import annotations

import asyncio
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException
from loguru import logger
from pydantic import BaseModel

router = APIRouter()

RCSB_FILE_BASE  = "https://files.rcsb.org/download"
RCSB_DATA_BASE  = "https://data.rcsb.org/rest/v1/core"
RCSB_SEARCH_URL = "https://search.rcsb.org/rcsbsearch/v2/query"
AF_FILE_BASE    = "https://alphafold.ebi.ac.uk/files"


# ── Pydantic models ────────────────────────────────────────────────────────────

class FetchResult(BaseModel):
    pdb_id: str
    filename: str
    content: str
    source: str            # 'rcsb' | 'alphafold'
    title: Optional[str]   = None
    organism: Optional[str] = None
    resolution: Optional[float] = None
    note: Optional[str] = None   # informational message (e.g. fragment merge result)


class SearchRequest(BaseModel):
    query: str
    limit: int = 10


class SearchResult(BaseModel):
    pdb_id: str
    title: str
    organism: Optional[str] = None
    resolution: Optional[float] = None
    year: Optional[int] = None


# ── RCSB PDB fetch ─────────────────────────────────────────────────────────────

@router.get("/pdb/{pdb_id}", response_model=FetchResult)
async def fetch_pdb(pdb_id: str):
    """Download a structure from RCSB PDB by 4-character ID."""
    pdb_id = pdb_id.strip().upper()
    if len(pdb_id) != 4 or not pdb_id.isalnum():
        raise HTTPException(status_code=400, detail="PDB ID must be exactly 4 alphanumeric characters")

    async with httpx.AsyncClient(timeout=30) as client:
        # Attempt PDB format first, fall back to mmCIF
        for ext, fmt in [(".pdb", "pdb"), (".cif", "cif")]:
            url = f"{RCSB_FILE_BASE}/{pdb_id}{ext}"
            try:
                resp = await client.get(url)
                if resp.status_code == 200:
                    content = resp.text
                    meta = await _rcsb_metadata(client, pdb_id)
                    return FetchResult(
                        pdb_id=pdb_id,
                        filename=f"{pdb_id}{ext}",
                        content=content,
                        source="rcsb",
                        title=meta.get("title"),
                        organism=meta.get("organism"),
                        resolution=meta.get("resolution"),
                    )
            except httpx.RequestError as exc:
                logger.warning(f"RCSB fetch ({url}): {exc}")

    raise HTTPException(status_code=404, detail=f"PDB entry '{pdb_id}' not found or temporarily unavailable")


# ── AlphaFold fetch ────────────────────────────────────────────────────────────

@router.get("/alphafold/{uniprot_id}", response_model=FetchResult)
async def fetch_alphafold(uniprot_id: str):
    """Download a predicted structure from AlphaFold DB by UniProt ID.

    Most entries are a single fragment (``AF-{uid}-F1-model_v{n}.pdb``). Very
    large proteins (>2700 residues) are split by AlphaFold into overlapping
    fragments F1, F2, F3, … (1400-residue windows, 200-residue stride). When we
    detect more than one fragment we stitch them into a single model and de-
    duplicate the overlapping residues (keeping the copy with the higher pLDDT,
    which AlphaFold stores in the B-factor column). The merged result carries a
    ``note`` describing what happened; if merging isn't possible we fall back to
    fragment 1 and say so.
    """
    uid = uniprot_id.strip().upper()

    async with httpx.AsyncClient(timeout=30) as client:
        # 1) Resolve the newest available model version using F1.
        version, f1_text = await _af_find_version(client, uid, fragment=1)
        if version is None or f1_text is None:
            raise HTTPException(
                status_code=404,
                detail=f"AlphaFold entry '{uid}' not found. Check that the UniProt ID is correct.",
            )

        # 2) Probe for additional fragments at the same version.
        fragments: list[tuple[int, str]] = [(1, f1_text)]
        frag_idx = 2
        while frag_idx <= 60:  # generous upper bound; AF rarely exceeds a handful
            text = await _af_fetch_fragment(client, uid, frag_idx, version)
            if text is None:
                break
            fragments.append((frag_idx, text))
            frag_idx += 1

        # 3) Single fragment — return as-is.
        if len(fragments) == 1:
            return FetchResult(
                pdb_id=uid,
                filename=f"AF-{uid}-v{version}.pdb",
                content=f1_text,
                source="alphafold",
                title=f"AlphaFold prediction — {uid} (model v{version})",
            )

        # 4) Multiple fragments — attempt to merge.
        try:
            merged, n_res = _merge_alphafold_fragments(fragments)
            note = (
                f"Merged {len(fragments)} AlphaFold fragments "
                f"(F1–F{fragments[-1][0]}) into a single model of {n_res} residues, "
                f"de-duplicating the 200-residue overlaps."
            )
            return FetchResult(
                pdb_id=uid,
                filename=f"AF-{uid}-v{version}-merged.pdb",
                content=merged,
                source="alphafold",
                title=f"AlphaFold prediction — {uid} (model v{version}, {len(fragments)} fragments merged)",
                note=note,
            )
        except Exception as exc:  # pragma: no cover - defensive
            logger.warning(f"AlphaFold fragment merge failed for {uid}: {exc}")
            return FetchResult(
                pdb_id=uid,
                filename=f"AF-{uid}-v{version}-F1.pdb",
                content=f1_text,
                source="alphafold",
                title=f"AlphaFold prediction — {uid} (model v{version})",
                note=(
                    f"This is a large protein split across {len(fragments)} AlphaFold "
                    f"fragments. Automatic merging failed, so only fragment 1 "
                    f"(residues 1–~1400) was loaded."
                ),
            )


async def _af_find_version(
    client: httpx.AsyncClient, uid: str, fragment: int
) -> tuple[Optional[int], Optional[str]]:
    """Return (version, text) for the newest available model version of a fragment."""
    for version in (4, 3, 2):
        text = await _af_fetch_fragment(client, uid, fragment, version)
        if text is not None:
            return version, text
    return None, None


async def _af_fetch_fragment(
    client: httpx.AsyncClient, uid: str, fragment: int, version: int
) -> Optional[str]:
    """Fetch a single AlphaFold fragment PDB; return text or None on 404/error."""
    url = f"{AF_FILE_BASE}/AF-{uid}-F{fragment}-model_v{version}.pdb"
    try:
        resp = await client.get(url)
        if resp.status_code == 200:
            return resp.text
    except httpx.RequestError as exc:
        logger.warning(f"AlphaFold fetch ({url}): {exc}")
    return None


def _merge_alphafold_fragments(fragments: list[tuple[int, str]]) -> tuple[str, int]:
    """Stitch overlapping AlphaFold fragments into one PDB model.

    AlphaFold fragments share a single global residue numbering, so the same
    residue number appearing in two fragments refers to the same residue. We
    keep, for each residue number, the copy whose mean B-factor (pLDDT) is
    highest, then re-emit all atoms in residue order with fresh serial numbers.

    Returns (merged_pdb_text, residue_count).
    """
    # resnum -> {"plddt": float, "lines": [atom lines]}
    best: dict[int, dict] = {}
    header_lines: list[str] = []

    for frag_no, text in fragments:
        # Group this fragment's atoms by residue number, tracking mean pLDDT.
        frag_res: dict[int, list[str]] = {}
        frag_plddt_sum: dict[int, float] = {}
        frag_plddt_n: dict[int, int] = {}

        for line in text.split("\n"):
            if frag_no == 1 and (line.startswith("HEADER") or line.startswith("TITLE")):
                header_lines.append(line)
            if not line.startswith("ATOM"):
                continue
            try:
                resnum = int(line[22:26])
                bfac = float(line[60:66]) if len(line) >= 66 and line[60:66].strip() else 0.0
            except (ValueError, IndexError):
                continue
            frag_res.setdefault(resnum, []).append(line)
            frag_plddt_sum[resnum] = frag_plddt_sum.get(resnum, 0.0) + bfac
            frag_plddt_n[resnum] = frag_plddt_n.get(resnum, 0) + 1

        for resnum, lines in frag_res.items():
            mean_plddt = frag_plddt_sum[resnum] / max(1, frag_plddt_n[resnum])
            if resnum not in best or mean_plddt > best[resnum]["plddt"]:
                best[resnum] = {"plddt": mean_plddt, "lines": lines}

    # Re-emit in residue order with fresh, sequential atom serials.
    out: list[str] = []
    out.append("REMARK   BioLens: merged AlphaFold fragments "
               f"({', '.join('F' + str(n) for n, _ in fragments)})")
    out.extend(header_lines)

    serial = 1
    for resnum in sorted(best.keys()):
        for line in best[resnum]["lines"]:
            # Rewrite the serial number (cols 7-11) to stay valid after merge.
            new_serial = f"{serial:>5}"
            line = line[:6] + new_serial + line[11:] if len(line) >= 11 else line
            out.append(line)
            serial += 1
    out.append("END")
    return "\n".join(out) + "\n", len(best)


# ── RCSB search ───────────────────────────────────────────────────────────────

@router.post("/search", response_model=list[SearchResult])
async def search_pdb(req: SearchRequest):
    """Search RCSB PDB by free text or exact PDB ID."""
    query = req.query.strip()
    if len(query) < 2:
        return []

    async with httpx.AsyncClient(timeout=15) as client:

        # Fast path — looks like a direct 4-char PDB ID
        if len(query) == 4 and query.isalnum():
            pdb_id = query.upper()
            meta = await _rcsb_metadata(client, pdb_id)
            if meta:
                return [SearchResult(
                    pdb_id=pdb_id,
                    title=meta.get("title", pdb_id),
                    organism=meta.get("organism"),
                    resolution=meta.get("resolution"),
                    year=meta.get("year"),
                )]

        # Full-text search via RCSB Search API v2
        payload = {
            "query": {
                "type": "terminal",
                "service": "full_text",
                "parameters": {"value": query},
            },
            "return_type": "entry",
            "request_options": {
                "paginate": {"start": 0, "rows": min(req.limit, 20)},
                "scoring_strategy": "combined",
                "sort": [{"sort_by": "score", "direction": "desc"}],
            },
        }

        try:
            resp = await client.post(RCSB_SEARCH_URL, json=payload, timeout=10)
            if resp.status_code != 200:
                logger.warning(f"RCSB search returned {resp.status_code}")
                return _curated_fallback(query)

            hits = resp.json().get("result_set", [])
            ids = [h["identifier"] for h in hits[: req.limit]]

            # Fetch metadata concurrently (cap to 8 to stay polite)
            tasks = [_rcsb_metadata(client, pid) for pid in ids[:8]]
            metas = await asyncio.gather(*tasks, return_exceptions=True)

            results: list[SearchResult] = []
            for pid, meta in zip(ids[:8], metas):
                if isinstance(meta, Exception) or not meta:
                    results.append(SearchResult(pdb_id=pid, title=pid))
                else:
                    results.append(SearchResult(
                        pdb_id=pid,
                        title=meta.get("title", pid),
                        organism=meta.get("organism"),
                        resolution=meta.get("resolution"),
                        year=meta.get("year"),
                    ))
            return results

        except Exception as exc:
            logger.warning(f"RCSB search failed: {exc}")
            return _curated_fallback(query)


# ── Helpers ───────────────────────────────────────────────────────────────────

async def _rcsb_metadata(client: httpx.AsyncClient, pdb_id: str) -> dict:
    """Fetch entry metadata from RCSB REST API."""
    try:
        resp = await client.get(f"{RCSB_DATA_BASE}/entry/{pdb_id}", timeout=8)
        if resp.status_code != 200:
            return {}
        data = resp.json()
        return {
            "title":      data.get("struct", {}).get("title"),
            "organism":   _extract_organism(data),
            "resolution": _extract_resolution(data),
            "year":       _extract_year(data),
        }
    except Exception:
        return {}


def _extract_organism(data: dict) -> Optional[str]:
    try:
        for entity in data.get("polymer_entities", []):
            for src in entity.get("rcsb_entity_source_organism", []):
                name = src.get("scientific_name")
                if name:
                    return name
    except Exception:
        pass
    return None


def _extract_resolution(data: dict) -> Optional[float]:
    try:
        vals = data.get("rcsb_entry_info", {}).get("resolution_combined", [])
        return float(vals[0]) if vals else None
    except Exception:
        return None


def _extract_year(data: dict) -> Optional[int]:
    try:
        date = data.get("rcsb_accession_info", {}).get("deposit_date", "")
        return int(date[:4]) if date else None
    except Exception:
        return None


# Curated list shown when the search API is unreachable (offline / throttled)
_CURATED: list[tuple] = [
    ("1CRN", "Crambin",                    "Crambe hispanica",           1.5,  1981),
    ("1UBQ", "Ubiquitin",                  "Homo sapiens",               1.8,  1987),
    ("1HHO", "Hemoglobin (oxy)",           "Homo sapiens",               2.1,  1984),
    ("1YCR", "MDM2–p53 complex",           "Homo sapiens",               2.6,  1996),
    ("2LZM", "Lysozyme T4",               "T4 bacteriophage",           1.7,  1987),
    ("1TIM", "Triosephosphate isomerase", "Gallus gallus",              2.5,  1975),
    ("1MBN", "Myoglobin",                  "Physeter catodon",           1.4,  1960),
    ("6LU7", "SARS-CoV-2 Mpro",           "SARS-CoV-2",                 2.16, 2020),
    ("7BZ5", "Spike glycoprotein (S2P)",  "SARS-CoV-2",                 3.25, 2020),
    ("3J3Q", "70S ribosome",               "Thermus thermophilus",       2.1,  2013),
    ("1AON", "GroEL–GroES chaperonin",    "Escherichia coli",           2.8,  1997),
    ("1GFL", "Green fluorescent protein", "Aequorea victoria",          1.9,  1996),
]


def _curated_fallback(query: str) -> list[SearchResult]:
    q = query.lower()
    filtered = [
        SearchResult(pdb_id=p, title=t, organism=o, resolution=r, year=y)
        for p, t, o, r, y in _CURATED
        if q in p.lower() or q in t.lower() or (o and q in o.lower())
    ]
    return filtered[:8] if filtered else [
        SearchResult(pdb_id=p, title=t, organism=o, resolution=r, year=y)
        for p, t, o, r, y in _CURATED[:6]
    ]
