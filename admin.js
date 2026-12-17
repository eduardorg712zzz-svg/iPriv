const bloqueAdmin = document.getElementById('bloqueAdmin');
const formInvitar = document.getElementById('formInvitar');
const msgInvitar = document.getElementById('msg-invitar');

function mensajeInvitar(texto, tipo = 'error') {
  msgInvitar.textContent = texto;
  msgInvitar.className = `mensaje ${tipo}`;
}

async function revisarAdmin(sesion) {
  bloqueAdmin.hidden = true;
  if (!sesion) return;

  const { data } = await supabaseClient
    .from('perfiles')
    .select('rol')
    .eq('id', sesion.user.id)
    .maybeSingle();

  bloqueAdmin.hidden = data?.rol !== 'admin';
}

supabaseClient.auth.onAuthStateChange((evento, sesion) => {
  setTimeout(() => revisarAdmin(sesion), 0);
});

formInvitar.addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = Object.fromEntries(new FormData(e.target));
  const boton = e.target.querySelector('button[type="submit"]');
  const correo = datos.email.trim();

  boton.disabled = true;
  mensajeInvitar('Enviando invitación...', 'ok');

  const { data, error } = await supabaseClient.functions.invoke('invitar-vecino', {
    body: { email: correo, nombre: datos.nombre.trim() },
  });

  boton.disabled = false;

  if (error) {
    console.error(error);
    let texto = 'No se pudo enviar la invitación. Intenta de nuevo.';
    try {
      const cuerpo = await error.context.json();
      if (cuerpo?.error) texto = cuerpo.error;
    } catch (_) {
    }
    return mensajeInvitar(texto);
  }

  if (!data?.ok) {
    return mensajeInvitar(data?.error ?? 'No se pudo enviar la invitación.');
  }

  e.target.reset();
  mensajeInvitar(`Invitación enviada a ${correo}.`, 'ok');
});
