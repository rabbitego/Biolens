"""
Report generation: PDF, PNG, SVG using ReportLab and Matplotlib.
"""
import io
import time
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional, Any
from loguru import logger

router = APIRouter()


class ReportRequest(BaseModel):
    type: str  # full | alignment | interface | screenshot | json
    structureA: Optional[dict] = None
    structureB: Optional[dict] = None
    alignment: Optional[dict] = None
    interface: Optional[dict] = None
    pockets: Optional[list] = None


@router.post("/generate")
async def generate_report(req: ReportRequest):
    try:
        pdf_bytes = _build_pdf(req)
        return StreamingResponse(
            io.BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=biolens-report-{int(time.time())}.pdf"},
        )
    except Exception as e:
        logger.error(f"Report generation error: {e}")
        # Return a minimal PDF
        pdf_bytes = _minimal_pdf(str(e))
        return StreamingResponse(io.BytesIO(pdf_bytes), media_type="application/pdf")


def _build_pdf(req: ReportRequest) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.lib import colors
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
        HRFlowable, KeepTogether
    )
    from reportlab.lib.colors import HexColor

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=2*cm, rightMargin=2*cm,
        topMargin=2*cm, bottomMargin=2*cm,
    )

    # Colors
    VIOLET = HexColor("#7c3aed")
    CYAN   = HexColor("#06b6d4")
    DARK   = HexColor("#0d0d18")
    LIGHT  = HexColor("#e8e8f5")
    MUTED  = HexColor("#9898b8")

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("Title", parent=styles["Title"],
        textColor=VIOLET, fontSize=22, spaceAfter=4)
    subtitle_style = ParagraphStyle("Subtitle", parent=styles["Normal"],
        textColor=MUTED, fontSize=10, spaceAfter=12)
    h2_style = ParagraphStyle("H2", parent=styles["Heading2"],
        textColor=VIOLET, fontSize=13, spaceBefore=14, spaceAfter=6)
    body_style = ParagraphStyle("Body", parent=styles["Normal"],
        textColor=colors.black, fontSize=9, leading=14)
    kv_style = ParagraphStyle("KV", parent=styles["Normal"],
        textColor=colors.black, fontSize=9, leading=13)

    story = []

    # ── Header ────────────────────────────────────────────────────────────────
    story.append(Paragraph("BioLens Analysis Report", title_style))
    story.append(Paragraph("Structural Biology & Bioinformatics", subtitle_style))
    story.append(Paragraph(f"Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}", subtitle_style))
    story.append(HRFlowable(width="100%", thickness=1, color=VIOLET))
    story.append(Spacer(1, 0.4*cm))

    # ── Structure A ───────────────────────────────────────────────────────────
    if req.structureA:
        sa = req.structureA
        story.append(Paragraph("Structure A", h2_style))
        data = [
            ["Property", "Value"],
            ["Name", sa.get("name", "—")],
            ["Residues", str(sa.get("residueCount", "—"))],
            ["Chains", str(sa.get("chainCount", "—"))],
            ["Atoms", str(sa.get("atomCount", "—"))],
            ["Resolution", f"{sa.get('resolution', '—')} Å" if sa.get("resolution") else "—"],
            ["Molecular Weight", f"{sa.get('molecularWeight', 0):.0f} Da" if sa.get("molecularWeight") else "—"],
        ]
        if sa.get("secondaryStructure"):
            ss = sa["secondaryStructure"]
            data += [
                ["Helix", f"{ss.get('helixPct', 0):.1f}%"],
                ["Sheet", f"{ss.get('sheetPct', 0):.1f}%"],
                ["Loop",  f"{ss.get('loopPct',  0):.1f}%"],
            ]
        story.append(_make_table(data, VIOLET))
        story.append(Spacer(1, 0.3*cm))

    # ── Structure B ───────────────────────────────────────────────────────────
    if req.structureB:
        sb = req.structureB
        story.append(Paragraph("Structure B", h2_style))
        data = [
            ["Property", "Value"],
            ["Name", sb.get("name", "—")],
            ["Residues", str(sb.get("residueCount", "—"))],
            ["Chains", str(sb.get("chainCount", "—"))],
        ]
        story.append(_make_table(data, CYAN))
        story.append(Spacer(1, 0.3*cm))

    # ── Alignment ─────────────────────────────────────────────────────────────
    if req.alignment:
        al = req.alignment
        story.append(Paragraph("Structural Alignment Results", h2_style))

        tm = al.get("tmScore", 0)
        rmsd = al.get("rmsd", 0)
        tm_interp = "Same fold (structural homologs)" if tm > 0.5 else "Likely different folds"
        rmsd_interp = "Excellent" if rmsd < 1 else "Good" if rmsd < 2 else "Moderate" if rmsd < 4 else "Poor"

        data = [
            ["Metric", "Value", "Interpretation"],
            ["TM-Score", f"{tm:.4f}", tm_interp],
            ["RMSD", f"{rmsd:.3f} Å", rmsd_interp],
            ["Aligned Residues", str(al.get("alignedResidues", "—")), ""],
            ["Sequence Identity", f"{al.get('seqIdentity', 0):.1f}%", ""],
        ]
        story.append(_make_table(data, VIOLET, col_widths=[5*cm, 4*cm, 7*cm]))
        story.append(Spacer(1, 0.2*cm))
        story.append(Paragraph(
            "<b>Note:</b> TM-score > 0.5 indicates the same overall fold regardless of sequence similarity. "
            "RMSD measures average Cα displacement after optimal superposition.",
            body_style
        ))
        story.append(Spacer(1, 0.3*cm))

    # ── Interface ─────────────────────────────────────────────────────────────
    if req.interface:
        iface = req.interface
        story.append(Paragraph("Interface Analysis", h2_style))
        data = [
            ["Metric", "Value"],
            ["Buried Surface Area", f"{iface.get('buriedSurfaceArea', 0):.1f} Å²"],
            ["Interface Residues", str(len(iface.get("interfaceResidues", [])))],
            ["Core Residues", str(len(iface.get("coreResidues", [])))],
            ["Rim Residues", str(len(iface.get("rimResidues", [])))],
            ["H-Bonds", str(len(iface.get("hbonds", [])))],
            ["Salt Bridges", str(len(iface.get("saltBridges", [])))],
        ]
        story.append(_make_table(data, CYAN))
        story.append(Spacer(1, 0.3*cm))

    # ── Pockets ───────────────────────────────────────────────────────────────
    if req.pockets and len(req.pockets) > 0:
        story.append(Paragraph("Binding Pocket Analysis", h2_style))
        data = [["Pocket", "Volume (Å³)", "Score", "Drug-like", "Residues"]]
        for p in req.pockets[:5]:
            data.append([
                f"Pocket {p.get('id', '?')}",
                f"{p.get('volume', 0):.1f}",
                f"{p.get('score', 0):.3f}",
                "Yes" if p.get("isDrugLike") else "No",
                str(len(p.get("residues", []))),
            ])
        story.append(_make_table(data, VIOLET, col_widths=[3*cm, 3.5*cm, 3*cm, 2.5*cm, 4*cm]))

    # ── Footer ────────────────────────────────────────────────────────────────
    story.append(Spacer(1, 1*cm))
    story.append(HRFlowable(width="100%", thickness=0.5, color=MUTED))
    story.append(Spacer(1, 0.2*cm))
    story.append(Paragraph(
        "Generated by BioLens v0.1.0 · 3D visualization powered by Mol* · "
        "Alignments: TM-align (Zhang & Skolnick, 2005) · DL: ESM-2 (Lin et al., 2023)",
        ParagraphStyle("Footer", parent=styles["Normal"], textColor=MUTED, fontSize=7, alignment=1)
    ))

    doc.build(story)
    return buf.getvalue()


def _make_table(data: list, accent_color, col_widths=None) -> "Table":
    from reportlab.platypus import Table, TableStyle
    from reportlab.lib import colors
    from reportlab.lib.units import cm

    if col_widths is None:
        col_widths = [5*cm, 11*cm] if len(data[0]) == 2 else None

    t = Table(data, colWidths=col_widths)
    t.setStyle(TableStyle([
        ("BACKGROUND",  (0, 0), (-1, 0), accent_color),
        ("TEXTCOLOR",   (0, 0), (-1, 0), colors.white),
        ("FONTNAME",    (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE",    (0, 0), (-1, 0), 9),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5fa")]),
        ("FONTSIZE",    (0, 1), (-1, -1), 8),
        ("GRID",        (0, 0), (-1, -1), 0.4, colors.HexColor("#ccccdd")),
        ("ALIGN",       (0, 0), (-1, -1), "LEFT"),
        ("VALIGN",      (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING",  (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
    ]))
    return t


def _minimal_pdf(error: str) -> bytes:
    """Fallback minimal PDF when ReportLab fails."""
    content = f"""%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/MediaBox[0 0 595 842]/Parent 2 0 R/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 80>>stream
BT /F1 12 Tf 50 800 Td (BioLens Report - Error: {error[:40]}) Tj ET
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
xref
0 6
0000000000 65535 f 
trailer<</Size 6/Root 1 0 R>>
startxref 0
%%EOF"""
    return content.encode()
