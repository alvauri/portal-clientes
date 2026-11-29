// assets/js/dashboard.js
// Panel privado del cliente: servicios, consultas de soporte y datos de la cuenta.

let usuario = null;
let servicios = [];
let servicioAbierto = null;
let ultimoFoco = null;

const ESTADOS_ACTIVOS = ['activo', 'al día', 'resuelto'];

/* --- UTILIDADES --- */

const $ = id => document.getElementById(id);

// Todo lo que viene de la base se escapa antes de ir al HTML.
function escapar(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function claseEstado(estado) {
  const activo = ESTADOS_ACTIVOS.includes(String(estado || '').toLowerCase());
  return activo ? 'estado estado--activo' : 'estado';
}

function iniciales(nombre) {
  return String(nombre || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p[0])
    .join('')
    .toUpperCase();
}

function avisar(id, texto, tipo = '') {
  const el = $(id);
  el.textContent = texto;
  el.className = 'mensaje' + (tipo ? ` mensaje--${tipo}` : '');
}

function linkSeguro(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

/* --- INICIO --- */

document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session }, error } = await _supabase.auth.getSession();

  if (error || !session) {
    window.location.replace('index.html');
    return;
  }

  usuario = session.user;
  mostrarUsuario();
  conectarEventos();

  await Promise.all([cargarServicios(), cargarConsultas()]);
});

function nombreUsuario() {
  return usuario.user_metadata?.full_name || usuario.email;
}

function mostrarUsuario() {
  const nombre = nombreUsuario();
  $('saludo-nombre').textContent = nombre;
  $('avatar-iniciales').textContent = iniciales(nombre);
  $('menu-nombre').textContent = nombre;
  $('menu-mail').textContent = usuario.email;
  $('perfil-nombre').value = usuario.user_metadata?.full_name || '';
}

function conectarEventos() {
  $('boton-avatar').addEventListener('click', alternarMenu);
  $('boton-perfil').addEventListener('click', () => { cerrarMenu(); abrirVentana('ventana-perfil'); });
  $('boton-salir').addEventListener('click', salir);
  $('boton-nueva-consulta').addEventListener('click', () => abrirConsulta());
  $('servicio-consultar').addEventListener('click', () => {
    const id = servicioAbierto?.id;
    cerrarVentana('ventana-servicio');
    abrirConsulta(id);
  });
  $('form-consulta').addEventListener('submit', enviarConsulta);
  $('form-perfil').addEventListener('submit', guardarPerfil);
  $('boton-cambiar-clave').addEventListener('click', cambiarClave);

  $('lista-servicios').addEventListener('click', e => {
    const fila = e.target.closest('[data-servicio]');
    if (fila) abrirServicio(Number(fila.dataset.servicio));
  });

  // Cerrar ventanas: botón ×, clic afuera o tecla Esc.
  document.querySelectorAll('.ventana').forEach(ventana => {
    ventana.addEventListener('click', e => {
      if (e.target === ventana || e.target.closest('[data-cerrar]')) cerrarVentana(ventana.id);
    });
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const abierta = document.querySelector('.ventana:not(.hidden)');
    if (abierta) cerrarVentana(abierta.id);
    else cerrarMenu();
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.menu-usuario')) cerrarMenu();
  });
}

/* --- SERVICIOS --- */

async function cargarServicios() {
  const lista = $('lista-servicios');

  const { data, error } = await _supabase
    .from('services')
    .select('*')
    .order('created_at', { ascending: true });

  lista.removeAttribute('aria-busy');

  if (error) {
    console.error('Error al cargar servicios:', error);
    lista.innerHTML = `<li class="lista__vacio">No pudimos cargar tus servicios. Probá recargar la página.</li>`;
    return;
  }

  servicios = data || [];

  if (servicios.length === 0) {
    lista.innerHTML = `<li class="lista__vacio">Todavía no tenés servicios cargados. Cuando arranquemos tu proyecto, lo vas a ver acá.</li>`;
    return;
  }

  lista.innerHTML = servicios.map((s, i) => `
    <li>
      <button type="button" class="lista__fila" data-servicio="${i}">
        <span class="lista__titulo">${escapar(s.title)}</span>
        <span class="${claseEstado(s.status)}">${escapar(s.status)}</span>
      </button>
    </li>
  `).join('');

  actualizarOpcionesConsulta();
}

function abrirServicio(indice) {
  const s = servicios[indice];
  if (!s) return;
  servicioAbierto = s;

  $('servicio-titulo').textContent = s.title;
  const estado = $('servicio-estado');
  estado.textContent = s.status;
  estado.className = claseEstado(s.status);
  $('servicio-descripcion').textContent = s.description || 'Todavía no cargamos el detalle de este servicio.';

  const link = $('servicio-link');
  const url = linkSeguro(s.external_link);
  link.classList.toggle('hidden', !url);
  if (url) link.href = url; else link.removeAttribute('href');

  abrirVentana('ventana-servicio');
}

/* --- CONSULTAS DE SOPORTE --- */

async function cargarConsultas() {
  const lista = $('lista-consultas');

  const { data, error } = await _supabase
    .from('tickets')
    .select('*')
    .order('created_at', { ascending: false });

  lista.removeAttribute('aria-busy');

  if (error) {
    console.error('Error al cargar consultas:', error);
    lista.innerHTML = `<li class="lista__vacio">No pudimos cargar tus consultas. Probá recargar la página.</li>`;
    return;
  }

  if (!data || data.length === 0) {
    lista.innerHTML = `<li class="lista__vacio">Si algo no anda o necesitás un cambio, mandanos una consulta y la seguís desde acá.</li>`;
    return;
  }

  const PRIORIDADES = { Baja: 'Puede esperar', Media: 'Normal', Alta: 'Urgente' };

  lista.innerHTML = data.map(t => `
    <li>
      <div class="lista__fila">
        <span>
          <span class="lista__titulo">${escapar(t.subject)}</span>
          <span class="lista__detalle">${escapar(PRIORIDADES[t.priority] || t.priority)}</span>
        </span>
        <span class="${claseEstado(t.status)}">${escapar(t.status)}</span>
      </div>
    </li>
  `).join('');
}

function actualizarOpcionesConsulta() {
  const select = $('consulta-servicio');
  select.innerHTML = '<option value="">Consulta general</option>' +
    servicios.map(s => `<option value="${escapar(s.id)}">${escapar(s.title)}</option>`).join('');
}

function abrirConsulta(servicioId = null) {
  $('form-consulta').reset();
  avisar('consulta-mensaje', '');
  if (servicioId) $('consulta-servicio').value = servicioId;
  abrirVentana('ventana-consulta');
}

async function enviarConsulta(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const boton = form.querySelector('button[type="submit"]');

  const asunto = $('consulta-asunto').value.trim();
  const detalle = $('consulta-detalle').value.trim();

  if (!asunto || !detalle) {
    avisar('consulta-mensaje', 'Completá el asunto y contanos qué pasa.', 'error');
    return;
  }

  boton.disabled = true;
  avisar('consulta-mensaje', 'Enviando…');

  const { error } = await _supabase.from('tickets').insert([{
    user_id: usuario.id,
    service_id: $('consulta-servicio').value || null,
    subject: asunto,
    priority: $('consulta-prioridad').value,
    message: detalle,
    status: 'Abierto'
  }]);

  boton.disabled = false;

  if (error) {
    console.error('Error al crear consulta:', error);
    avisar('consulta-mensaje', 'No se pudo enviar. Probá de nuevo en un rato.', 'error');
    return;
  }

  avisar('consulta-mensaje', 'Listo, la recibimos.', 'ok');
  await cargarConsultas();
  setTimeout(() => cerrarVentana('ventana-consulta'), 1200);
}

/* --- VENTANAS --- */

function abrirVentana(id) {
  ultimoFoco = document.activeElement;
  const ventana = $(id);
  ventana.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  const primero = ventana.querySelector('input, select, textarea') || ventana.querySelector('[data-cerrar]');
  if (primero) primero.focus();
}

function cerrarVentana(id) {
  $(id).classList.add('hidden');
  document.body.style.overflow = '';
  if (id === 'ventana-servicio') servicioAbierto = null;
  if (id === 'ventana-perfil') avisar('perfil-mensaje', '');
  if (ultimoFoco && document.contains(ultimoFoco)) ultimoFoco.focus();
}

/* --- MENÚ Y CUENTA --- */

function alternarMenu() {
  const menu = $('menu-usuario');
  const abrir = menu.classList.contains('hidden');
  menu.classList.toggle('hidden', !abrir);
  $('boton-avatar').setAttribute('aria-expanded', String(abrir));
}

function cerrarMenu() {
  $('menu-usuario').classList.add('hidden');
  $('boton-avatar').setAttribute('aria-expanded', 'false');
}

async function guardarPerfil(event) {
  event.preventDefault();
  const nombre = $('perfil-nombre').value.trim();

  if (!nombre) {
    avisar('perfil-mensaje', 'Escribí tu nombre o el de tu negocio.', 'error');
    return;
  }

  avisar('perfil-mensaje', 'Guardando…');
  const { data, error } = await _supabase.auth.updateUser({ data: { full_name: nombre } });

  if (error) {
    avisar('perfil-mensaje', 'No se pudo guardar. Probá de nuevo en un rato.', 'error');
    return;
  }

  if (data?.user) usuario = data.user;
  else usuario.user_metadata = { ...usuario.user_metadata, full_name: nombre };
  mostrarUsuario();
  avisar('perfil-mensaje', 'Guardado.', 'ok');
  setTimeout(() => cerrarVentana('ventana-perfil'), 1000);
}

async function cambiarClave() {
  avisar('perfil-mensaje', 'Enviando…');

  const { error } = await _supabase.auth.resetPasswordForEmail(usuario.email, {
    redirectTo: new URL('index.html', window.location.href).href
  });

  if (error) {
    avisar('perfil-mensaje', 'No se pudo enviar el mail. Probá de nuevo en un rato.', 'error');
    return;
  }
  avisar('perfil-mensaje', 'Te mandamos un link a tu mail para crear la contraseña nueva.', 'ok');
}

async function salir() {
  await _supabase.auth.signOut();
  window.location.replace('index.html');
}
