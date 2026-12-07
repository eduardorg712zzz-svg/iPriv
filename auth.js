// ============================================
// Autenticación con Supabase (cuentas por invitación)
// ============================================

// Detecta si la página se abrió desde un enlace de cuenta (invitación o recuperación).
// Supabase puede devolverlo como #access_token...&type=invite o como ?code=...
const parametrosHash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
const parametrosURL = new URLSearchParams(window.location.search);

let vieneDeEnlaceDeCuenta =
  parametrosHash.has('access_token') ||
  parametrosHash.get('type') === 'invite' ||
  parametrosHash.get('type') === 'recovery' ||
  parametrosURL.has('code') ||
  parametrosURL.get('type') === 'invite' ||
  parametrosURL.get('type') === 'recovery';

const supabaseClient = window.supabase.createClient(
  CONFIG.SUPABASE_URL,
  CONFIG.SUPABASE_PUBLISHABLE_KEY
);

const $a = (selector) => document.querySelector(selector);

// ---------- Mostrar u ocultar pantallas ----------

function mostrarContenidoApp(visible) {
  $a('.topbar').hidden = !visible;
  $a('main').hidden = !visible;
  $a('.tabbar').hidden = !visible;
}

function mostrarAuth(idVista) {
  $a('#pantalla-auth').hidden = false;
  document.querySelectorAll('.auth-vista').forEach((vista) => {
    vista.hidden = vista.id !== idVista;
  });
  mostrarContenidoApp(false);
}

function entrarALaApp(usuario) {
  $a('#pantalla-auth').hidden = true;
  $a('#correoUsuario').textContent = usuario?.email ?? '';
  mostrarContenidoApp(true);
}

function mensaje(selector, texto, tipo = 'error') {
  const el = $a(selector);
  el.textContent = texto;
  el.className = `mensaje ${tipo}`;
}

// ---------- Estado de la sesión ----------

supabaseClient.auth.onAuthStateChange((evento, sesion) => {
  if (evento === 'PASSWORD_RECOVERY' || (sesion && vieneDeEnlaceDeCuenta)) {
    mostrarAuth('auth-nueva-clave');
    return;
  }

  if (sesion) {
    entrarALaApp(sesion.user);
  } else {
    mostrarAuth('auth-entrar');
  }
});

// ---------- Iniciar sesión ----------

$a('#formEntrar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = new FormData(e.target);
  mensaje('#msg-entrar', 'Entrando...', 'ok');

  const { error } = await supabaseClient.auth.signInWithPassword({
    email: datos.get('email').trim(),
    password: datos.get('password'),
  });

    if (error) {
    mensaje('#msg-entrar', `Error: ${error.message}`);
    console.error(error);
  } else {
    e.target.reset();
  }
});

// ---------- Crear o cambiar contraseña ----------

$a('#formNuevaClave').addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = new FormData(e.target);
  const clave = datos.get('clave');
  const confirmar = datos.get('confirmar');

  if (clave.length < 8) {
    return mensaje('#msg-nueva-clave', 'La contraseña debe tener al menos 8 caracteres.');
  }
  if (clave !== confirmar) {
    return mensaje('#msg-nueva-clave', 'Las contraseñas no coinciden.');
  }

  const { error } = await supabaseClient.auth.updateUser({ password: clave });
  if (error) {
    return mensaje('#msg-nueva-clave', 'No se pudo guardar. Pide un nuevo enlace e inténtalo de nuevo.');
  }

  vieneDeEnlaceDeCuenta = false;
  history.replaceState(null, '', window.location.pathname);
  const { data } = await supabaseClient.auth.getSession();
  entrarALaApp(data.session?.user);
});

// ---------- Recuperar contraseña ----------

$a('#linkOlvide').addEventListener('click', (e) => {
  e.preventDefault();
  mensaje('#msg-recuperar', '');
  mostrarAuth('auth-recuperar');
});

$a('#linkVolverEntrar').addEventListener('click', (e) => {
  e.preventDefault();
  mostrarAuth('auth-entrar');
});

$a('#formRecuperar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = new FormData(e.target).get('email').trim();

  await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: CONFIG.APP_URL,
  });

  // Mismo mensaje exista o no el correo, para no revelar qué cuentas existen
  mensaje('#msg-recuperar', 'Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña.', 'ok');
});

// ---------- Cerrar sesión ----------

$a('#btnSalir').addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
});
