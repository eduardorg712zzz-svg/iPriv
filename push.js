function urlBase64ToUint8Array(base64Url) {
  const relleno = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + relleno).replace(/-/g, '+').replace(/_/g, '/');
  const crudo = atob(base64);
  return Uint8Array.from([...crudo].map((c) => c.charCodeAt(0)));
}

async function activarNotificaciones(cliente, usuarioId) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return {
      ok: false,
      motivo: 'Agrega la app a la pantalla de inicio desde Safari (iOS 16.4 o más reciente).',
    };
  }

  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    return {
      ok: false,
      motivo: 'Activa las notificaciones en Ajustes del iPhone para la app.',
    };
  }

  const registro = await navigator.serviceWorker.ready;

  const existente = await registro.pushManager.getSubscription();
  if (existente) {
    await existente.unsubscribe();
  }

  const suscripcion = await registro.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(CONFIG.VAPID_PUBLIC_KEY),
  });

  const datos = suscripcion.toJSON();

  const { error } = await cliente.from('dispositivos_push').upsert(
    { usuario_id: usuarioId, endpoint: datos.endpoint, suscripcion: datos },
    { onConflict: 'endpoint' }
  );

  if (error) {
    console.error(error);
    return { ok: false, motivo: 'No se pudo guardar este celular para las alertas.' };
  }

  await cliente
    .from('dispositivos_push')
    .delete()
    .eq('usuario_id', usuarioId)
    .neq('endpoint', datos.endpoint);

  return { ok: true };
}
