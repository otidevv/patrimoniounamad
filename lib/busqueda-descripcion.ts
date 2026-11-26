// Convierte el texto que escribe el usuario en términos para buscar en la
// descripción de los bienes del SIGA (función pura, probada con Jest).
//
// - Cada palabra debe aparecer, en cualquier orden ("computadora portatil"
//   encuentra "COMPUTADORA PERSONAL PORTATIL").
// - Sin tildes: la consulta usa una intercalación que las ignora.
// - Sinónimos: en el SIGA no existe "LAPTOP", se registra como
//   "COMPUTADORA PERSONAL PORTATIL".

const PALABRAS_VACIAS = new Set(["DE", "DEL", "LA", "EL", "LOS", "LAS", "Y", "PARA", "CON", "EN", "A", "UN", "UNA"])

// Cada término del usuario se reemplaza por cualquiera de estas frases
const SINONIMOS: Record<string, string[]> = {
  LAPTOP: ["COMPUTADORA PERSONAL PORTATIL", "LAPTOP", "NOTEBOOK"],
  LAPTOPS: ["COMPUTADORA PERSONAL PORTATIL", "LAPTOP", "NOTEBOOK"],
  NOTEBOOK: ["COMPUTADORA PERSONAL PORTATIL", "LAPTOP", "NOTEBOOK"],
  PC: ["COMPUTADORA PERSONAL", "UNIDAD CENTRAL DE PROCESO", "CPU"],
  CPU: ["UNIDAD CENTRAL DE PROCESO", "CPU"],
  MONITOR: ["MONITOR", "PANTALLA"],
  PROYECTOR: ["PROYECTOR", "PROYECTOR MULTIMEDIA"],
}

const MAXIMO_TERMINOS = 6

export function quitarTildes(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "")
}

// Escapa los comodines de LIKE de SQL Server
function escaparLike(texto: string): string {
  return texto.replace(/[[%_]/g, (c) => `[${c}]`)
}

/**
 * Devuelve grupos de patrones LIKE: el bien debe coincidir con al menos un
 * patrón de cada grupo. Lista vacía si no hay nada que buscar.
 */
export function terminosBusquedaDescripcion(texto: string): string[][] {
  const palabras = quitarTildes(texto)
    .toUpperCase()
    .split(/[^A-Z0-9Ñ./-]+/)
    .filter((p) => p.length > 0 && !PALABRAS_VACIAS.has(p))

  const unicas = [...new Set(palabras)].slice(0, MAXIMO_TERMINOS)
  return unicas.map((p) => (SINONIMOS[p] ?? [p]).map((frase) => `%${escaparLike(frase)}%`))
}
