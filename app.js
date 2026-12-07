// ============================================
// Mi Privada: lógica de la app (versión inicial)
// Por ahora los datos viven en memoria.
// Cuando conectemos Supabase, cada bloque marcado
// con TODO se reemplaza por una llamada a la base de datos.
// ============================================

const LABELS = {
  clasificado: 'Clasificado',
  reporte: 'Reporte',
  comunicado: 'Comunicado',
  alerta: 'Alerta',
};

// Sin 0, O, 1 ni I para que el código no se confunda al leerlo en la caseta
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_HOURS_VALID = 2;
const SOS_HOLD_MS = 2000;

// Datos de prueba
const state = {
  publicaciones: [
    {
      id: crypto.randomUUID(),
      tipo: 'comunicado',
      titulo: 'Corte de agua el jueves',
      descripcion: 'Habrá corte de 9:00 a 13:00 por mantenimiento de la red.',
      autor: 'Administración',
      fecha: new Date(Date.now() - 3600 * 1000),
      estatus: 'activo',
    },
    {
      id: crypto.randomUUID(),
      tipo: 'reporte',
      titulo: 'Luminaria apagada',
      descripcion: 'La luz de la calle no enciende desde anoche.',
      autor: 'Vecino',
      fecha: new Date(Date.now() - 2 * 3600 * 1000),
      estatus: 'activo',
    },
    {
      id: crypto.randomUUID(),
      tipo: 'clasificado',
      titulo: 'Bicicleta en venta',
      descripcion: 'Rodada 26, en buen estado.',
      precio: '1200',
      telefono: '',
      autor: 'Vecino',
      fecha: new Date(Date.now() - 5 * 3600 * 1000),
      estatus: 'activo',
    },
  ],
  codigos: [],
};

// ---------- Utilidades ----------

const $ = (selector) => document.querySelector(selector);

const escapeHTML = (valor = '') =>
  String(valor).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

const fmtHora = (fecha) =>
  new Date(fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

const fmtFecha = (fecha) =>
  new Date(fecha).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

// ---------- Navegación entre pantallas ----------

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
  if (id === 'view-codigos') renderCodigos();
  window.scrollTo(0, 0);
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => mostrarVista(tab.dataset.target));
});

// ---------- Aviso emergente ----------

let avisoTimer = null;

function mostrarAviso(texto) {
  const aviso = $('#aviso');
  aviso.textContent = texto;
  aviso.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { aviso.hidden = true; }, 4000);
}

// ---------- Feed ----------

function renderFeed() {
  const feed = $('#feed');
  const items = [...state.publicaciones].sort((a, b) => b.fecha - a.fecha);

  if (items.length === 0) {
    feed.innerHTML = '<p class="empty">Todavía no hay publicaciones. Usa "Publicar" para compartir algo con tus vecinos.</p>';
    return;
  }

  feed.innerHTML = items.map((p) => `
    <article class="card tipo-${p.tipo}">
      <header class="card-head">
        <span class="tag">${LABELS[p.tipo] ?? escapeHTML(p.tipo)}</span>
        <time datetime="${new Date(p.fecha).toISOString()}">${fmtFecha(p.fecha)}, ${fmtHora(p.fecha)}</time>
      </header>
      <h3>${escapeHTML(p.titulo)}</h3>
      ${p.descripcion ? `<p>${escapeHTML(p.descripcion)}</p>` : ''}
      <footer class="card-foot">
        <span>${escapeHTML(p.autor)}</span>
        ${p.precio ? `<strong>$${escapeHTML(p.precio)}</strong>` : ''}
        ${p.telefono ? `<a href="tel:${escapeHTML(p.telefono)}">Llamar</a>` : ''}
      </footer>
    </article>
  `).join('');
}

// Publicar desde el formulario
$('#formPublicar').addEventListener('submit', (e) => {
  e.preventDefault();
  const datos = Object.fromEntries(new FormData(e.target));

  state.publicaciones.push({
    id: crypto.randomUUID(),
    ...datos,
    autor: 'Tú',
    fecha: new Date(),
  });

  // TODO Supabase: insertar en la tabla "publicaciones"
  e.target.reset();
  renderFeed();
  mostrarVista('view-inicio');
});

// ---------- Códigos de acceso ----------

function generarCodigo() {
  const numeros = new Uint32Array(6);
  crypto.getRandomValues(numeros);
  return Array.from(numeros, (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('');
}

function renderCodigos() {
  const lista = $('#listaCodigos');
  const ahora = Date.now();

  if (state.codigos.length === 0) {
    lista.innerHTML = '';
    return;
  }

  lista.innerHTML = state.codigos.map((c) => {
    const vigente = c.expira > ahora;
    return `
      <li class="codigo ${vigente ? '' : 'caducado'}">
        <div>
          <p class="codigo-valor">${c.codigo}</p>
          <p class="hint">Para ${escapeHTML(c.visitante)}</p>
        </div>
        <span class="codigo-estado">
          ${vigente ? `Vigente hasta las ${fmtHora(c.expira)}` : 'Caducado'}
        </span>
      </li>
    `;
  }).join('');
}

$('#formCodigo').addEventListener('submit', (e) => {
  e.preventDefault();
  const visitante = new FormData(e.target).get('visitante').trim();
  if (!visitante) return;

  // TODO Supabase: el código debe generarse en el servidor (función de base de datos
  // o Edge Function), no en el celular, para que no se pueda falsificar.
  state.codigos.unshift({
    id: crypto.randomUUID(),
    codigo: generarCodigo(),
    visitante,
    expira: Date.now() + CODE_HOURS_VALID * 3600 * 1000,
  });

  e.target.reset();
  renderCodigos();
});

// ---------- Botón SOS (mantener presionado) ----------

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

function activarSOS() {
  cancelarSOS();

  // Vibración: funciona en Android. iPhone no la soporta en navegadores web.
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);

  state.publicaciones.push({
    id: crypto.randomUUID(),
    tipo: 'alerta',
    titulo: 'Alerta de emergencia',
    descripcion: 'Un vecino pidió ayuda desde la app.',
    autor: 'Tú',
    fecha: new Date(),
    estatus: 'activo',
  });

  // TODO Supabase: insertar en "alertas" y disparar
  // (1) notificación push a todos los vecinos y (2) aviso al vigilante.
  renderFeed();
  mostrarVista('view-inicio');
  mostrarAviso('Alerta registrada. Cuando se conecte la base de datos, avisará a vecinos y vigilancia.');
}

sosBtn.addEventListener('pointerdown', iniciarSOS);
['pointerup', 'pointerleave', 'pointercancel'].forEach((evento) => {
  sosBtn.addEventListener(evento, cancelarSOS);
});
sosBtn.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- Inicio ----------

renderFeed();
