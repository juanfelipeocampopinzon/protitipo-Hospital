# Prototipo Web Médico

Aplicación local con roles de administrador y médico, plantillas editables, formulario para paciente con firma táctil y generación de PDF + Word.

## Usuarios Demo

- Administrador: `admin@demo.com` / `admin123`
- Médico: `medico@demo.com` / `medico123`

## Ejecutar En Local

En dos terminales separadas:

```powershell
.\start-backend.ps1
```

```powershell
.\start-frontend.ps1
```

Luego abre:

```text
http://localhost:5173
```

## Notas

- El backend corre en `http://localhost:8000`.
- La base de datos SQLite se crea automáticamente en `backend/medical_demo.db`.
- Los documentos generados se guardan en `backend/generated_documents/`.
- Este prototipo es una demo local, no un sistema clínico certificado.
