const parametrosHash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
const parametrosURL = new URLSearchParams(window.location.search);

let vieneDeEnlaceDeCuenta =
  parametrosHash.has('access_token') ||
  parametrosHash.get('type') === 'invite' ||
  parametrosHash.get('type') === 'recovery' ||
  parametrosURL.has('code') ||
  parametrosURL.get('type') === 'invite' ||
  parametrosURL.get('type') === 'recovery';

// Mientras es true, los escuchadores de sesión no entran a la app:
// el inicio de sesión valida primero que la cuenta sea de la privada elegida.
let validandoPrivada = false;

const supabaseClient = window.supabase.createClient(
  CONFIG.SUPABASE_URL,
  CONFIG.SUPABASE_PUBLISHABLE_KEY
);

const $a = (selector) => document.querySelector(selector);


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

function terminarEnlaceDeCuenta() {
  vieneDeEnlaceDeCuenta = false;
  history.replaceState(null, '', window.location.pathname);
}

async function cargarPrivadas() {
  const select = $a('#selectPrivada');
  if (!select) return;

  const { data, error } = await supabaseClient
    .from('privadas')
    .select('id, nombre')
    .eq('activa', true)
    .order('nombre');

  if (error) {
    console.error(error);
    mensaje('#msg-entrar', 'No se pudieron cargar las privadas. Recarga la página.');
    return;
  }

  for (const privada of data) {
    const opcion = document.createElement('option');
    opcion.value = privada.id;
    opcion.textContent = privada.nombre;
    select.appendChild(opcion);
  }
}
cargarPrivadas();


supabaseClient.auth.onAuthStateChange((evento, sesion) => {
  if (validandoPrivada) return;

  if (evento === 'PASSWORD_RECOVERY') {
    vieneDeEnlaceDeCuenta = true;
    mostrarAuth('auth-nueva-clave');
    return;
  }

  if (evento === 'USER_UPDATED' && sesion) {
    terminarEnlaceDeCuenta();
    entrarALaApp(sesion.user);
    return;
  }

  if (sesion) {
    if (vieneDeEnlaceDeCuenta) {
      mostrarAuth('auth-nueva-clave');
    } else {
      entrarALaApp(sesion.user);
    }
  } else {
    mostrarAuth('auth-entrar');
  }
});


$a('#formEntrar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = new FormData(e.target);
  const privadaElegida = datos.get('privada');

  if (!privadaElegida) {
    return mensaje('#msg-entrar', 'Elige tu privada.');
  }

  mensaje('#msg-entrar', 'Entrando...', 'ok');
  validandoPrivada = true;

  const { data: intento, error } = await supabaseClient.auth.signInWithPassword({
    email: datos.get('email').trim(),
    password: datos.get('password'),
  });

  if (error) {
    validandoPrivada = false;
    return mensaje('#msg-entrar', 'Correo o contraseña incorrectos.');
  }

  const { data: perfil } = await supabaseClient
    .from('perfiles')
    .select('privada_id, rol')
    .eq('id', intento.user.id)
    .maybeSingle();

  validandoPrivada = false;

  if (!perfil || perfil.privada_id !== privadaElegida) {
    await supabaseClient.auth.signOut();
    return mensaje('#msg-entrar', 'Tu cuenta no pertenece a esta privada.');
  }

  e.target.reset();

  if (perfil.rol === 'vigilante') {
    return window.location.replace('vigilante.html');
  }
  entrarALaApp(intento.user);
});


$a('#formNuevaClave').addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = new FormData(e.target);
  const clave = datos.get('clave');
  const confirmar = datos.get('confirmar');
  const boton = e.target.querySelector('button[type="submit"]');

  if (clave.length < 8) {
    return mensaje('#msg-nueva-clave', 'La contraseña debe tener al menos 8 caracteres.');
  }
  if (clave !== confirmar) {
    return mensaje('#msg-nueva-clave', 'Las contraseñas no coinciden.');
  }

  boton.disabled = true;
  const { error } = await supabaseClient.auth.updateUser({ password: clave });
  boton.disabled = false;

  if (!error) {
    terminarEnlaceDeCuenta();
    const { data } = await supabaseClient.auth.getSession();
    return entrarALaApp(data.session?.user);
  }

  const yaCambiada = /different|diferente|same|igual/i.test(error.message);
  const { data } = await supabaseClient.auth.getSession();

  if (yaCambiada && data.session) {
    terminarEnlaceDeCuenta();
    return entrarALaApp(data.session.user);
  }

  console.error(error);
  mensaje('#msg-nueva-clave', 'No se pudo guardar. Pide un nuevo enlace e inténtalo de nuevo.');
});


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

  mensaje('#msg-recuperar', 'Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña.', 'ok');
});


$a('#btnSalir').addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
});


supabaseClient.auth.onAuthStateChange((evento, sesion) => {
  if (!sesion || vieneDeEnlaceDeCuenta || validandoPrivada) return;

  // Se espera un momento para no consultar dentro del mismo evento de sesión
  setTimeout(async () => {
    const { data } = await supabaseClient
      .from('perfiles')
      .select('rol')
      .eq('id', sesion.user.id)
      .maybeSingle();

    if (data?.rol === 'vigilante') {
      window.location.replace('vigilante.html');
    }
  }, 0);
});
