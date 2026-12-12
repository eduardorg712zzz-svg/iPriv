function iniciarAlertas(cliente, { usuarioId = null, alRecibir = null } = {}) {
  cliente
    .channel('alertas-sos')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'publicaciones', filter: 'tipo=eq.alerta' },
      (payload) => {
        const alerta = payload.new;
        if (usuarioId && alerta.autor_id === usuarioId) return;

        mostrarBannerAlerta('Alerta SOS: un vecino pidió ayuda. Toca para cerrar.');
        if (alRecibir) alRecibir(alerta);
      }
    )
    .subscribe();
}

function mostrarBannerAlerta(texto) {
  let caja = document.getElementById('bannerAlerta');

  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'bannerAlerta';
    caja.setAttribute('role', 'alert');
    caja.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:50;background:#D7263D;color:#fff;' +
      'padding:18px 16px;font-weight:700;text-align:center;font-size:1.05rem;cursor:pointer;';
    caja.addEventListener('click', () => caja.remove());
    document.body.appendChild(caja);
  }

  caja.textContent = texto;
  if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 400]);
}