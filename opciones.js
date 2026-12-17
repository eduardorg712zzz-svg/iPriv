const MAX_OPCIONES = 10;

function iniciarEditorOpciones(contenedorId, botonId) {
  const contenedor = document.getElementById(contenedorId);
  const boton = document.getElementById(botonId);

  const filas = () => contenedor.querySelectorAll('.fila-opcion');

  function actualizar() {
    const cantidad = filas().length;
    filas().forEach((fila) => {
      fila.querySelector('.quitar-opcion').hidden = cantidad <= 2;
    });
    boton.hidden = cantidad >= MAX_OPCIONES;
  }

  function agregarFila() {
    const fila = document.createElement('div');
    fila.className = 'fila-opcion';
    fila.innerHTML = `
      <input type="text" name="opcion" maxlength="80" placeholder="Opción" />
      <button type="button" class="quitar-opcion" aria-label="Quitar opción">×</button>
    `;
    fila.querySelector('.quitar-opcion').addEventListener('click', () => {
      fila.remove();
      actualizar();
    });
    contenedor.appendChild(fila);
    actualizar();
  }

  boton.addEventListener('click', () => {
    if (filas().length < MAX_OPCIONES) agregarFila();
  });

  function reiniciar() {
    contenedor.innerHTML = '';
    agregarFila();
    agregarFila();
  }

  function obtener() {
    return Array.from(contenedor.querySelectorAll('input[name="opcion"]'))
      .map((input) => input.value.trim())
      .filter(Boolean);
  }

  reiniciar();

  return { reiniciar, obtener };
}
