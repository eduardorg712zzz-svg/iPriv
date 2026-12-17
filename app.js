const LABELS = {
  comunicado: 'Comunicado',
  alerta: 'Alerta SOS',
};

const SOS_HOLD_MS = 2000;

let usuarioActual = null;
let pagoActivo = null; // null = sin revisar, true = activo, false = vencido
let usuarioRol = null;
let alertasIniciadas = false;


const $ = (selector) => document.querySelector(selector);

const escapeHTML = (valor = '') =>
  String(valor).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

const fmtHora = (fecha) =>
  new Date(fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

const fmtFecha = (fecha) =>
  new Date(fecha).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

const puedeGestionar = (autorId) =>
  autorId === usuarioActual?.id || usuarioRol === 'admin';

let avisoTimer = null;

function mostrarAviso(texto) {
  const aviso = $('#aviso');
  aviso.textContent = texto;
  aviso.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { aviso.hidden = true; }, 4000);
}


function mostrarVista(id) {
  if (pagoActivo === false && id !== 'view-perfil') {
        mostrarAviso('Tu pago está vencido o no se pudo verificar. Revísalo en Mi cuenta.');
    id = 'view-perfil';
  }
  document.querySelectorAll('.view').forEach((vista) => {
    vista.classList.toggle('active', vista.id === id);
  });
  document.querySelectorAll('.tab').forEach((tab) => {
    if (tab.dataset.target === id) {
      tab.setAttribute('aria-current', 'page');
    } else {
      tab.removeAttribute('aria-current');
    }
  });

  if (id === 'view-inicio') cargarFeed();
  if (id === 'view-solicitudes') cargarSolicitudes();
  if (id === 'view-codigos') cargarCodigos();
  if (id === 'view-perfil') cargarPago();
  window.scrollTo(0, 0);
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => mostrarVista(tab.dataset.target));
});


function tarjetaAnuncio(p) {
  const esMia = p.autor_id === usuarioActual?.id;
  const autor = esMia ? 'Tú' : (p.perfiles?.nombre || 'Vecino');
  const casa = !esMia && p.perfiles?.casa ? `, casa ${p.perfiles.casa}` : '';

  return `
    <article class="card tipo-${escapeHTML(p.tipo)}">
      <header class="card-head">
        <span class="tag">${LABELS[p.tipo] ?? escapeHTML(p.tipo)}</span>
        <time datetime="${escapeHTML(p.created_at)}">${fmtFecha(p.created_at)}, ${fmtHora(p.created_at)}</time>
      </header>
      <h3>${escapeHTML(p.titulo)}</h3>
      ${p.descripcion ? `<p>${escapeHTML(p.descripcion)}</p>` : ''}
      <footer class="card-foot">
        <span>${escapeHTML(autor + casa)}</span>
      </footer>
    </article>
  `;
}

function tarjetaEncuesta(e) {
  const esMia = e.autor_id === usuarioActual?.id;
  const autor = esMia ? 'Tú' : (e.perfiles?.nombre || 'Vecino');
  const casa = !esMia && e.perfiles?.casa ? `, casa ${e.perfiles.casa}` : '';
  const r = e.resumen ?? { opciones: [], total: 0, mi_voto: null };
  const yaVoto = Boolean(r.mi_voto);

  const opciones = r.opciones.map((o) => {
    const pct = r.total ? Math.round((o.votos / r.total) * 100) : 0;
    return `
      <button class="opcion ${r.mi_voto === o.id ? 'mi-voto' : ''}" type="button"
        data-opcion="${o.id}">
        <span class="opcion-barra" style="width:${pct}%"></span>
        <span class="opcion-texto">${escapeHTML(o.texto)}</span>
        <span class="opcion-votos">${o.votos}</span>
      </button>
    `;
  }).join('');

  const textoVotos = `${r.total} ${r.total === 1 ? 'voto' : 'votos'}`;
  const instruccion = yaVoto ? 'Toca otra opción para cambiar tu voto.' : 'Toca una opción para votar.';

  return `
    <article class="card tipo-encuesta">
      <header class="card-head">
        <span class="tag">Encuesta</span>
        <time datetime="${escapeHTML(e.created_at)}">${fmtFecha(e.created_at)}, ${fmtHora(e.created_at)}</time>
      </header>
      <h3>${escapeHTML(e.titulo)}</h3>
      <div class="opciones">${opciones}</div>
      <p class="encuesta-total">${textoVotos}. ${instruccion}</p>
      <footer class="card-foot">
        <span>${escapeHTML(autor + casa)}</span>
      </footer>
    </article>
  `;
}

async function cargarFeed() {
  const feed = $('#feed');

  try {
    const [anuncios, encuestas] = await Promise.all([
      supabaseClient
        .from('publicaciones')
        .select('id, autor_id, tipo, titulo, descripcion, created_at, perfiles(nombre, casa)')
        .in('tipo', ['comunicado', 'alerta'])
        .order('created_at', { ascending: false })
        .limit(50),
      supabaseClient
        .from('encuestas')
        .select('id, autor_id, titulo, created_at')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    if (anuncios.error) throw anuncios.error;
    if (encuestas.error) throw encuestas.error;

    const idsAutores = [...new Set(encuestas.data.map((en) => en.autor_id))];
    let autorPorId = {};

    if (idsAutores.length > 0) {
      const { data: autores, error: errorAutores } = await supabaseClient
        .from('perfiles')
        .select('id, nombre, casa')
        .in('id', idsAutores);

      if (errorAutores) throw errorAutores;
      autorPorId = Object.fromEntries(autores.map((a) => [a.id, a]));
    }

    const encuestasConResumen = await Promise.all(
      encuestas.data.map(async (en) => {
        const { data, error } = await supabaseClient.rpc('resumen_encuesta', { p_encuesta_id: en.id });
        if (error) throw error;
        return { ...en, tipo: 'encuesta', resumen: data, perfiles: autorPorId[en.autor_id] ?? null };
      })
    );

    const items = [...anuncios.data, ...encuestasConResumen]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    if (items.length === 0) {
      feed.innerHTML = '<p class="empty">Todavía no hay publicaciones. Usa "Publicar" para compartir algo con tus vecinos.</p>';
      return;
    }

    feed.innerHTML = items
      .map((item) => (item.tipo === 'encuesta' ? tarjetaEncuesta(item) : tarjetaAnuncio(item)))
      .join('');
  } catch (err) {
    console.error(err);
    feed.innerHTML = '<p class="empty">No se pudieron cargar las publicaciones. Intenta de nuevo en unos segundos.</p>';
  }
}

$('#feed').addEventListener('click', async (e) => {
  const boton = e.target.closest('[data-opcion]');
  if (!boton || boton.disabled || boton.classList.contains('mi-voto')) return;

  boton.disabled = true;
  const { error } = await supabaseClient.rpc('votar_encuesta', {
    p_opcion_id: boton.dataset.opcion,
  });

  if (error) {
    console.error(error);
    mostrarAviso(
      error.message.includes('Ya votaste')
        ? 'Ya votaste en esta encuesta.'
        : 'No se pudo registrar tu voto.'
    );
  }
  cargarFeed();
});


const formPublicar = $('#formPublicar');
const selectTipo = formPublicar.querySelector('select[name="tipo"]');
const campoOpciones = formPublicar.querySelector('textarea[name="opciones"]');

selectTipo.addEventListener('change', () => {
  const esEncuesta = selectTipo.value === 'encuesta';
  $('#bloqueOpciones').hidden = !esEncuesta;
  $('#bloqueDescripcion').hidden = esEncuesta;
  campoOpciones.required = esEncuesta;
});

formPublicar.addEventListener('submit', async (e) => {
  e.preventDefault();
  const boton = e.target.querySelector('button[type="submit"]');
  const datos = Object.fromEntries(new FormData(e.target));
  const titulo = datos.titulo.trim();

  boton.disabled = true;
  let error = null;

  if (datos.tipo === 'comunicado') {
    ({ error } = await supabaseClient.from('publicaciones').insert({
      autor_id: usuarioActual.id,
      tipo: 'comunicado',
      titulo,
      descripcion: datos.descripcion.trim() || null,
      estatus: 'activo',
    }));
  } else {
    const opciones = datos.opciones
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean)
      .slice(0, 10);

    if (opciones.length < 2) {
      boton.disabled = false;
      return mostrarAviso('La encuesta necesita al menos dos opciones.');
    }

    const { data: encuesta, error: errorEncuesta } = await supabaseClient
      .from('encuestas')
      .insert({ autor_id: usuarioActual.id, titulo })
      .select('id')
      .single();

    error = errorEncuesta;

    if (!error) {
      const filas = opciones.map((texto, orden) => ({
        encuesta_id: encuesta.id,
        texto,
        orden,
      }));
      ({ error } = await supabaseClient.from('encuesta_opciones').insert(filas));

      if (error) {
        await supabaseClient.from('encuestas').delete().eq('id', encuesta.id);
      }
    }
  }

  boton.disabled = false;

  if (error) {
    console.error(error);
    return mostrarAviso('No se pudo publicar. Intenta de nuevo.');
  }

  e.target.reset();
  $('#bloqueOpciones').hidden = true;
  $('#bloqueDescripcion').hidden = false;
  campoOpciones.required = false;
  mostrarVista('view-inicio');
});


function tarjetaSolicitud(s) {
  const esMia = s.autor_id === usuarioActual?.id;
  const autor = esMia ? 'Tú' : (s.perfiles?.nombre || 'Vecino');
  const casa = !esMia && s.perfiles?.casa ? `, casa ${s.perfiles.casa}` : '';
  const resuelta = s.estatus === 'resuelta';

  const acciones = puedeGestionar(s.autor_id)
    ? `
      <div class="acciones">
        <button class="btn-link" type="button" data-accion="estado" data-id="${s.id}"
          data-estado="${resuelta ? 'abierta' : 'resuelta'}">
          ${resuelta ? 'Reabrir' : 'Marcar como resuelta'}
        </button>
        <button class="btn-link peligro" type="button" data-accion="borrar" data-id="${s.id}">
          Borrar
        </button>
      </div>
    `
    : '';

  return `
    <article class="card tipo-solicitud ${resuelta ? 'resuelta' : ''}">
      <header class="card-head">
        <span class="tag">Solicitud${resuelta ? ' (resuelta)' : ''}</span>
        <time datetime="${escapeHTML(s.created_at)}">${fmtFecha(s.created_at)}, ${fmtHora(s.created_at)}</time>
      </header>
      <h3>${escapeHTML(s.titulo)}</h3>
      ${s.descripcion ? `<p>${escapeHTML(s.descripcion)}</p>` : ''}
      <footer class="card-foot">
        <span>${escapeHTML(autor + casa)}</span>
      </footer>
      ${acciones}
    </article>
  `;
}

async function cargarSolicitudes() {
  const lista = $('#listaSolicitudes');

  const { data, error } = await supabaseClient
    .from('solicitudes')
    .select('id, autor_id, titulo, descripcion, estatus, created_at, perfiles(nombre, casa)')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error(error);
    lista.innerHTML = '<p class="empty">No se pudieron cargar las solicitudes.</p>';
    return;
  }

  if (data.length === 0) {
    lista.innerHTML = '<p class="empty">Todavía no hay solicitudes.</p>';
    return;
  }

  lista.innerHTML = data.map(tarjetaSolicitud).join('');
}

$('#formSolicitud').addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = Object.fromEntries(new FormData(e.target));
  const boton = e.target.querySelector('button[type="submit"]');

  boton.disabled = true;
  const { error } = await supabaseClient.from('solicitudes').insert({
    autor_id: usuarioActual.id,
    titulo: datos.titulo.trim(),
    descripcion: datos.descripcion.trim() || null,
  });
  boton.disabled = false;

  if (error) {
    console.error(error);
    return mostrarAviso('No se pudo enviar la solicitud.');
  }

  e.target.reset();
  mostrarAviso('Solicitud enviada.');
  cargarSolicitudes();
});

$('#listaSolicitudes').addEventListener('click', async (e) => {
  const boton = e.target.closest('[data-accion]');
  if (!boton) return;

  const id = boton.dataset.id;
  let error = null;

  if (boton.dataset.accion === 'estado') {
    ({ error } = await supabaseClient
      .from('solicitudes')
      .update({ estatus: boton.dataset.estado })
      .eq('id', id));
  }

  if (boton.dataset.accion === 'borrar') {
    if (!confirm('¿Borrar esta solicitud?')) return;
    ({ error } = await supabaseClient.from('solicitudes').delete().eq('id', id));
  }

  if (error) {
    console.error(error);
    return mostrarAviso('No se pudo completar la acción.');
  }
  cargarSolicitudes();
});


function mostrarQR(codigo, visitante, expira) {
  if (typeof QRCode === 'undefined') {
    mostrarAviso('No se cargó la librería del QR. Recarga la página.');
    return;
  }

  const contenedor = $('#qrContenedor');
  contenedor.innerHTML = '';
  new QRCode(contenedor, {
    text: codigo,
    width: 280,
    height: 280,
    colorDark: '#172225',
    colorLight: '#FFFFFF',
    correctLevel: QRCode.CorrectLevel.M,
  });

  $('#qrCodigo').textContent = codigo;
  $('#qrDetalle').textContent = `Para ${visitante}. Vigente hasta las ${fmtHora(expira)}.`;
  $('#modalQR').hidden = false;
}

async function cargarCodigos() {
  const lista = $('#listaCodigos');

  const { data, error } = await supabaseClient
    .from('codigos_acceso')
    .select('id, codigo, visitante, expira_at, usado_at')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) {
    console.error(error);
    lista.innerHTML = '<li class="hint">No se pudieron cargar los códigos.</li>';
    return;
  }

  const ahora = Date.now();
  lista.innerHTML = data.map((c) => {
    const usado = Boolean(c.usado_at);
    const vigente = !usado && new Date(c.expira_at).getTime() > ahora;

    let estado = 'Caducado';
    if (usado) estado = 'Ya utilizado';
    else if (vigente) estado = `Vigente hasta las ${fmtHora(c.expira_at)}`;

    return `
      <li class="codigo ${vigente ? '' : 'caducado'}">
        <div>
          <p class="codigo-valor">${escapeHTML(c.codigo)}</p>
          <p class="hint">Para ${escapeHTML(c.visitante)}</p>
          ${vigente ? `
            <button class="btn-link" type="button"
              data-codigo="${escapeHTML(c.codigo)}"
              data-visitante="${escapeHTML(c.visitante)}"
              data-expira="${escapeHTML(c.expira_at)}">Ver QR</button>
          ` : ''}
        </div>
        <span class="codigo-estado">${estado}</span>
      </li>
    `;
  }).join('');
}

$('#listaCodigos').addEventListener('click', (e) => {
  const boton = e.target.closest('[data-codigo]');
  if (!boton) return;
  mostrarQR(boton.dataset.codigo, boton.dataset.visitante, boton.dataset.expira);
});

$('#formCodigo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const visitante = new FormData(e.target).get('visitante').trim();
  if (!visitante) return;

  const boton = e.target.querySelector('button[type="submit"]');
  boton.disabled = true;

  const { data: codigo, error } = await supabaseClient.rpc('generar_codigo_acceso', {
    p_visitante: visitante,
  });
  boton.disabled = false;

  if (error) {
    console.error(error);
    mostrarAviso('No se pudo generar el código. Intenta de nuevo.');
    return;
  }

  e.target.reset();
  const expira = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
  mostrarQR(codigo, visitante, expira);
  cargarCodigos();
});


const sosBtn = $('#sosBtn');
let sosTimer = null;

function iniciarSOS(e) {
  e.preventDefault();
  desbloquearAudio();
  sosBtn.classList.add('holding');
  sosTimer = setTimeout(activarSOS, SOS_HOLD_MS);
}

function cancelarSOS() {
  clearTimeout(sosTimer);
  sosBtn.classList.remove('holding');
}

async function activarSOS() {
  cancelarSOS();

  sonarAlarma();
  if (!usuarioActual) return;

  const { error } = await supabaseClient.from('publicaciones').insert({
    autor_id: usuarioActual.id,
    tipo: 'alerta',
    titulo: 'Alerta de emergencia',
    descripcion: 'Un vecino pidió ayuda desde la app.',
    estatus: 'activo',
  });

  if (error) {
    console.error(error);
    mostrarAviso('No se pudo enviar la alerta. Avisa al vigilante por otro medio.');
    return;
  }

  mostrarVista('view-inicio');
  mostrarAviso('Alerta enviada a los vecinos y al vigilante.');
}

sosBtn.addEventListener('pointerdown', iniciarSOS);
['pointerup', 'pointerleave', 'pointercancel'].forEach((evento) => {
  sosBtn.addEventListener(evento, cancelarSOS);
});
sosBtn.addEventListener('contextmenu', (e) => e.preventDefault());


$('#btnAlertas').addEventListener('click', async () => {
  if (!usuarioActual) return;
  const resultado = await activarNotificaciones(supabaseClient, usuarioActual.id);
  mostrarAviso(resultado.ok ? 'Alertas activadas en este celular.' : resultado.motivo);
});


supabaseClient.auth.onAuthStateChange((evento, sesion) => {
  usuarioActual = sesion?.user ?? null;

  if (!usuarioActual) {
    usuarioRol = null;
    pagoActivo = null;
    aplicarBloqueoPago();
    $('#feed').innerHTML = '';
    $('#listaCodigos').innerHTML = '';
    $('#listaSolicitudes').innerHTML = '';
    return;
  }

  const uid = usuarioActual.id;

  setTimeout(async () => {
    const { data } = await supabaseClient
      .from('perfiles')
      .select('rol')
      .eq('id', uid)
      .maybeSingle();
    usuarioRol = data?.rol ?? null;

    await cargarPago();
    if (pagoActivo === false) {
      mostrarVista('view-perfil');
    } else if (['INITIAL_SESSION', 'SIGNED_IN', 'USER_UPDATED'].includes(evento)) {
      cargarFeed();
    }

    if (!alertasIniciadas) {
      alertasIniciadas = true;
      iniciarAlertas(supabaseClient, {
        usuarioId: uid,
        alRecibir: () => cargarFeed(),
      });
    }
  }, 0);
});

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_RESERVA = 60;

let amenidades = [];
let amenidadActual = null;
let reservasRango = [];
let mesVisible = null;

const claveFecha = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const hoyLocal = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

async function iniciarReservas() {
  if (amenidades.length === 0) {
    const { data, error } = await supabaseClient
      .from('amenidades')
      .select('id, nombre')
      .order('nombre');

    if (error) {
      console.error(error);
      return mostrarAviso('No se pudieron cargar las amenidades.');
    }

    amenidades = data;
    amenidadActual = data[0]?.id ?? null;
    mesVisible = hoyLocal();
    mesVisible.setDate(1);
    renderSelectorAmenidad();
  }
  cargarCalendarioDatos();
}

async function cargarCalendarioDatos() {
  const hoy = hoyLocal();
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() + DIAS_RESERVA);

  const { data, error } = await supabaseClient.rpc('calendario_amenidades', {
    p_desde: claveFecha(hoy),
    p_hasta: claveFecha(limite),
  });

  if (error) {
    console.error(error);
    return mostrarAviso('No se pudo cargar el calendario.');
  }

  reservasRango = data ?? [];
  renderCalendario();
}

function renderSelectorAmenidad() {
  $('#selectorAmenidad').innerHTML = amenidades.map((a) => `
    <button type="button" class="chip ${a.id === amenidadActual ? 'activa' : ''}"
      data-amenidad="${a.id}">${escapeHTML(a.nombre)}</button>
  `).join('');
}

function renderCalendario() {
  const año = mesVisible.getFullYear();
  const mes = mesVisible.getMonth();
  const hoy = hoyLocal();
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() + DIAS_RESERVA);
  const hoyClave = claveFecha(hoy);
  const limiteClave = claveFecha(limite);

  $('#tituloMes').textContent = `${MESES[mes]} ${año}`;
  $('#mesAnterior').disabled = (año * 12 + mes) <= (hoy.getFullYear() * 12 + hoy.getMonth());
  $('#mesSiguiente').disabled = (año * 12 + mes) >= (limite.getFullYear() * 12 + limite.getMonth());

  const primerDia = new Date(año, mes, 1).getDay();
  const diasMes = new Date(año, mes + 1, 0).getDate();

  let html = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
    .map((d) => `<div class="cal-cab">${d}</div>`).join('');
  html += '<div></div>'.repeat(primerDia);

  for (let dia = 1; dia <= diasMes; dia++) {
    const fecha = claveFecha(new Date(año, mes, dia));
    const reserva = reservasRango.find((r) => r.amenidad_id === amenidadActual && r.fecha === fecha);

    let clase = 'libre';
    let atributos = `data-fecha="${fecha}"`;

    if (fecha < hoyClave || fecha > limiteClave) {
      clase = 'no-disponible';
    } else if (reserva?.es_mia) {
      clase = 'mia';
      atributos += ` data-reserva="${reserva.reservacion_id}"`;
    } else if (reserva) {
      clase = 'ocupado';
    }

    const deshabilitado = clase === 'libre' || clase === 'mia' ? '' : 'disabled';
    html += `<button type="button" class="cal-dia ${clase}" ${atributos} ${deshabilitado}>${dia}</button>`;
  }

  $('#calendario').innerHTML = html;

  const mias = reservasRango.filter((r) => r.es_mia);
  $('#misReservas').innerHTML = mias.length === 0
    ? '<p class="hint">No tienes reservaciones activas.</p>'
    : mias.map((r) => {
        const nombre = amenidades.find((a) => a.id === r.amenidad_id)?.nombre ?? 'Amenidad';
        const cuando = new Date(`${r.fecha}T12:00:00`).toLocaleDateString('es-MX', {
          weekday: 'long', day: 'numeric', month: 'long',
        });
        return `
          <div class="reserva-mia">
            <span>${escapeHTML(nombre)}, ${escapeHTML(cuando)}</span>
            <button class="btn-link peligro" type="button" data-reserva="${r.reservacion_id}">Cancelar</button>
          </div>
        `;
      }).join('');
}

async function reservarDia(fecha) {
  const nombre = amenidades.find((a) => a.id === amenidadActual)?.nombre ?? 'la amenidad';
  if (!confirm(`¿Apartar ${nombre.toLowerCase()} el ${fecha}?`)) return;

  const { error } = await supabaseClient.rpc('reservar_amenidad', {
    p_amenidad_id: amenidadActual,
    p_fecha: fecha,
  });

  if (error) {
    console.error(error);
    const m = error.message;
    return mostrarAviso(
      m.includes('ya está apartado') ? 'Ese día ya está apartado.'
        : m.includes('activa') ? 'Ya tienes una reservación activa. Cancélala para apartar otra.'
        : m.includes('60 días') ? 'Solo puedes apartar con hasta 60 días de anticipación.'
        : 'No se pudo apartar. Intenta de nuevo.'
    );
  }

  mostrarAviso('Día apartado.');
  cargarCalendarioDatos();
}

async function cancelarReserva(id) {
  if (!confirm('¿Cancelar esta reservación?')) return;

  const { error } = await supabaseClient.rpc('cancelar_reservacion', { p_id: id });

  if (error) {
    console.error(error);
    return mostrarAviso('No se pudo cancelar la reservación.');
  }

  mostrarAviso('Reservación cancelada.');
  cargarCalendarioDatos();
}

async function manejarClicReserva(e) {
  const boton = e.target.closest('[data-fecha], [data-reserva]');
  if (!boton || boton.disabled) return;

  if (boton.dataset.reserva) return cancelarReserva(boton.dataset.reserva);
  if (boton.dataset.fecha) return reservarDia(boton.dataset.fecha);
}

$('#selectorAmenidad').addEventListener('click', (e) => {
  const boton = e.target.closest('[data-amenidad]');
  if (!boton) return;
  amenidadActual = boton.dataset.amenidad;
  renderSelectorAmenidad();
  renderCalendario();
});

$('#mesAnterior').addEventListener('click', () => {
  mesVisible.setMonth(mesVisible.getMonth() - 1);
  renderCalendario();
});

$('#mesSiguiente').addEventListener('click', () => {
  mesVisible.setMonth(mesVisible.getMonth() + 1);
  renderCalendario();
});

$('#calendario').addEventListener('click', manejarClicReserva);
$('#misReservas').addEventListener('click', manejarClicReserva);

document.querySelector('[data-target="view-reservar"]')
  .addEventListener('click', iniciarReservas);

let pagoDatos = null;

async function cargarPago() {
  if (!usuarioActual || !$('#estatusTexto')) return;

  const { data, error } = await supabaseClient.rpc('mi_pago');

  if (error || !data) {
    console.error(error);
    pagoActivo = false;
    pagoDatos = null;
    $('#estatusTexto').textContent = 'No se pudo verificar';
    $('#estatusTexto').className = 'estatus estatus-vencido';
    $('#estatusVence').textContent = 'Abre esta sección de nuevo para intentarlo otra vez.';
    $('#btnPagar').hidden = true;
    aplicarBloqueoPago();
    return;
  }

  pagoDatos = data;
  const activo = data.activo === true;
  pagoActivo = activo;

  $('#estatusTexto').textContent = activo ? 'Activo' : 'Vencido';
  $('#estatusTexto').className = `estatus ${activo ? 'estatus-activo' : 'estatus-vencido'}`;

  $('#estatusVence').textContent = (data.vence
    ? `Vence el ${new Date(data.vence + 'T12:00:00').toLocaleDateString('es-MX', {
        day: 'numeric', month: 'long', year: 'numeric',
      })}`
    : 'Sin pago registrado') + (activo ? '' : ' · Paga para desbloquear la app');

  $('#btnPagar').hidden = false;
  aplicarBloqueoPago();
}

function mostrarDatosPago() {
  if (!pagoDatos) return;
  $('#pagoBanco').textContent = pagoDatos.banco ?? 'Por confirmar';
  $('#pagoClabe').textContent = pagoDatos.clabe ?? 'Por confirmar';
  $('#pagoBeneficiario').textContent = pagoDatos.beneficiario ?? 'Por confirmar';
  $('#pagoReferencia').textContent = pagoDatos.referencia ?? '';
  $('#modalPago').hidden = false;
}

$('#btnPagar').addEventListener('click', mostrarDatosPago);
$('#cerrarPago').addEventListener('click', () => {
  $('#modalPago').hidden = true;
});

// Con pago vencido, solo se puede usar Mi cuenta
function aplicarBloqueoPago() {
  const bloqueado = pagoActivo === false;
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.disabled = bloqueado && tab.dataset.target !== 'view-perfil';
  });
}
