let audioCtx = null;

function desbloquearAudio() {
  if (!audioCtx) {
    const Contexto = window.AudioContext || window.webkitAudioContext;
    if (!Contexto) return;
    audioCtx = new Contexto();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function sonarAlarma(duracionMs = 5000) {
  if (navigator.vibrate) navigator.vibrate([700, 300, 700, 300, 700, 300, 700, 300, 700]);

  desbloquearAudio();
  if (!audioCtx || audioCtx.state !== 'running') return;

  const inicio = audioCtx.currentTime;
  const fin = inicio + duracionMs / 1000;

  const oscilador = audioCtx.createOscillator();
  const ganancia = audioCtx.createGain();
  oscilador.type = 'sawtooth';

  // Sirena: sube y baja entre 700 y 1200 Hz cada medio segundo
  oscilador.frequency.setValueAtTime(700, inicio);
  for (let t = 0; t < duracionMs / 1000; t += 0.5) {
    const base = inicio + t;
    oscilador.frequency.linearRampToValueAtTime(1200, base + 0.25);
    oscilador.frequency.linearRampToValueAtTime(700, base + 0.5);
  }

  ganancia.gain.setValueAtTime(0.18, inicio);
  ganancia.gain.setValueAtTime(0.18, fin - 0.3);
  ganancia.gain.linearRampToValueAtTime(0.0001, fin);

  oscilador.connect(ganancia).connect(audioCtx.destination);
  oscilador.start(inicio);
  oscilador.stop(fin + 0.05);
}

// Los navegadores exigen un toque del usuario para permitir sonido
document.addEventListener('pointerdown', desbloquearAudio, { passive: true });

function iniciarAlertas(cliente, { usuarioId = null, alRecibir = null } = {}) {
  cliente
    .channel('alertas-sos')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'publicaciones', filter: 'tipo=eq.alerta' },
      (payload) => {
        const alerta = payload.new;
        if (usuarioId && alerta.autor_id === usuarioId) return;

        sonarAlarma();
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
}
