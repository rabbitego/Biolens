"""
AI assistant for structural biology questions.
Uses local Ollama if available, otherwise falls back to rule-based answers.
"""
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from loguru import logger
import httpx

router = APIRouter()

OLLAMA_URL = "http://localhost:11434/api/generate"
OLLAMA_MODEL = "llama3.2"


class AskRequest(BaseModel):
    question: str
    context: dict = {}


class AskResponse(BaseModel):
    answer: str


SYSTEM_PROMPT = """You are BioLens AI — an expert structural biologist assistant embedded in BioLens, 
a professional protein structure analysis application. You help researchers understand:
- Protein structure and function
- Structural alignment results (TM-score, RMSD)
- Interface analysis (BSA, H-bonds, salt bridges)
- Mutation effects (ΔΔG, stability changes)
- Binding pocket analysis
- AlphaFold confidence scores (pLDDT)
- Deep learning predictions (ESM-2, stability, GO terms)

Be concise, scientifically accurate, and use standard biochemistry terminology.
When given structure data in the context, reference it specifically in your answer.
"""


@router.post("/ask", response_model=AskResponse)
async def ask_ai(req: AskRequest):
    # Build context string
    ctx_parts = []
    if req.context.get("structureA"):
        sa = req.context["structureA"]
        ctx_parts.append(
            f"Structure A: {sa.get('name', 'Unknown')}, "
            f"{sa.get('residueCount', '?')} residues, "
            f"{sa.get('chainCount', '?')} chains"
        )
    if req.context.get("structureB"):
        sb = req.context["structureB"]
        ctx_parts.append(
            f"Structure B: {sb.get('name', 'Unknown')}, "
            f"{sb.get('residueCount', '?')} residues"
        )
    if req.context.get("alignmentResult"):
        ar = req.context["alignmentResult"]
        ctx_parts.append(
            f"Alignment: TM-score={ar.get('tmScore', '?'):.3f}, "
            f"RMSD={ar.get('rmsd', '?'):.2f}Å, "
            f"Seq.Identity={ar.get('seqIdentity', '?'):.1f}%"
        )

    context_str = "\n".join(ctx_parts)
    prompt = f"{context_str}\n\nUser question: {req.question}" if context_str else req.question

    # Try Ollama first
    try:
        answer = await _ask_ollama(prompt)
        if answer:
            return AskResponse(answer=answer)
    except Exception as e:
        logger.debug(f"Ollama not available: {e}")

    # Rule-based fallback
    answer = _rule_based_answer(req.question, req.context)
    return AskResponse(answer=answer)


async def _ask_ollama(prompt: str) -> Optional[str]:
    """Query local Ollama instance."""
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.post(OLLAMA_URL, json={
            "model": OLLAMA_MODEL,
            "prompt": f"{SYSTEM_PROMPT}\n\n{prompt}",
            "stream": False,
        })
        if response.status_code == 200:
            return response.json().get("response", "").strip()
    return None


def _rule_based_answer(question: str, context: dict) -> str:
    """Intelligent rule-based responses when no LLM is available."""
    q = question.lower()

    # TM-score
    if "tm" in q or "tm-score" in q or "tmscore" in q:
        ar = context.get("alignmentResult", {})
        tm = ar.get("tmScore", None)
        if tm:
            if tm > 0.5:
                interpretation = f"TM-score of {tm:.3f} indicates these proteins share the **same global fold** (threshold >0.5). They are likely structural homologs even if sequence identity is low."
            else:
                interpretation = f"TM-score of {tm:.3f} is below 0.5, suggesting these proteins likely have **different folds**. The structural similarity may be coincidental."
            return interpretation
        return ("TM-score ranges from 0 to 1. Values >0.5 indicate structural homologs with the same global fold. "
                "Values <0.17 are random similarity. It is sequence-length independent, unlike RMSD.")

    # RMSD
    if "rmsd" in q:
        ar = context.get("alignmentResult", {})
        rmsd = ar.get("rmsd", None)
        if rmsd:
            quality = "excellent" if rmsd < 1 else "good" if rmsd < 2 else "moderate" if rmsd < 3 else "poor"
            return (f"RMSD of {rmsd:.2f}Å represents {quality} structural similarity. "
                    f"RMSD < 1Å = near-identical, 1-2Å = highly similar, 2-4Å = same family, >4Å = different conformations or folds. "
                    f"Unlike TM-score, RMSD is sensitive to outliers and structure length.")
        return ("RMSD (Root Mean Square Deviation) measures average Cα displacement after superposition. "
                "Lower is better: <1Å excellent, 1–2Å good, >4Å poor.")

    # Stability / DDG
    if "stab" in q or "ddg" in q or "fold" in q or "energy" in q:
        return ("Protein stability is quantified as folding free energy ΔG (kcal/mol). "
                "More negative ΔG = more stable. ΔΔG for mutations: negative = destabilizing, positive = stabilizing. "
                "Most single point mutations change stability by ±2 kcal/mol. "
                "Proline and glycine substitutions have the largest structural effects.")

    # Interface / BSA
    if "interface" in q or "bsa" in q or "buried" in q:
        ia = context.get("interfaceAnalysis", {})
        bsa = ia.get("buriedSurfaceArea", None)
        if bsa:
            interaction = "strong" if bsa > 1500 else "moderate" if bsa > 800 else "weak"
            return (f"Buried Surface Area (BSA) of {bsa:.0f}Å² indicates a {interaction} protein-protein interaction. "
                    f"Typical antibody-antigen interfaces are 1500–3000Å². "
                    f"Core residues (>40% buried) are the key energetic contributors.")
        return ("Buried Surface Area (BSA) = (SASA_A + SASA_B - SASA_complex)/2. "
                ">1500Å² = strong interaction, 800–1500Å² = moderate, <800Å² = weak or crystal contact.")

    # Pocket / drug
    if "pocket" in q or "drug" in q or "ligand" in q or "binding site" in q:
        return ("Druggable binding pockets typically have: Volume 200–2000Å³, hydrophobic lining, "
                "enclosed geometry (not flat surface), and multiple H-bond donors/acceptors. "
                "The Lipinski Rule of 5 guides drug-likeness. "
                "High-scoring pockets (>0.7) are good starting points for virtual screening.")

    # pLDDT / AlphaFold
    if "plddt" in q or "alphafold" in q or "confidence" in q:
        return ("AlphaFold pLDDT confidence: >90 = very high (backbone reliable), "
                "70–90 = confident, 50–70 = low confidence (may be flexible or disordered), "
                "<50 = very low (likely intrinsically disordered). "
                "Use pLDDT-colored structures for molecular replacement and functional inference.")

    # Hydrogen bonds
    if "hbond" in q or "hydrogen" in q:
        return ("Hydrogen bonds in protein interfaces: N–H···O, O–H···O, N–H···N bonds with distance <3.5Å and angle >120°. "
                "Backbone H-bonds stabilize secondary structure. "
                "Interface H-bonds contribute ~1–3 kcal/mol each to binding affinity. "
                "Buried H-bonds in hydrophobic cores are especially stabilizing.")

    # ESM / embedding
    if "esm" in q or "embedding" in q or "deep learning" in q or "model" in q:
        return ("ESM-2 (Evolutionary Scale Modeling) is a protein language model trained on 250M sequences. "
                "The 650M-parameter version achieves state-of-the-art on structure prediction tasks. "
                "Embeddings capture evolutionary, structural, and functional information. "
                "Used here for stability prediction (linear probing) and function annotation (MLP head).")

    # Generic fallback
    sa = context.get("structureA", {})
    if sa:
        return (f"Based on the loaded structure '{sa.get('name', 'Unknown')}' with "
                f"{sa.get('residueCount', '?')} residues across {sa.get('chainCount', '?')} chains: "
                f"I recommend using the Alignment module to compare structures, the Interface module for "
                f"protein-protein contacts, and the AI/DL panel for stability and function predictions. "
                f"Ask me about TM-score, RMSD, BSA, pLDDT, or specific residues.")
    return ("BioLens AI assistant. I can explain: TM-score & RMSD (alignment), "
            "BSA & H-bonds (interface), ΔΔG (mutations), pLDDT (AlphaFold confidence), "
            "pocket druggability, and ESM-2 deep learning predictions. "
            "Load a structure and ask me anything!")
