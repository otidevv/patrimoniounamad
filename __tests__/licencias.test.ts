import {
  calcularEstadoLicencia,
  calcularFechaFin,
  diasParaVencer,
  hoyEnLima,
  resumirLicencias,
  validarLicenciaInput,
  estaVigenteEn,
  reporteVigentesPorTipo,
  sugerirTipoLicencia,
  DIAS_ALERTA_VENCIMIENTO,
} from "@/lib/licencias"

const HOY = new Date(Date.UTC(2026, 8, 22)) // 22/09/2026
const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`)

describe("calcularFechaFin", () => {
  it("una licencia anual vence el día anterior al aniversario", () => {
    expect(calcularFechaFin("2026-02-10", 12).toISOString().slice(0, 10)).toBe("2027-02-09")
  })

  it("31/01 + 1 mes vence el último día de febrero", () => {
    expect(calcularFechaFin("2026-01-31", 1).toISOString().slice(0, 10)).toBe("2026-02-28")
    expect(calcularFechaFin("2028-01-31", 1).toISOString().slice(0, 10)).toBe("2028-02-29")
  })

  it("inicio el 1 del mes: vence el último día del mes anterior al aniversario", () => {
    expect(calcularFechaFin("2026-03-01", 12).toISOString().slice(0, 10)).toBe("2027-02-28")
  })
})

describe("calcularEstadoLicencia", () => {
  it("vigente si faltan más días que el umbral de alerta", () => {
    expect(calcularEstadoLicencia({ fechaFin: dia("2027-02-09"), activo: true }, HOY)).toEqual({
      estado: "VIGENTE",
      diasRestantes: 140,
    })
  })

  it("por vencer dentro del umbral, incluido el mismo día de vencimiento", () => {
    const limite = new Date(HOY.getTime() + DIAS_ALERTA_VENCIMIENTO * 86400000)
    expect(calcularEstadoLicencia({ fechaFin: limite, activo: true }, HOY).estado).toBe("POR_VENCER")
    expect(calcularEstadoLicencia({ fechaFin: HOY, activo: true }, HOY)).toEqual({
      estado: "POR_VENCER",
      diasRestantes: 0,
    })
  })

  it("vencida desde el día siguiente al fin", () => {
    expect(calcularEstadoLicencia({ fechaFin: dia("2026-09-21"), activo: true }, HOY)).toEqual({
      estado: "VENCIDA",
      diasRestantes: -1,
    })
  })

  it("sin fecha de fin y de baja", () => {
    expect(calcularEstadoLicencia({ fechaFin: null, activo: true }, HOY).estado).toBe("SIN_FECHA")
    expect(calcularEstadoLicencia({ fechaFin: dia("2030-01-01"), activo: false }, HOY).estado).toBe("INACTIVA")
  })

  it("acepta la fecha como texto ISO (como llega en JSON)", () => {
    expect(diasParaVencer("2026-09-30T00:00:00.000Z", HOY)).toBe(8)
  })
})

describe("hoyEnLima", () => {
  it("a las 23:00 de Lima (04:00 UTC del día siguiente) sigue siendo el mismo día", () => {
    const ahora = new Date("2026-09-23T04:00:00.000Z")
    expect(hoyEnLima(ahora).toISOString().slice(0, 10)).toBe("2026-09-22")
  })
})

describe("resumirLicencias", () => {
  it("cuenta por estado, excluye las de baja y suma solo el monto vigente", () => {
    const resumen = resumirLicencias([
      { estado: "VIGENTE", montoSoles: 100 },
      { estado: "POR_VENCER", montoSoles: 50 },
      { estado: "VENCIDA", montoSoles: 999 },
      { estado: "SIN_FECHA", montoSoles: null },
      { estado: "INACTIVA", montoSoles: 500 },
    ])
    expect(resumen).toEqual({ total: 4, vigentes: 1, porVencer: 1, vencidas: 1, sinFecha: 1, montoVigente: 150 })
  })
})

describe("validarLicenciaInput", () => {
  it("normaliza un registro desde una orden del SIGA", () => {
    const r = validarLicenciaInput({
      nombre: "  Antivirus corporativo ",
      proveedor: "",
      cantidad: "1000",
      montoSoles: "43850",
      sigaAnoEje: 2026,
      sigaTipoBien: "B",
      sigaNroOrden: 35,
      sigaItem: "14.04.0003.1574",
      fechaInicio: "2026-02-12",
      fechaFin: "2027-02-11",
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data.nombre).toBe("Antivirus corporativo")
    expect(r.data.proveedor).toBeNull()
    expect(r.data.cantidad).toBe(1000)
    expect(r.data.fechaFin?.toISOString()).toBe("2027-02-11T00:00:00.000Z")
    expect(r.data.activo).toBe(true)
    expect(r.data.renovable).toBe(true)
  })

  it("rechaza datos inválidos", () => {
    expect(validarLicenciaInput({ nombre: " " }).ok).toBe(false)
    expect(validarLicenciaInput({ nombre: "X", cantidad: "1.5" }).ok).toBe(false)
    expect(validarLicenciaInput({ nombre: "X", montoSoles: "-1" }).ok).toBe(false)
    expect(validarLicenciaInput({ nombre: "X", fechaInicio: "10/02/2026" }).ok).toBe(false)
    expect(validarLicenciaInput({ nombre: "X", fechaInicio: "2026-02-10", fechaFin: "2026-01-01" }).ok).toBe(false)
    expect(validarLicenciaInput({ nombre: "X", sigaTipoBien: "V" }).ok).toBe(false)
  })
})

describe("sugerirTipoLicencia", () => {
  it.each([
    ["SOFTWARE (INC. LICENCIA) DE OFIMATICA", "OFIMATICA"],
    ["SOFTWARE (INC. LICENCIA) ANTIVIRUS CORPORATIVO", "SEGURIDAD"],
    ["SISTEMA OPERATIVO PARA SERVIDOR TIPO ESTÁNDAR INCLUYE LICENCIA", "SISTEMA_OPERATIVO"],
    ["LICENCIA DE SOLUCIÓN Y COLABORACIÓN EN LA NUBE (SOLO LICENCIA)", "CORREO_COLABORACION"],
    ["LICENCIA DE SOFTWARE DE ADMINISTRACION DE CORREO ELECTRONICO PARA CLIENTE (SOLO LICENCIA)", "CORREO_COLABORACION"],
    ["LICENCIA PARA SOFTWARE DE MONITOREO DE BASE DE DATOS (SOLO LICENCIA)", "BASE_DATOS"],
    ["LICENCIA DE BASE DE DATOS BIBLIOGRAFICAS, LIBROS ELECTRONICOS", "SUSCRIPCION_CONTENIDO"],
    ["SERVICIO DE SUSCRIPCION ANUAL A IDENTIFICADOR DE OBJETOS DIGITALES - DOI", "SUSCRIPCION_CONTENIDO"],
    ["LICENCIA DE SOFTWARE PARA DETECTOR DE PLAGIOS EN TEXTOS", "ACADEMICO_INVESTIGACION"],
    ["CERTIFICADO DIGITAL SSL", "CERTIFICADO_DIGITAL"],
    ["SOFTWARE (INC. LICENCIA) DE SERVICIO DE ESCRITORIO REMOTO - TIPO CLIENTE", "INFRAESTRUCTURA_TI"],
    ["SOFTWARE (INC. LICENCIA) PARA ANIMACIÓN Y POST PRODUCCIÓN DE VIDEO", "DISENO_MULTIMEDIA"],
    ["LICENCIA DE SOFTWARE DE INTELIGENCIA ARTIFICIAL", "GESTION_PRODUCTIVIDAD"],
    ["SOFTWARE (INC. LICENCIA) DE MELISSA", "OTRO"],
  ])("%s → %s", (item, tipo) => {
    expect(sugerirTipoLicencia(item)).toBe(tipo)
  })

  it("usa el concepto solo si el nombre del ítem no basta", () => {
    expect(sugerirTipoLicencia("SOFTWARE DE MELISSA", "LICENCIAS DE OFFICE")).toBe("OFIMATICA")
    expect(sugerirTipoLicencia("ANTIVIRUS CORPORATIVO", "PARA EL CENTRO DE BASE DE DATOS")).toBe("SEGURIDAD")
  })
})

describe("estaVigenteEn y reporteVigentesPorTipo (cierre 2025)", () => {
  const CORTE = dia("2025-12-31")
  const base = { cantidad: 1, montoSoles: 0, fechaOrden: null, activo: true }
  const licencias = [
    // Office comprado en 12/2025: vigente al cierre
    { ...base, id: "a", tipo: "OFIMATICA", cantidad: 180, montoSoles: 39600, fechaInicio: dia("2025-12-10"), fechaFin: dia("2026-12-09") },
    // Office de 08/2024: venció en 08/2025
    { ...base, id: "b", tipo: "OFIMATICA", cantidad: 180, fechaInicio: dia("2024-08-16"), fechaFin: dia("2025-08-15") },
    // Antivirus: vence justo el día del corte → cuenta
    { ...base, id: "c", tipo: "SEGURIDAD", cantidad: 1000, fechaInicio: dia("2025-01-01"), fechaFin: dia("2025-12-31") },
    // Comprado en 2026: aún no empezaba
    { ...base, id: "d", tipo: "SEGURIDAD", cantidad: 25, fechaInicio: dia("2026-02-04"), fechaFin: dia("2027-02-03") },
    // Sistema operativo perpetuo sin cantidad
    { ...base, id: "e", tipo: "SISTEMA_OPERATIVO", cantidad: null, fechaInicio: dia("2023-10-26"), fechaFin: null },
    // Perpetua dada de baja: no cuenta
    { ...base, id: "f", tipo: "SISTEMA_OPERATIVO", activo: false, fechaInicio: dia("2020-01-01"), fechaFin: null },
    // Certificado SSL vigente (no es software)
    { ...base, id: "g", tipo: "CERTIFICADO_DIGITAL", fechaInicio: dia("2025-02-06"), fechaFin: dia("2026-02-05") },
    // Sin fecha de inicio: usa la fecha de la orden
    { ...base, id: "h", tipo: "OTRO", fechaInicio: null, fechaOrden: dia("2026-01-05"), fechaFin: dia("2027-01-04") },
  ]

  it("aplica el criterio de vigencia en la fecha de corte", () => {
    const vigentes = licencias.filter((l) => estaVigenteEn(l, CORTE)).map((l) => l.id)
    expect(vigentes).toEqual(["a", "c", "e", "g"])
  })

  it("agrupa por tipo, cuenta la cantidad y excluye lo que no es software", () => {
    const r = reporteVigentesPorTipo(licencias, CORTE, { soloSoftware: true })
    expect(r.filas.map((f) => [f.tipo, f.cantidad, f.registros])).toEqual([
      ["SISTEMA_OPERATIVO", 1, 1],
      ["OFIMATICA", 180, 1],
      ["SEGURIDAD", 1000, 1],
    ])
    expect(r.total).toEqual({ registros: 3, cantidad: 1181, registrosSinCantidad: 1, perpetuas: 1, montoSoles: 39600 })
  })

  it("sin el filtro incluye los certificados", () => {
    const r = reporteVigentesPorTipo(licencias, CORTE)
    expect(r.filas.map((f) => f.tipo)).toContain("CERTIFICADO_DIGITAL")
    expect(r.total.registros).toBe(4)
  })
})

describe("validarLicenciaInput - tipo", () => {
  it("usa OTRO por defecto y rechaza tipos desconocidos", () => {
    const r = validarLicenciaInput({ nombre: "X" })
    expect(r.ok && r.data.tipo).toBe("OTRO")
    expect(validarLicenciaInput({ nombre: "X", tipo: "OFIMATICA" }).ok).toBe(true)
    expect(validarLicenciaInput({ nombre: "X", tipo: "JUEGOS" }).ok).toBe(false)
  })
})
