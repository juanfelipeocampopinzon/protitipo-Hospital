import json
from sqlalchemy.orm import Session

from .auth import hash_password
from .models import FormTemplate, User


def seed_data(db: Session):
    admin = db.query(User).filter(User.email == "admin@demo.com").first()
    if not admin:
        admin = User(
            name="Administrador Demo",
            email="admin@demo.com",
            password_hash=hash_password("admin123"),
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.flush()

    doctor = db.query(User).filter(User.email == "medico@demo.com").first()
    if not doctor:
        doctor = User(
            name="Dra. Demo",
            email="medico@demo.com",
            password_hash=hash_password("medico123"),
            role="doctor",
            is_active=True,
        )
        db.add(doctor)

    fields = [
        {
            "id": "acepta_atencion",
            "type": "checkbox",
            "label": "Acepto recibir la atencion medica indicada por el profesional de salud.",
            "required": True,
            "options": [],
            "order": 1,
        },
        {
            "id": "acepta_datos",
            "type": "checkbox",
            "label": "Autorizo el tratamiento de mis datos personales para fines asistenciales y administrativos.",
            "required": True,
            "options": [],
            "order": 2,
        },
        {
            "id": "acepta_documento",
            "type": "checkbox",
            "label": "Entiendo que este documento es una prueba del prototipo y sera reemplazado por la plantilla oficial.",
            "required": True,
            "options": [],
            "order": 3,
        },
        {
            "id": "observaciones",
            "type": "textarea",
            "label": "Observaciones del paciente",
            "required": False,
            "options": [],
            "order": 4,
        },
        {
            "id": "firma",
            "type": "signature",
            "label": "Firma del paciente",
            "required": True,
            "options": [],
            "order": 5,
        },
    ]
    template = db.query(FormTemplate).filter(FormTemplate.name == "Consentimiento informado").first()
    if not template:
        db.add(
            FormTemplate(
                name="Consentimiento informado",
                description="Plantilla inventada para demo mientras se recibe el formato oficial.",
                fields_json=json.dumps(fields),
                created_by_id=admin.id,
            )
        )
    else:
        template.description = "Plantilla inventada para demo mientras se recibe el formato oficial."
        template.fields_json = json.dumps(fields)
    db.commit()
