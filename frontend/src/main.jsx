import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import SignaturePad from "signature_pad";
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Download,
  FilePlus2,
  FileText,
  LogOut,
  PenLine,
  Plus,
  Save,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import "./styles.css";

const API_URL = "http://localhost:8000";
const FIELD_TYPES = [
  ["text", "Texto corto"],
  ["textarea", "Texto largo"],
  ["number", "Número"],
  ["date", "Fecha"],
  ["select", "Selección única"],
  ["checkbox", "Casilla"],
  ["signature", "Firma"],
];

function api(path, options = {}) {
  const token = localStorage.getItem("token");
  return fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  }).then(async (response) => {
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || "Error de comunicación");
    }
    return response.json();
  });
}

function useAuth() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const login = async (email, password) => {
    const data = await api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    localStorage.setItem("token", data.access_token);
    localStorage.setItem("user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  };
  return { user, login, logout };
}

function Shell({ auth, children }) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><Shield size={26} /> MedFirma</div>
        {auth.user && (
          <>
            <div className="identity">
              <strong>{auth.user.name}</strong>
              <span>{auth.user.role === "admin" ? "Administrador" : "Médico"}</span>
            </div>
            <nav>
              {auth.user.role === "admin" && <Link to="/admin"><Users size={18} /> Administración</Link>}
              <Link to="/doctor"><ClipboardList size={18} /> Formularios</Link>
            </nav>
            <button className="ghost full" onClick={auth.logout}><LogOut size={18} /> Salir</button>
          </>
        )}
      </aside>
      <main className="content">{children}</main>
    </div>
  );
}

function Protected({ auth, role, children }) {
  if (!auth.user) return <Navigate to="/login" replace />;
  if (role && auth.user.role !== role) return <Navigate to="/doctor" replace />;
  return children;
}

function Login({ auth }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@demo.com");
  const [password, setPassword] = useState("admin123");
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const user = await auth.login(email, password);
      navigate(user.role === "admin" ? "/admin" : "/doctor");
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <div className="login-screen">
      <form className="login-panel" onSubmit={submit}>
        <div className="brand big"><Shield size={32} /> MedFirma</div>
        <h1>Ingreso al prototipo</h1>
        <label>Correo<input value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Contraseña<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <button><Shield size={18} /> Entrar</button>
        <div className="demo-accounts">
          <button type="button" className="ghost" onClick={() => { setEmail("admin@demo.com"); setPassword("admin123"); }}>Admin demo</button>
          <button type="button" className="ghost" onClick={() => { setEmail("medico@demo.com"); setPassword("medico123"); }}>Médico demo</button>
        </div>
      </form>
    </div>
  );
}

function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [message, setMessage] = useState("");
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "medico123", role: "doctor", is_active: true });

  const load = async () => {
    const [usersData, templatesData] = await Promise.all([api("/users"), api("/form-templates")]);
    setUsers(usersData);
    setTemplates(templatesData);
  };
  useEffect(() => { load().catch((err) => setMessage(err.message)); }, []);

  const createUser = async (event) => {
    event.preventDefault();
    await api("/users", { method: "POST", body: JSON.stringify(newUser) });
    setNewUser({ name: "", email: "", password: "medico123", role: "doctor", is_active: true });
    setMessage("Usuario creado");
    load();
  };
  const toggleUser = async (user) => {
    await api(`/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ is_active: !user.is_active }) });
    load();
  };

  return (
    <div className="page-grid">
      <section className="page-header">
        <h1>Administración</h1>
        <p>Usuarios médicos, estados de acceso y plantillas disponibles.</p>
      </section>
      <section className="panel">
        <h2><UserPlus size={20} /> Nuevo usuario</h2>
        <form className="grid-form" onSubmit={createUser}>
          <input placeholder="Nombre" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} required />
          <input placeholder="Correo" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
          <input placeholder="Contraseña" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required />
          <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
            <option value="doctor">Médico</option>
            <option value="admin">Administrador</option>
          </select>
          <button><Plus size={18} /> Crear</button>
        </form>
        {message && <p className="success">{message}</p>}
      </section>
      <section className="panel">
        <h2><Users size={20} /> Usuarios</h2>
        <div className="table-list">
          {users.map((user) => (
            <div className="row" key={user.id}>
              <div><strong>{user.name}</strong><span>{user.email} · {user.role}</span></div>
              <button className={user.is_active ? "ghost danger" : "ghost"} onClick={() => toggleUser(user)}>
                {user.is_active ? "Desactivar" : "Activar"}
              </button>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <TemplateManager templates={templates} onSaved={load} />
      </section>
    </div>
  );
}

function emptyField(order) {
  return { id: `campo_${Date.now()}_${order}`, type: "text", label: "Nuevo campo", required: false, options: [], order };
}

function TemplateManager({ templates, onSaved }) {
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", description: "", fields: [emptyField(1)] });
  const startEdit = (template) => {
    setEditing(template.id);
    setForm({ name: template.name, description: template.description, fields: template.fields });
  };
  const addField = () => setForm({ ...form, fields: [...form.fields, emptyField(form.fields.length + 1)] });
  const updateField = (index, patch) => {
    const fields = form.fields.map((field, i) => (i === index ? { ...field, ...patch } : field));
    setForm({ ...form, fields });
  };
  const moveField = (index, direction) => {
    const next = [...form.fields];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setForm({ ...form, fields: next.map((field, i) => ({ ...field, order: i + 1 })) });
  };
  const removeField = (index) => setForm({ ...form, fields: form.fields.filter((_, i) => i !== index) });
  const save = async (event) => {
    event.preventDefault();
    const payload = { ...form, fields: form.fields.map((field, i) => ({ ...field, order: i + 1 })) };
    await api(editing ? `/form-templates/${editing}` : "/form-templates", {
      method: editing ? "PATCH" : "POST",
      body: JSON.stringify(payload),
    });
    setEditing(null);
    setForm({ name: "", description: "", fields: [emptyField(1)] });
    onSaved();
  };

  return (
    <>
      <h2><FilePlus2 size={20} /> Plantillas</h2>
      <form className="template-editor" onSubmit={save}>
        <div className="two-cols">
          <input placeholder="Nombre de plantilla" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input placeholder="Descripción" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="field-list">
          {form.fields.map((field, index) => (
            <div className="field-editor" key={field.id}>
              <input value={field.label} onChange={(e) => updateField(index, { label: e.target.value })} />
              <select value={field.type} onChange={(e) => updateField(index, { type: e.target.value, options: e.target.value === "select" ? ["Sí", "No"] : [] })}>
                {FIELD_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              {field.type === "select" && (
                <input value={field.options.join(", ")} onChange={(e) => updateField(index, { options: e.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
              )}
              <label className="check"><input type="checkbox" checked={field.required} onChange={(e) => updateField(index, { required: e.target.checked })} /> Requerido</label>
              <div className="icon-actions">
                <button type="button" className="icon" title="Subir" onClick={() => moveField(index, -1)}><ArrowUp size={16} /></button>
                <button type="button" className="icon" title="Bajar" onClick={() => moveField(index, 1)}><ArrowDown size={16} /></button>
                <button type="button" className="icon danger" title="Eliminar" onClick={() => removeField(index)}><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
        <div className="actions">
          <button type="button" className="ghost" onClick={addField}><Plus size={18} /> Campo</button>
          <button><Save size={18} /> {editing ? "Actualizar" : "Guardar"}</button>
        </div>
      </form>
      <div className="template-list">
        {templates.map((template) => (
          <button className="template-item" key={template.id} onClick={() => startEdit(template)}>
            <strong>{template.name}</strong>
            <span>{template.fields.length} campos</span>
          </button>
        ))}
      </div>
    </>
  );
}

function DoctorDashboard() {
  const [templates, setTemplates] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [newSession, setNewSession] = useState({ patient_name: "", patient_document: "", template_id: "" });
  const [documentLinks, setDocumentLinks] = useState({});
  const [activeSession, setActiveSession] = useState(null);
  const [message, setMessage] = useState("");

  const load = async () => {
    const [templatesData, sessionsData] = await Promise.all([api("/form-templates"), api("/patient-sessions")]);
    setTemplates(templatesData);
    setSessions(sessionsData);
    if (!newSession.template_id && templatesData[0]) setNewSession((state) => ({ ...state, template_id: templatesData[0].id }));
  };
  useEffect(() => { load(); }, []);

  const createSession = async (event) => {
    event.preventDefault();
    const created = await api("/patient-sessions", { method: "POST", body: JSON.stringify({ ...newSession, template_id: Number(newSession.template_id) }) });
    setNewSession({ patient_name: "", patient_document: "", template_id: templates[0]?.id || "" });
    setActiveSession(created);
    setMessage("Formulario listo. Puede pasar esta pantalla al paciente para aceptar y firmar.");
    await load();
  };
  const generate = async (session) => {
    const doc = await api(`/patient-sessions/${session.id}/generate-documents`, { method: "POST" });
    setDocumentLinks({ ...documentLinks, [session.id]: doc });
    setMessage("Documento de prueba generado. Ya puedes abrir PDF o Word.");
  };
  const templateFor = (session) => templates.find((template) => template.id === session?.template_id);
  return (
    <div className="page-grid">
      <section className="page-header">
        <h1>Panel médico</h1>
        <p>Crea formularios para pacientes, comparte el enlace local y genera documentos cuando firmen.</p>
      </section>
      <section className="panel">
        <h2><PenLine size={20} /> Nuevo formulario para paciente</h2>
        <form className="grid-form" onSubmit={createSession}>
          <input placeholder="Nombre del paciente" value={newSession.patient_name} onChange={(e) => setNewSession({ ...newSession, patient_name: e.target.value })} required />
          <input placeholder="Documento" value={newSession.patient_document} onChange={(e) => setNewSession({ ...newSession, patient_document: e.target.value })} />
          <select value={newSession.template_id} onChange={(e) => setNewSession({ ...newSession, template_id: e.target.value })} required>
            {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
          </select>
          <button><Plus size={18} /> Crear formulario</button>
        </form>
        {message && <p className="success">{message}</p>}
      </section>
      {activeSession && (
        <section className="panel embedded-panel">
          <div className="embedded-header">
            <div>
              <h2><FileText size={20} /> Formulario en esta pantalla</h2>
              <p>Entregue el equipo o tablet al paciente. Al enviar, vuelve al panel para generar PDF o Word.</p>
            </div>
            <button className="ghost" onClick={() => setActiveSession(null)}>Cerrar formulario</button>
          </div>
          <EmbeddedPatientForm
            session={activeSession}
            template={templateFor(activeSession)}
            onSubmitted={async () => {
              setMessage("Firma recibida. Ahora puedes generar el documento de prueba.");
              setActiveSession({ ...activeSession, status: "submitted" });
              await load();
            }}
          />
        </section>
      )}
      {activeSession?.status === "submitted" && (
        <section className="panel">
          <h2><Download size={20} /> Documento de prueba</h2>
          <p>Genera una salida temporal en PDF y Word mientras se define la plantilla medica oficial.</p>
          <div className="actions">
            <button onClick={() => generate(activeSession)}><Download size={18} /> Generar PDF y Word</button>
            {documentLinks[activeSession.id] && (
              <>
                <a className="button ghost" href={`${API_URL}${documentLinks[activeSession.id].pdf_url}`} target="_blank">Abrir PDF</a>
                <a className="button ghost" href={`${API_URL}${documentLinks[activeSession.id].word_url}`} target="_blank">Abrir Word</a>
              </>
            )}
          </div>
        </section>
      )}
      <section className="panel">
        <h2><ClipboardList size={20} /> Sesiones</h2>
        <div className="table-list">
          {sessions.map((session) => {
            const docs = documentLinks[session.id];
            return (
              <div className="session-row" key={session.id}>
                <div>
                  <strong>{session.patient_name}</strong>
                  <span>{session.template_name} · {session.status === "submitted" ? "Enviado" : "Pendiente"}</span>
                </div>
                <div className="actions">
                  <button className="ghost" onClick={() => setActiveSession(session)}><FileText size={18} /> Usar aqui</button>
                  <button disabled={session.status !== "submitted"} onClick={() => generate(session)}><Download size={18} /> Generar</button>
                  {docs && (
                    <>
                      <a className="button ghost" href={`${API_URL}${docs.pdf_url}`} target="_blank">PDF</a>
                      <a className="button ghost" href={`${API_URL}${docs.word_url}`} target="_blank">Word</a>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function EmbeddedPatientForm({ session, template, onSubmitted }) {
  const [answers, setAnswers] = useState({});
  const [signature, setSignature] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(session.status === "submitted");

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      await fetch(`${API_URL}/patient-sessions/${session.id}/responses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, signature_data_url: signature }),
      }).then(async (response) => {
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.detail || "No se pudo enviar");
        }
      });
      setSent(true);
      onSubmitted();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!template) return <p>Cargando plantilla...</p>;
  if (sent) {
    return (
      <div className="embedded-complete">
        <h3>Formulario firmado</h3>
        <p>La firma quedo guardada. El medico ya puede generar el PDF y Word de prueba.</p>
      </div>
    );
  }

  return (
    <form className="patient-card embedded-card" onSubmit={submit}>
      <h1>{template.name}</h1>
      <p>{session.patient_name} · {session.patient_document || "Sin documento"}</p>
      {template.fields.sort((a, b) => a.order - b.order).map((field) => (
        <FieldInput key={field.id} field={field} value={answers[field.id]} onChange={(value) => setAnswers({ ...answers, [field.id]: value })} onSignature={setSignature} />
      ))}
      {error && <p className="error">{error}</p>}
      <button className="large"><PenLine size={20} /> Firmar y enviar al medico</button>
    </form>
  );
}

function PatientForm() {
  const { token } = useParams();
  const [form, setForm] = useState(null);
  const [answers, setAnswers] = useState({});
  const [signature, setSignature] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    fetch(`${API_URL}/patient-forms/${token}`).then((r) => r.json()).then(setForm).catch(() => setError("No se pudo cargar el formulario"));
  }, [token]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      await fetch(`${API_URL}/patient-sessions/${form.id}/responses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, signature_data_url: signature }),
      }).then(async (response) => {
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.detail || "No se pudo enviar");
        }
      });
      setDone(true);
    } catch (err) {
      setError(err.message);
    }
  };

  if (!form) return <div className="patient-page"><p>Cargando formulario...</p></div>;
  if (done || form.status === "submitted") {
    return <div className="patient-page"><div className="patient-card"><h1>Formulario recibido</h1><p>Gracias, la información quedó registrada para el médico.</p></div></div>;
  }
  return (
    <div className="patient-page">
      <form className="patient-card" onSubmit={submit}>
        <h1>{form.template.name}</h1>
        <p>{form.patient_name} · {form.patient_document || "Sin documento"}</p>
        {form.template.fields.sort((a, b) => a.order - b.order).map((field) => (
          <FieldInput key={field.id} field={field} value={answers[field.id]} onChange={(value) => setAnswers({ ...answers, [field.id]: value })} onSignature={setSignature} />
        ))}
        {error && <p className="error">{error}</p>}
        <button className="large"><PenLine size={20} /> Firmar y enviar</button>
      </form>
    </div>
  );
}

function FieldInput({ field, value, onChange, onSignature }) {
  if (field.type === "signature") return <SignatureInput label={field.label} onChange={onSignature} />;
  return (
    <label className={field.type === "checkbox" ? "patient-check" : ""}>
      {field.type !== "checkbox" && <span>{field.label}{field.required ? " *" : ""}</span>}
      {field.type === "text" && <input value={value || ""} onChange={(e) => onChange(e.target.value)} required={field.required} />}
      {field.type === "textarea" && <textarea value={value || ""} onChange={(e) => onChange(e.target.value)} required={field.required} />}
      {field.type === "number" && <input type="number" value={value || ""} onChange={(e) => onChange(e.target.value)} required={field.required} />}
      {field.type === "date" && <input type="date" value={value || ""} onChange={(e) => onChange(e.target.value)} required={field.required} />}
      {field.type === "select" && (
        <select value={value || ""} onChange={(e) => onChange(e.target.value)} required={field.required}>
          <option value="">Seleccionar</option>
          {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      )}
      {field.type === "checkbox" && (
        <><input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} required={field.required} /> <span>{field.label}{field.required ? " *" : ""}</span></>
      )}
    </label>
  );
}

function SignatureInput({ label, onChange }) {
  const canvasRef = useRef(null);
  const padRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = padRef.current && !padRef.current.isEmpty() ? padRef.current.toData() : null;
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext("2d").scale(ratio, ratio);
      if (padRef.current && data) padRef.current.fromData(data);
    };
    padRef.current = new SignaturePad(canvas, { backgroundColor: "rgb(255,255,255)", penColor: "rgb(20, 34, 48)" });
    padRef.current.addEventListener("endStroke", () => onChange(padRef.current.toDataURL("image/png")));
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [onChange]);
  return (
    <div className="signature-box">
      <span>{label} *</span>
      <canvas ref={canvasRef} />
      <button type="button" className="ghost" onClick={() => { padRef.current.clear(); onChange(""); }}>Limpiar firma</button>
    </div>
  );
}

function App() {
  const auth = useAuth();
  const landing = useMemo(() => auth.user?.role === "admin" ? "/admin" : "/doctor", [auth.user]);
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login auth={auth} />} />
        <Route path="/paciente/:token" element={<PatientForm />} />
        <Route path="/*" element={<Shell auth={auth}><Routes>
          <Route path="/" element={<Navigate to={auth.user ? landing : "/login"} replace />} />
          <Route path="/admin" element={<Protected auth={auth} role="admin"><AdminDashboard /></Protected>} />
          <Route path="/doctor" element={<Protected auth={auth}><DoctorDashboard /></Protected>} />
        </Routes></Shell>} />
      </Routes>
    </BrowserRouter>
  );
}

createRoot(document.getElementById("root")).render(<App />);
