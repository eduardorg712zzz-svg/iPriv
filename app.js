const LABELS = {
  clasificado: 'Clasificado',
  reporte: 'Reporte',
  comunicado: 'Comunicado',
  alerta: 'Alerta',
};

const SOS_HOLD_MS = 2000;

let usuarioActual = null;


const $ = (selector) => document.querySelector(selector);

const escapeHTML = (valor = '') =>
  String(valor).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

const fmtHora = (fecha) =>
  new Date(fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

const fmtFecha = (fecha) =>
  new Date(fecha).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

let avisoTimer = null;

function mostrarAviso(texto) {
  const aviso = $('#aviso');
  aviso.textContent = texto;
  aviso.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { aviso.hidden = true; }, 4000);
}


function mostrarVista(id) {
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
  if (id === 'view-codigos') cargarCodigos();
  window.scrollTo(0, 0);
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => mostrarVista(tab.dataset.target));
});


function tarjetaPublicacion(p) {
  const esMia = p.autor_id === usuarioActual?.id;
  const autor = esMia ? 'Tú' : (p.perfiles?.nombre || 'Vecino');
  const casa = !esMia && p.perfiles?.casa ? `, casa ${p.perfiles.casa}` : '';
  const resuelto = p.estatus === 'resuelto';

  return `
    <article class="card tipo-${escapeHTML(p.tipo)}">
      <header class="card-head">
        <span class="tag">${LABELS[p.tipo] ?? escapeHTML(p.tipo)}${resuelto ? ' (resuelto)' : ''}</span>
        <time datetime="${escapeHTML(p.created_at)}">${fmtFecha(p.created_at)}, ${fmtHora(p.created_at)}</time>
      </header>
      <h3>${escapeHTML(p.titulo)}</h3>
      ${p.descripcion ? `<p>${escapeHTML(p.descripcion)}</p>` : ''}
      <footer class="card-foot">
        <span>${escapeHTML(autor + casa)}</span>
        ${p.precio != null ? `<strong>$${Number(p.precio).toLocaleString('es-MX')}</strong>` : ''}
        ${p.telefono ? `<a href="tel:${escapeHTML(p.telefono)}">Llamar</a>` : ''}
      </footer>
    </article>
  `;
}

async function cargarFeed() {
  const feed = $('#feed');

  const { data, error } = await supabaseClient
    .from('publicaciones')
    .select('id, autor_id, tipo, titulo, descripcion, precio, telefono, estatus, created_at, perfiles(nombre, casa)')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error(error);
    feed.innerHTML = '<p class="empty">No se pudieron cargar las publicaciones. Intenta de nuevo.</p>';
    return;
  }

  if (data.length === 0) {
    feed.innerHTML = '<p class="empty">Todavía no hay publicaciones. Usa "Publicar" para compartir algo con tus vecinos.</p>';
    return;
  }

  feed.innerHTML = data.map(tarjetaPublicacion).join('');
}

$('#formPublicar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const boton = e.target.querySelector('button[type="submit"]');
  const datos = Object.fromEntries(new FormData(e.target));

  const precioTexto = datos.precio.trim();
  const precio = precioTexto ? Number(precioTexto) : null;
  if (precio !== null && (Number.isNaN(precio) || precio < 0)) {
    mostrarAviso('El precio debe ser un número válido.');
    return;
  }

  boton.disabled = true;
  const { error } = await supabaseClient.from('publicaciones').insert({
    autor_id: usuarioActual.id,
    tipo: datos.tipo,
    titulo: datos.titulo.trim(),
    descripcion: datos.descripcion.trim() || null,
    precio,
    telefono: datos.telefono.trim() || null,
    estatus: datos.estatus,
  });
  boton.disabled = false;

  if (error) {
    console.error(error);
    mostrarAviso('No se pudo publicar. Intenta de nuevo.');
    return;
  }

  e.target.reset();
  mostrarVista('view-inicio');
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
    .select('id, codigo, visitante, expira_at')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) {
    console.error(error);
    lista.innerHTML = '<li class="hint">No se pudieron cargar los códigos.</li>';
    return;
  }

  const ahora = Date.now();
  lista.innerHTML = data.map((c) => {
    const vigente = new Date(c.expira_at).getTime() > ahora;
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
        <span class="codigo-estado">
          ${vigente ? `Vigente hasta las ${fmtHora(c.expira_at)}` : 'Caducado'}
        </span>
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
  const expira = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  mostrarQR(codigo, visitante, expira);
  cargarCodigos();
});


const sosBtn = $('#sosBtn');
let sosTimer = null;

function iniciarSOS(e) {
  e.preventDefault();
  sosBtn.classList.add('holding');
  sosTimer = setTimeout(activarSOS, SOS_HOLD_MS);
}

function cancelarSOS() {
  clearTimeout(sosTimer);
  sosBtn.classList.remove('holding');
}

async function activarSOS() {
  cancelarSOS();

  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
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
  mostrarAviso('Alerta publicada. Las notificaciones al vigilante llegan en el siguiente paso.');
}

sosBtn.addEventListener('pointerdown', iniciarSOS);
['pointerup', 'pointerleave', 'pointercancel'].forEach((evento) => {
  sosBtn.addEventListener(evento, cancelarSOS);
});
sosBtn.addEventListener('contextmenu', (e) => e.preventDefault());


supabaseClient.auth.onAuthStateChange((evento, sesion) => {
  usuarioActual = sesion?.user ?? null;

  if (!usuarioActual) {
    $('#feed').innerHTML = '';
    $('#listaCodigos').innerHTML = '';
    return;
  }

  if (['INITIAL_SESSION', 'SIGNED_IN', 'USER_UPDATED'].includes(evento)) {
    cargarFeed();
  }
});

let alertasIniciadas = false;

supabaseClient.auth.onAuthStateChange((evento, sesion) => {
  if (sesion && !alertasIniciadas) {
    alertasIniciadas = true;
    iniciarAlertas(supabaseClient, {
      usuarioId: sesion.user.id,
      alRecibir: () => cargarFeed(),
    });
  }
});

$('#btnAlertas').addEventListener('click', async () => {
  if (!usuarioActual) return;
  const resultado = await activarNotificaciones(supabaseClient, usuarioActual.id);
  mostrarAviso(resultado.ok ? 'Alertas activadas en este celular.' : resultado.motivo);
});
