import base64
import json
from io import BytesIO
from pathlib import Path

from docx import Document
from docx.shared import Inches
from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from .models import FormResponse, PatientSession

DOCUMENT_DIR = Path("generated_documents")
DOCUMENT_DIR.mkdir(exist_ok=True)


def _signature_bytes(data_url: str) -> bytes:
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    return base64.b64decode(data_url)


def _ordered_fields(session: PatientSession) -> list[dict]:
    fields = json.loads(session.template.fields_json)
    return sorted(fields, key=lambda field: field.get("order", 0))


def _answer_text(value):
    if isinstance(value, list):
        return ", ".join(str(item) for item in value)
    if isinstance(value, bool):
        return "Sí" if value else "No"
    return "" if value is None else str(value)


def generate_documents(session: PatientSession, response: FormResponse) -> tuple[str, str]:
    answers = json.loads(response.answers_json)
    fields = _ordered_fields(session)
    base_name = f"session_{session.id}"
    word_path = DOCUMENT_DIR / f"{base_name}.docx"
    pdf_path = DOCUMENT_DIR / f"{base_name}.pdf"
    signature = _signature_bytes(response.signature_data_url)

    doc = Document()
    doc.add_heading(session.template.name, 0)
    doc.add_paragraph(f"Paciente: {session.patient_name}")
    doc.add_paragraph(f"Documento: {session.patient_document or 'No registrado'}")
    doc.add_paragraph(f"Médico: {session.doctor.name}")
    doc.add_paragraph(f"Fecha: {response.created_at.strftime('%Y-%m-%d %H:%M')}")
    doc.add_heading("Respuestas", level=1)
    for field in fields:
        if field["type"] == "signature":
            continue
        doc.add_paragraph(f"{field['label']}: {_answer_text(answers.get(field['id']))}")
    doc.add_heading("Firma del paciente", level=1)
    doc.add_picture(BytesIO(signature), width=Inches(3))
    doc.save(word_path)

    pdf = canvas.Canvas(str(pdf_path), pagesize=letter)
    width, height = letter
    y = height - 50
    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(50, y, session.template.name[:80])
    y -= 34
    pdf.setFont("Helvetica", 10)
    for line in [
        f"Paciente: {session.patient_name}",
        f"Documento: {session.patient_document or 'No registrado'}",
        f"Médico: {session.doctor.name}",
        f"Fecha: {response.created_at.strftime('%Y-%m-%d %H:%M')}",
    ]:
        pdf.drawString(50, y, line[:100])
        y -= 18
    y -= 8
    pdf.setFont("Helvetica-Bold", 12)
    pdf.drawString(50, y, "Respuestas")
    y -= 22
    pdf.setFont("Helvetica", 10)
    for field in fields:
        if field["type"] == "signature":
            continue
        text = f"{field['label']}: {_answer_text(answers.get(field['id']))}"
        for start in range(0, len(text), 95):
            if y < 110:
                pdf.showPage()
                y = height - 50
                pdf.setFont("Helvetica", 10)
            pdf.drawString(50, y, text[start : start + 95])
            y -= 16
    if y < 180:
        pdf.showPage()
        y = height - 50
    pdf.setFont("Helvetica-Bold", 12)
    pdf.drawString(50, y, "Firma del paciente")
    y -= 105
    pdf.drawImage(ImageReader(BytesIO(signature)), 50, y, width=220, height=90, mask="auto")
    pdf.save()
    return str(pdf_path), str(word_path)
