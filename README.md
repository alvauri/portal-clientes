# Client Portal — ualvarez.

Un portal web privado, liviano y seguro, diseñado para darles a los clientes un espacio exclusivo donde consultar el estado de sus servicios en tiempo real. 

Construido desde cero priorizando una arquitectura limpia, validaciones del lado del cliente y una experiencia de usuario (UX) ágil y fluida.

**[Probar Demo en Vivo](https://ualvarez-portal.netlify.app)**

---

## Lo destacado del proyecto

- **Autenticación en la nube:** Login, logout y recuperación de contraseña con Supabase Auth. Las cuentas de clientes se crean por invitación desde Supabase (no hay registro público).
- **Metadata del cliente:** Nombre o negocio guardado en la cuenta y editable desde el panel.
- **Rutas protegidas & Guards:** Seguridad en el frontend mediante scripts que verifican la sesión e impiden el acceso no autorizado al Dashboard.
- **UI/UX moderna & Microinteracciones:**
  - Identidad según el manual de marca de ualvarez: Papel, Tinta y Violeta, Space Grotesk servida desde el propio sitio y logos SVG oficiales.
  - Formularios reales (Enter envía), validaciones y mensajes de error en castellano.
  - Ventanas accesibles (Esc, clic afuera, foco), respeto de «reducir movimiento».
  - Datos de la base escapados antes de mostrarse.
- **Enfoque desacoplado:** Separación total entre la interfaz (HTML/CSS/JS) y el Backend-as-a-Service (BaaS).

---

## Stack Tecnológico

- **Frontend:** Vanilla JavaScript (ES6+), HTML5 semántico, CSS3 (Variables, Flexbox y Grid).
- **Backend & Auth:** [Supabase](https://supabase.com/) (PostgreSQL & motor de autenticación).
- **Recursos UI:** Space Grotesk (SIL OFL) y logos SVG de la marca.
- **Deploy:** [Netlify](https://www.netlify.com/) con CI/CD automático desde GitHub.

---

## Estructura del Código

```text
portal-clientes/
├── assets/
│   ├── css/
│   │   └── styles.css        # Estilos globales, diseño responsive y animaciones
│   ├── fonts/                # Space Grotesk (woff2)
│   ├── img/
│   │   ├── ualvarez-logo.svg # Logo completo (login)
│   │   ├── ua-monograma.svg  # Monograma (barra del panel)
│   │   └── favicon.svg       # Ícono de la pestaña
│   └── js/
│       ├── config.js         # Inicialización del cliente de Supabase
│       ├── auth.js           # Login y recuperación de contraseña
│       └── dashboard.js      # Panel: servicios, consultas y cuenta
├── supabase/
│   ├── 01-seguridad-consultas.sql  # Blindaje de la tabla tickets (correr una vez)
│   ├── 02-aviso-telegram.sql       # Aviso por Telegram de cada consulta nueva
│   └── mails/                # Mails de invitación y recuperación, en castellano
├── index.html                # Acceso: ingresar, recuperar y crear contraseña
├── dashboard.html            # Panel privado del cliente
└── README.md                 # Documentación del proyecto

## Base de Datos y Seguridad (Supabase / PostgreSQL)

El proyecto utiliza **PostgreSQL** alojado en Supabase con políticas de **Row Level Security (RLS)** para garantizar que cada cliente acceda exclusivamente a sus datos.

### Esquema de la Base de Datos

```sql
-- Tabla de Servicios
CREATE TABLE services (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  icon TEXT DEFAULT 'language',
  description TEXT,
  start_date DATE DEFAULT CURRENT_DATE,
  external_link TEXT
);

-- Tabla de Tickets de Soporte
CREATE TABLE tickets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  service_id UUID REFERENCES services(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  priority TEXT DEFAULT 'Media',
  status TEXT DEFAULT 'Abierto'
);

-- Habilitar Row Level Security (RLS)
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;

-- Políticas de RLS
CREATE POLICY "Los usuarios ven solo sus propios servicios" ON services FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Los usuarios ven solo sus propios tickets" ON tickets FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Los usuarios insertan sus propios tickets" ON tickets FOR INSERT WITH CHECK (auth.uid() = user_id);
```

Además, `supabase/01-seguridad-consultas.sql` agrega un trigger y restricciones: las consultas nuevas siempre entran como «Abierto», con prioridad válida, largo máximo y solo pueden apuntar a servicios del mismo cliente.

## Puesta en marcha en Supabase

Pasos que se hacen una vez desde el panel de Supabase:

1. **Cerrar el registro público:** Authentication → Sign In / Providers → desactivar *Allow new users to sign up*. Las cuentas se crean solo por invitación.
2. **Direcciones permitidas:** Authentication → URL Configuration.
   - *Site URL:* la dirección del portal publicado: `https://ualvarez-portal.netlify.app`. Ahí llegan los links de invitación.
   - *Redirect URLs:* `https://ualvarez-portal.netlify.app/**` y, para probar en local, `http://localhost:8771/**`.
3. **Mails en castellano:** Authentication → Emails. Pegar `supabase/mails/invitacion.html` en *Invite user* y `supabase/mails/recuperar-clave.html` en *Reset password* (el asunto está en la primera línea de cada archivo).
4. **Blindaje de consultas:** SQL Editor → pegar y correr `supabase/01-seguridad-consultas.sql`.
5. **Aviso por Telegram:** ver la sección siguiente.

### Aviso por Telegram de consultas nuevas

Cada vez que un cliente manda una consulta, llega un mensaje al Telegram del dueño con el cliente, el servicio, la prioridad y el asunto. El detalle no sale de Supabase.

1. **Crear el bot:** en Telegram, abrir **@BotFather**, mandar `/newbot` y seguir los pasos. Al final da un **token** (algo como `123456:ABC…`). Guardarlo en el gestor de contraseñas.
2. **Hablarle al bot:** abrir el bot recién creado y mandarle cualquier mensaje (sin esto, el bot no puede escribirte).
3. **Averiguar tu chat_id:** abrir en el navegador `https://api.telegram.org/bot<TOKEN>/getUpdates` (reemplazando `<TOKEN>`) y buscar `"chat":{"id":` — ese número es el chat_id.
4. **Activar pg_net:** Database → Extensions → buscar `pg_net` y activarla.
5. **Guardar los datos en el Vault** (SQL Editor, con los valores reales; esto **no** se guarda en el repositorio):
   ```sql
   select vault.create_secret('<TOKEN>', 'telegram_bot_token');
   select vault.create_secret('<CHAT_ID>', 'telegram_chat_id');
   ```
   Para cambiarlos más adelante: Project Settings → Vault, o `vault.update_secret`.
6. **Correr** `supabase/02-aviso-telegram.sql` en el SQL Editor.
7. **Probar:** entrar al portal con un cliente de prueba y mandar una consulta. Si no llega el aviso, mirar la tabla `net._http_response` (ahí queda la respuesta de Telegram).

### Dar de alta un cliente

Authentication → Users → *Invite user* con su mail. Le llega el mail de invitación, entra, pone el nombre de su negocio y crea su contraseña. Después se le cargan sus servicios en la tabla `services` con su `user_id`.

---

Autor
Creado por Pablo Uriel Alvarez
Ingeniería en Sistemas de Información