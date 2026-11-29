// assets/js/auth.js
// Acceso al portal: ingresar, pedir link de recuperación y crear contraseña
// (al llegar desde una invitación o desde el link de "me olvidé la contraseña").
// Las cuentas de clientes se crean desde Supabase (invitación); no hay registro público.

const VISTAS = ['ingresar', 'recuperar', 'nueva-clave'];

// Se lee antes de que Supabase limpie la dirección.
const hashInicial = window.location.hash;
const llegaPorInvitacion = hashInicial.includes('type=invite');
let recuperandoClave = llegaPorInvitacion || hashInicial.includes('type=recovery');

// Si el link del mail venció o ya se usó, Supabase vuelve con un error en la dirección.
const errorEnLink = new URLSearchParams(hashInicial.slice(1)).get('error_code');

function mostrarVista(nombre) {
  VISTAS.forEach(v => {
    document.getElementById(`vista-${v}`).classList.toggle('hidden', v !== nombre);
  });
  const primerCampo = document.querySelector(`#vista-${nombre} input`);
  if (primerCampo) primerCampo.focus();
}

function avisar(id, texto, tipo = '') {
  const el = document.getElementById(id);
  el.textContent = texto;
  el.className = 'mensaje' + (tipo ? ` mensaje--${tipo}` : '');
}

function mailValido(mail) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail);
}

// Traduce los errores de Supabase a algo que entienda cualquiera.
function textoDeError(error) {
  const msg = (error && error.message || '').toLowerCase();
  if (msg.includes('invalid login')) return 'El mail o la contraseña no coinciden.';
  if (msg.includes('email not confirmed')) return 'Todavía no confirmaste tu mail. Revisá tu casilla.';
  if (msg.includes('rate limit') || msg.includes('too many')) return 'Hiciste muchos intentos. Esperá unos minutos y probá de nuevo.';
  if (msg.includes('should be different')) return 'La contraseña nueva tiene que ser distinta de la anterior.';
  if (msg.includes('password')) return 'Esa contraseña no sirve. Probá con una más larga.';
  return 'No pudimos conectarnos. Probá de nuevo en un rato.';
}

function bloquear(form, bloqueado) {
  const boton = form.querySelector('button[type="submit"]');
  boton.disabled = bloqueado;
}

// Supabase avisa cuando la persona llega desde el link de "nueva contraseña".
_supabase.auth.onAuthStateChange(event => {
  if (event === 'PASSWORD_RECOVERY') {
    recuperandoClave = true;
    mostrarVista('nueva-clave');
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  document.querySelectorAll('[data-vista]').forEach(boton => {
    boton.addEventListener('click', () => mostrarVista(boton.dataset.vista));
  });

  document.getElementById('form-ingresar').addEventListener('submit', ingresar);
  document.getElementById('form-recuperar').addEventListener('submit', pedirLink);
  document.getElementById('form-nueva-clave').addEventListener('submit', guardarClaveNueva);

  if (errorEnLink) {
    history.replaceState(null, '', window.location.pathname);
    mostrarVista('recuperar');
    avisar('recuperar-mensaje', 'Ese link ya venció o ya se usó. Pedí uno nuevo acá.', 'error');
    return;
  }

  if (recuperandoClave) {
    prepararVistaClave();
    mostrarVista('nueva-clave');
    return;
  }

  const { data: { session } } = await _supabase.auth.getSession();
  if (session && !recuperandoClave) {
    window.location.replace('dashboard.html');
  }
});

async function ingresar(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const mail = document.getElementById('ingresar-mail').value.trim();
  const clave = document.getElementById('ingresar-clave').value;

  if (!mailValido(mail) || !clave) {
    avisar('ingresar-mensaje', 'Completá tu mail y tu contraseña.', 'error');
    return;
  }

  bloquear(form, true);
  avisar('ingresar-mensaje', 'Entrando…');

  const { error } = await _supabase.auth.signInWithPassword({ email: mail, password: clave });

  if (error) {
    bloquear(form, false);
    avisar('ingresar-mensaje', textoDeError(error), 'error');
    return;
  }
  window.location.replace('dashboard.html');
}

async function pedirLink(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const mail = document.getElementById('recuperar-mail').value.trim();

  if (!mailValido(mail)) {
    avisar('recuperar-mensaje', 'Escribí un mail válido.', 'error');
    return;
  }

  bloquear(form, true);
  avisar('recuperar-mensaje', 'Enviando…');

  const { error } = await _supabase.auth.resetPasswordForEmail(mail, {
    redirectTo: window.location.origin + window.location.pathname
  });

  bloquear(form, false);
  if (error) {
    avisar('recuperar-mensaje', textoDeError(error), 'error');
    return;
  }
  // Mismo mensaje exista o no la cuenta, para no revelar qué mails están registrados.
  avisar('recuperar-mensaje', 'Si ese mail tiene cuenta, en unos minutos te llega el link.', 'ok');
}

// En una invitación, la misma pantalla da la bienvenida y pide el nombre del negocio.
function prepararVistaClave() {
  if (!llegaPorInvitacion) return;
  document.getElementById('titulo-nueva-clave').textContent = 'Te damos la bienvenida';
  document.getElementById('nueva-clave-bajada').textContent =
    'Creá la contraseña que vas a usar para entrar a tu espacio de cliente.';
  document.getElementById('campo-nombre').classList.remove('hidden');
  document.getElementById('nueva-clave-boton').textContent = 'Crear contraseña y entrar';
}

async function guardarClaveNueva(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const clave = document.getElementById('nueva-clave').value;
  const repetida = document.getElementById('nueva-clave-repetir').value;
  const nombre = document.getElementById('nueva-clave-nombre').value.trim();

  if (llegaPorInvitacion && !nombre) {
    avisar('nueva-clave-mensaje', 'Escribí tu nombre o el de tu negocio.', 'error');
    return;
  }
  if (clave.length < 8) {
    avisar('nueva-clave-mensaje', 'Usá al menos 8 caracteres.', 'error');
    return;
  }
  if (clave !== repetida) {
    avisar('nueva-clave-mensaje', 'Las dos contraseñas no coinciden.', 'error');
    return;
  }

  bloquear(form, true);
  avisar('nueva-clave-mensaje', 'Guardando…');

  const cambios = { password: clave };
  if (llegaPorInvitacion) cambios.data = { full_name: nombre };
  const { error } = await _supabase.auth.updateUser(cambios);

  if (error) {
    bloquear(form, false);
    avisar('nueva-clave-mensaje', textoDeError(error), 'error');
    return;
  }
  avisar('nueva-clave-mensaje', 'Listo. Entrando…', 'ok');
  window.location.replace('dashboard.html');
}
