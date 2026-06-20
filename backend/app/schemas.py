from typing import Any, Literal
from pydantic import BaseModel, EmailStr, Field


Role = Literal["admin", "doctor"]


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict[str, Any]


class UserCreate(BaseModel):
    name: str = Field(min_length=2)
    email: EmailStr
    password: str = Field(min_length=6)
    role: Role = "doctor"
    is_active: bool = True


class UserUpdate(BaseModel):
    name: str | None = None
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=6)
    role: Role | None = None
    is_active: bool | None = None


class UserOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str
    is_active: bool

    model_config = {"from_attributes": True}


class FieldDefinition(BaseModel):
    id: str
    type: Literal["text", "textarea", "number", "date", "select", "checkbox", "signature"]
    label: str
    required: bool = False
    options: list[str] = []
    order: int = 0


class TemplateCreate(BaseModel):
    name: str
    description: str = ""
    fields: list[FieldDefinition]


class TemplateUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    fields: list[FieldDefinition] | None = None


class TemplateOut(BaseModel):
    id: int
    name: str
    description: str
    fields: list[FieldDefinition]
    created_by_id: int


class PatientSessionCreate(BaseModel):
    patient_name: str
    patient_document: str = ""
    template_id: int


class PatientSessionOut(BaseModel):
    id: int
    patient_name: str
    patient_document: str
    patient_token: str
    status: str
    doctor_id: int
    template_id: int
    template_name: str


class PatientFormOut(BaseModel):
    id: int
    patient_name: str
    patient_document: str
    status: str
    template: TemplateOut


class ResponseCreate(BaseModel):
    answers: dict[str, Any]
    signature_data_url: str


class DocumentOut(BaseModel):
    id: int
    session_id: int
    pdf_url: str
    word_url: str
