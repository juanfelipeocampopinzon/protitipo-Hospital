import json
import secrets
from datetime import datetime
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from .auth import create_access_token, current_user, hash_password, require_admin, require_doctor_or_admin, verify_password
from .database import Base, SessionLocal, engine, get_db
from .documents import generate_documents
from .models import FormResponse, FormTemplate, GeneratedDocument, PatientSession, User
from .schemas import (
    DocumentOut,
    LoginRequest,
    PatientFormOut,
    PatientSessionCreate,
    PatientSessionOut,
    ResponseCreate,
    TemplateCreate,
    TemplateOut,
    TemplateUpdate,
    TokenResponse,
    UserCreate,
    UserOut,
    UserUpdate,
)
from .seed import seed_data

app = FastAPI(title="Prototipo Médico Local")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_data(db)
    finally:
        db.close()


def user_dict(user: User):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role, "is_active": user.is_active}


def template_out(template: FormTemplate) -> TemplateOut:
    return TemplateOut(
        id=template.id,
        name=template.name,
        description=template.description,
        fields=json.loads(template.fields_json),
        created_by_id=template.created_by_id,
    )


def session_out(session: PatientSession) -> PatientSessionOut:
    return PatientSessionOut(
        id=session.id,
        patient_name=session.patient_name,
        patient_document=session.patient_document,
        patient_token=session.patient_token,
        status=session.status,
        doctor_id=session.doctor_id,
        template_id=session.template_id,
        template_name=session.template.name,
    )


@app.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Credenciales inválidas")
    return TokenResponse(access_token=create_access_token(user), user=user_dict(user))


@app.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@app.get("/users", response_model=list[UserOut])
def list_users(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return db.query(User).order_by(User.id).all()


@app.post("/users", response_model=UserOut)
def create_user(payload: UserCreate, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="El correo ya existe")
    user = User(
        name=payload.name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.patch("/users/{user_id}", response_model=UserOut)
def update_user(user_id: int, payload: UserUpdate, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    for key, value in payload.model_dump(exclude_unset=True).items():
        if key == "password":
            user.password_hash = hash_password(value)
        else:
            setattr(user, key, value)
    db.commit()
    db.refresh(user)
    return user


@app.get("/form-templates", response_model=list[TemplateOut])
def list_templates(_: User = Depends(require_doctor_or_admin), db: Session = Depends(get_db)):
    return [template_out(template) for template in db.query(FormTemplate).order_by(FormTemplate.id.desc()).all()]


@app.post("/form-templates", response_model=TemplateOut)
def create_template(payload: TemplateCreate, user: User = Depends(require_doctor_or_admin), db: Session = Depends(get_db)):
    template = FormTemplate(
        name=payload.name,
        description=payload.description,
        fields_json=json.dumps([field.model_dump() for field in payload.fields]),
        created_by_id=user.id,
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return template_out(template)


@app.patch("/form-templates/{template_id}", response_model=TemplateOut)
def update_template(template_id: int, payload: TemplateUpdate, _: User = Depends(require_doctor_or_admin), db: Session = Depends(get_db)):
    template = db.get(FormTemplate, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    data = payload.model_dump(exclude_unset=True)
    if "fields" in data and data["fields"] is not None:
        template.fields_json = json.dumps(data.pop("fields"))
    for key, value in data.items():
        setattr(template, key, value)
    template.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(template)
    return template_out(template)


@app.post("/patient-sessions", response_model=PatientSessionOut)
def create_patient_session(payload: PatientSessionCreate, user: User = Depends(require_doctor_or_admin), db: Session = Depends(get_db)):
    template = db.get(FormTemplate, payload.template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    session = PatientSession(
        patient_name=payload.patient_name,
        patient_document=payload.patient_document,
        patient_token=secrets.token_urlsafe(18),
        doctor_id=user.id,
        template_id=template.id,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session_out(session)


@app.get("/patient-sessions", response_model=list[PatientSessionOut])
def list_patient_sessions(user: User = Depends(require_doctor_or_admin), db: Session = Depends(get_db)):
    query = db.query(PatientSession)
    if user.role == "doctor":
        query = query.filter(PatientSession.doctor_id == user.id)
    return [session_out(session) for session in query.order_by(PatientSession.id.desc()).all()]


@app.get("/patient-sessions/{session_id}", response_model=PatientSessionOut)
def get_patient_session(session_id: int, user: User = Depends(require_doctor_or_admin), db: Session = Depends(get_db)):
    session = db.get(PatientSession, session_id)
    if not session or (user.role == "doctor" and session.doctor_id != user.id):
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    return session_out(session)


@app.get("/patient-forms/{token}", response_model=PatientFormOut)
def get_patient_form(token: str, db: Session = Depends(get_db)):
    session = db.query(PatientSession).filter(PatientSession.patient_token == token).first()
    if not session:
        raise HTTPException(status_code=404, detail="Formulario no encontrado")
    return PatientFormOut(
        id=session.id,
        patient_name=session.patient_name,
        patient_document=session.patient_document,
        status=session.status,
        template=template_out(session.template),
    )


@app.post("/patient-sessions/{session_id}/responses")
def submit_response(session_id: int, payload: ResponseCreate, db: Session = Depends(get_db)):
    session = db.get(PatientSession, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    if session.status == "submitted":
        raise HTTPException(status_code=400, detail="Este formulario ya fue enviado")
    fields = json.loads(session.template.fields_json)
    missing = []
    for field in fields:
        if field.get("required") and field["type"] != "signature" and not payload.answers.get(field["id"]):
            missing.append(field["label"])
    if not payload.signature_data_url:
        missing.append("Firma del paciente")
    if missing:
        raise HTTPException(status_code=422, detail=f"Faltan campos obligatorios: {', '.join(missing)}")
    response = FormResponse(
        session_id=session.id,
        answers_json=json.dumps(payload.answers),
        signature_data_url=payload.signature_data_url,
    )
    session.status = "submitted"
    session.submitted_at = datetime.utcnow()
    db.add(response)
    db.commit()
    return {"message": "Formulario enviado correctamente"}


@app.post("/patient-sessions/{session_id}/generate-documents", response_model=DocumentOut)
def create_documents(session_id: int, user: User = Depends(require_doctor_or_admin), db: Session = Depends(get_db)):
    session = db.get(PatientSession, session_id)
    if not session or (user.role == "doctor" and session.doctor_id != user.id):
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    response = db.query(FormResponse).filter(FormResponse.session_id == session.id).first()
    if not response:
        raise HTTPException(status_code=400, detail="El paciente aún no ha enviado respuestas")
    existing = db.query(GeneratedDocument).filter(GeneratedDocument.session_id == session.id).first()
    pdf_path, word_path = generate_documents(session, response)
    if existing:
        existing.pdf_path = pdf_path
        existing.word_path = word_path
        document = existing
    else:
        document = GeneratedDocument(session_id=session.id, pdf_path=pdf_path, word_path=word_path)
        db.add(document)
    db.commit()
    db.refresh(document)
    return DocumentOut(
        id=document.id,
        session_id=session.id,
        pdf_url=f"/documents/{document.id}/pdf",
        word_url=f"/documents/{document.id}/word",
    )


@app.get("/documents/{document_id}/pdf")
def download_pdf(document_id: int, db: Session = Depends(get_db)):
    document = db.get(GeneratedDocument, document_id)
    if not document or not Path(document.pdf_path).exists():
        raise HTTPException(status_code=404, detail="PDF no encontrado")
    return FileResponse(document.pdf_path, media_type="application/pdf", filename=Path(document.pdf_path).name)


@app.get("/documents/{document_id}/word")
def download_word(document_id: int, db: Session = Depends(get_db)):
    document = db.get(GeneratedDocument, document_id)
    if not document or not Path(document.word_path).exists():
        raise HTTPException(status_code=404, detail="Word no encontrado")
    return FileResponse(
        document.word_path,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        filename=Path(document.word_path).name,
    )
