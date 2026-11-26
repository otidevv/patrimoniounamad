// Lógica pura del módulo de licencias de software y suscripciones
// (sin acceso a BD, para poder probarla con Jest).

export type EstadoLicencia = "VIGENTE" | "POR_VENCER" | "VENCIDA" | "SIN_FECHA" | "INACTIVA"

// Días de anticipación con los que una licencia pasa a "por vencer"
export const DIAS_ALERTA_VENCIMIENTO = 60

// Vigencia que se propone al registrar desde el SIGA (casi todas son anuales)
export const MESES_VIGENCIA_POR_DEFECTO = 12

const MS_POR_DIA = 24 * 60 * 60 * 1000

export const ETIQUETAS_ESTADO: Record<EstadoLicencia, string> = {
  VIGENTE: "Vigente",
  POR_VENCER: "Por vencer",
  VENCIDA: "Vencida",
  SIN_FECHA: "Sin fecha de fin",
  INACTIVA: "De baja",
}

// Tipos de licencia para los reportes (p. ej. pregunta 31: licencias vigentes
// de software al cierre del año, según su tipo). Los que tienen esSoftware
// false (certificados SSL, suscripciones a contenido) se pueden excluir.
export const TIPOS_LICENCIA = [
  { value: "SISTEMA_OPERATIVO", label: "Sistema operativo", esSoftware: true },
  { value: "OFIMATICA", label: "Ofimática", esSoftware: true },
  { value: "SEGURIDAD", label: "Antivirus y seguridad informática", esSoftware: true },
  { value: "BASE_DATOS", label: "Base de datos", esSoftware: true },
  { value: "CORREO_COLABORACION", label: "Correo y colaboración en la nube", esSoftware: true },
  { value: "DISENO_MULTIMEDIA", label: "Diseño, ingeniería y multimedia", esSoftware: true },
  { value: "ACADEMICO_INVESTIGACION", label: "Académico e investigación (antiplagio)", esSoftware: true },
  { value: "GESTION_PRODUCTIVIDAD", label: "Gestión, análisis y productividad", esSoftware: true },
  { value: "INFRAESTRUCTURA_TI", label: "Infraestructura y administración de TI", esSoftware: true },
  { value: "OTRO", label: "Otro software", esSoftware: true },
  { value: "CERTIFICADO_DIGITAL", label: "Certificado digital (SSL)", esSoftware: false },
  { value: "SUSCRIPCION_CONTENIDO", label: "Suscripción a contenido (bibliotecas, revistas, DOI)", esSoftware: false },
] as const

export type TipoLicencia = (typeof TIPOS_LICENCIA)[number]["value"]

const TIPO_POR_VALOR = new Map<string, (typeof TIPOS_LICENCIA)[number]>(TIPOS_LICENCIA.map((t) => [t.value, t]))

export function esTipoLicencia(valor: unknown): valor is TipoLicencia {
  return typeof valor === "string" && TIPO_POR_VALOR.has(valor)
}

export function etiquetaTipoLicencia(tipo: string): string {
  return TIPO_POR_VALOR.get(tipo)?.label ?? tipo
}

export function tipoEsSoftware(tipo: string): boolean {
  return TIPO_POR_VALOR.get(tipo)?.esSoftware ?? true
}

// Reglas en orden: la primera que coincide gana (contenido antes que "base de datos")
const REGLAS_TIPO: [RegExp, TipoLicencia][] = [
  [/CERTIFICADO/, "CERTIFICADO_DIGITAL"],
  [/BIBLIOGRAF|BIBLIOTECA|REVISTA|LIBROS? ELECTR|IDENTIFICADOR DE OBJETOS|\bDOI\b|BANCO DE SONIDOS|RECURSOS AUDIOVISUALES/, "SUSCRIPCION_CONTENIDO"],
  [/SISTEMA OPERATIVO/, "SISTEMA_OPERATIVO"],
  [/OFIMATICA|OFFICE|OFICCE/, "OFIMATICA"],
  [/ANTIVIRUS|AMENAZA|FIREWALL|SEGURIDAD|FUGA DE INFORMACI|VULNERABILIDAD|CORRELACI/, "SEGURIDAD"],
  [/PLAGIO|ORIGINALIDAD|TURNITIN/, "ACADEMICO_INVESTIGACION"],
  [/BASES? DE DATOS/, "BASE_DATOS"],
  [/CORREO|COLABORACI|NUBE|CLOUD|VIDEO ?CONFERENCIA/, "CORREO_COLABORACION"],
  [/REMOTO|RESPALDO|BACKUP|SERVIDOR DE APLICACIONES|INTEGRACION CONTINUA|TELEFONIA/, "INFRAESTRUCTURA_TI"],
  [/DISE[NÑ]O|VIDEO|AUDIO|ANIMACI|ILUSTRACI|AUTOCAD|MODELAMIENTO|IMAGEN|CINE|GRAFIC/, "DISENO_MULTIMEDIA"],
  [/PROYECTOS|INTELIGENCIA ARTIFICIAL|ESTAD[IÍ]STIC|POWER BI|GESTI[OÓ]N/, "GESTION_PRODUCTIVIDAD"],
]

function normalizar(texto: string): string {
  return texto.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

/**
 * Propone el tipo a partir de los textos en orden de prioridad: primero el
 * nombre del ítem del catálogo SIGA y, si no basta, el concepto de la orden.
 */
export function sugerirTipoLicencia(...textos: (string | null | undefined)[]): TipoLicencia {
  for (const texto of textos) {
    if (!texto) continue
    const limpio = normalizar(texto)
    for (const [regla, tipo] of REGLAS_TIPO) {
      if (regla.test(limpio)) return tipo
    }
  }
  return "OTRO"
}

// Perú no tiene horario de verano: la fecha local es siempre UTC-5.
// Las fechas de licencia se guardan como medianoche UTC del día indicado.
export function hoyEnLima(ahora: Date = new Date()): Date {
  return new Date(ahora.getTime() - 5 * 60 * 60 * 1000)
}

function inicioDelDia(fecha: Date): number {
  return Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate())
}

/**
 * Días que faltan hasta la fecha de fin (negativo si ya venció).
 * El día de vencimiento cuenta como vigente (0 días restantes).
 */
export function diasParaVencer(fechaFin: Date | string, hoy: Date = hoyEnLima()): number {
  const fin = typeof fechaFin === "string" ? new Date(fechaFin) : fechaFin
  return Math.round((inicioDelDia(fin) - inicioDelDia(hoy)) / MS_POR_DIA)
}

export function calcularEstadoLicencia(
  licencia: { fechaFin: Date | string | null; activo: boolean },
  hoy: Date = hoyEnLima()
): { estado: EstadoLicencia; diasRestantes: number | null } {
  if (!licencia.activo) return { estado: "INACTIVA", diasRestantes: null }
  if (!licencia.fechaFin) return { estado: "SIN_FECHA", diasRestantes: null }

  const dias = diasParaVencer(licencia.fechaFin, hoy)
  if (dias < 0) return { estado: "VENCIDA", diasRestantes: dias }
  if (dias <= DIAS_ALERTA_VENCIMIENTO) return { estado: "POR_VENCER", diasRestantes: dias }
  return { estado: "VIGENTE", diasRestantes: dias }
}

/**
 * Suma meses a una fecha y resta un día (una licencia anual iniciada el
 * 10/02/2026 vence el 09/02/2027).
 */
export function calcularFechaFin(inicio: Date | string, meses: number): Date {
  const base = typeof inicio === "string" ? new Date(inicio) : inicio
  const anio = base.getUTCFullYear()
  const mes = base.getUTCMonth() + meses
  const ultimoDiaMesDestino = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate()
  // 31/01 + 1 mes: febrero no tiene día 31, así que vence el último día de febrero
  if (base.getUTCDate() > ultimoDiaMesDestino) return new Date(Date.UTC(anio, mes, ultimoDiaMesDestino))
  return new Date(Date.UTC(anio, mes, base.getUTCDate()) - MS_POR_DIA)
}

export interface ResumenLicencias {
  total: number
  vigentes: number
  porVencer: number
  vencidas: number
  sinFecha: number
  montoVigente: number
}

export function resumirLicencias(
  licencias: { estado: EstadoLicencia; montoSoles: number | null }[]
): ResumenLicencias {
  const resumen: ResumenLicencias = {
    total: 0, vigentes: 0, porVencer: 0, vencidas: 0, sinFecha: 0, montoVigente: 0,
  }
  for (const l of licencias) {
    if (l.estado === "INACTIVA") continue
    resumen.total++
    if (l.estado === "VIGENTE") resumen.vigentes++
    if (l.estado === "POR_VENCER") resumen.porVencer++
    if (l.estado === "VENCIDA") resumen.vencidas++
    if (l.estado === "SIN_FECHA") resumen.sinFecha++
    if (l.estado === "VIGENTE" || l.estado === "POR_VENCER") resumen.montoVigente += l.montoSoles ?? 0
  }
  return resumen
}

interface LicenciaParaCorte {
  tipo: string
  cantidad: number | null
  montoSoles: number | null
  fechaOrden: Date | string | null
  fechaInicio: Date | string | null
  fechaFin: Date | string | null
  activo: boolean
}

function aFecha(valor: Date | string): Date {
  return typeof valor === "string" ? new Date(valor) : valor
}

/**
 * ¿La licencia estaba vigente en la fecha de corte?
 * - Ya había empezado (inicio o, si falta, fecha de la orden <= corte).
 * - Su fin es igual o posterior al corte. Sin fecha de fin se considera
 *   perpetua y cuenta solo si sigue activa (no dada de baja).
 */
export function estaVigenteEn(licencia: LicenciaParaCorte, corte: Date): boolean {
  const inicio = licencia.fechaInicio ?? licencia.fechaOrden
  if (inicio && aFecha(inicio).getTime() > corte.getTime()) return false
  if (licencia.fechaFin) return aFecha(licencia.fechaFin).getTime() >= corte.getTime()
  return licencia.activo
}

export interface FilaReporteTipo {
  tipo: string
  etiqueta: string
  esSoftware: boolean
  registros: number
  cantidad: number
  registrosSinCantidad: number
  perpetuas: number
  montoSoles: number
}

export interface ReporteVigentes<T> {
  corte: Date
  filas: FilaReporteTipo[]
  total: Omit<FilaReporteTipo, "tipo" | "etiqueta" | "esSoftware">
  licencias: T[]
}

/**
 * Licencias vigentes a una fecha de corte agrupadas por tipo.
 * Si una licencia no tiene cantidad se cuenta como 1 y se informa aparte
 * (registrosSinCantidad) para que se complete.
 */
export function reporteVigentesPorTipo<T extends LicenciaParaCorte>(
  licencias: T[],
  corte: Date,
  opciones: { soloSoftware?: boolean } = {}
): ReporteVigentes<T> {
  const vigentes = licencias.filter(
    (l) => estaVigenteEn(l, corte) && (!opciones.soloSoftware || tipoEsSoftware(l.tipo))
  )

  const porTipo = new Map<string, FilaReporteTipo>()
  for (const l of vigentes) {
    let fila = porTipo.get(l.tipo)
    if (!fila) {
      fila = {
        tipo: l.tipo,
        etiqueta: etiquetaTipoLicencia(l.tipo),
        esSoftware: tipoEsSoftware(l.tipo),
        registros: 0,
        cantidad: 0,
        registrosSinCantidad: 0,
        perpetuas: 0,
        montoSoles: 0,
      }
      porTipo.set(l.tipo, fila)
    }
    fila.registros++
    fila.cantidad += l.cantidad ?? 1
    if (l.cantidad === null) fila.registrosSinCantidad++
    if (!l.fechaFin) fila.perpetuas++
    fila.montoSoles += l.montoSoles ?? 0
  }

  // Mismo orden que TIPOS_LICENCIA para que el reporte sea estable
  const orden = new Map<string, number>(TIPOS_LICENCIA.map((t, i) => [t.value, i]))
  const filas = [...porTipo.values()].sort((a, b) => (orden.get(a.tipo) ?? 99) - (orden.get(b.tipo) ?? 99))

  const total = { registros: 0, cantidad: 0, registrosSinCantidad: 0, perpetuas: 0, montoSoles: 0 }
  for (const f of filas) {
    total.registros += f.registros
    total.cantidad += f.cantidad
    total.registrosSinCantidad += f.registrosSinCantidad
    total.perpetuas += f.perpetuas
    total.montoSoles += f.montoSoles
  }

  return { corte, filas, total, licencias: vigentes }
}

export interface LicenciaInput {
  nombre: string
  tipo: TipoLicencia
  descripcion: string | null
  proveedor: string | null
  cantidad: number | null
  montoSoles: number | null
  sigaAnoEje: number | null
  sigaTipoBien: string | null
  sigaNroOrden: number | null
  sigaItem: string | null
  fechaOrden: Date | null
  fechaInicio: Date | null
  fechaFin: Date | null
  dependenciaId: string | null
  responsable: string | null
  observaciones: string | null
  renovable: boolean
  activo: boolean
}

function texto(valor: unknown): string | null {
  if (typeof valor !== "string") return null
  const limpio = valor.trim()
  return limpio === "" ? null : limpio
}

function numero(valor: unknown): number | null | undefined {
  if (valor === null || valor === undefined || valor === "") return null
  const n = typeof valor === "number" ? valor : Number(valor)
  return Number.isFinite(n) ? n : undefined // undefined = inválido
}

// Acepta "YYYY-MM-DD" o ISO; se guarda como medianoche UTC de ese día
function fecha(valor: unknown): Date | null | undefined {
  if (valor === null || valor === undefined || valor === "") return null
  if (typeof valor !== "string") return undefined
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor)
  if (!m) return undefined
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return Number.isNaN(d.getTime()) ? undefined : d
}

/**
 * Valida y normaliza el cuerpo recibido por la API de licencias.
 * Devuelve el dato listo para Prisma o el mensaje de error.
 */
export function validarLicenciaInput(
  body: Record<string, unknown>
): { ok: true; data: LicenciaInput } | { ok: false; error: string } {
  const nombre = texto(body.nombre)
  if (!nombre) return { ok: false, error: "El nombre de la licencia es obligatorio" }

  const tipo = body.tipo === undefined || body.tipo === null || body.tipo === "" ? "OTRO" : body.tipo
  if (!esTipoLicencia(tipo)) return { ok: false, error: "Tipo de licencia inválido" }

  const cantidad = numero(body.cantidad)
  if (cantidad === undefined || (cantidad !== null && (cantidad < 0 || !Number.isInteger(cantidad)))) {
    return { ok: false, error: "La cantidad debe ser un número entero positivo" }
  }
  const montoSoles = numero(body.montoSoles)
  if (montoSoles === undefined || (montoSoles !== null && montoSoles < 0)) {
    return { ok: false, error: "El monto debe ser un número positivo" }
  }

  const fechaOrden = fecha(body.fechaOrden)
  const fechaInicio = fecha(body.fechaInicio)
  const fechaFin = fecha(body.fechaFin)
  if (fechaOrden === undefined || fechaInicio === undefined || fechaFin === undefined) {
    return { ok: false, error: "Fecha inválida (use AAAA-MM-DD)" }
  }
  if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
    return { ok: false, error: "La fecha de fin no puede ser anterior a la de inicio" }
  }

  const sigaTipoBien = texto(body.sigaTipoBien)
  if (sigaTipoBien !== null && sigaTipoBien !== "B" && sigaTipoBien !== "S") {
    return { ok: false, error: "Tipo de orden SIGA inválido" }
  }
  const sigaAnoEje = numero(body.sigaAnoEje)
  const sigaNroOrden = numero(body.sigaNroOrden)
  if (sigaAnoEje === undefined || sigaNroOrden === undefined) {
    return { ok: false, error: "Número de orden SIGA inválido" }
  }

  return {
    ok: true,
    data: {
      nombre,
      tipo,
      descripcion: texto(body.descripcion),
      proveedor: texto(body.proveedor),
      cantidad,
      montoSoles,
      sigaAnoEje,
      sigaTipoBien,
      sigaNroOrden,
      sigaItem: texto(body.sigaItem),
      fechaOrden,
      fechaInicio,
      fechaFin,
      dependenciaId: texto(body.dependenciaId),
      responsable: texto(body.responsable),
      observaciones: texto(body.observaciones),
      renovable: body.renovable !== false,
      activo: body.activo !== false,
    },
  }
}
