"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  BarChart3,
  Database,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import {
  calcularFechaFin,
  DIAS_ALERTA_VENCIMIENTO,
  ETIQUETAS_ESTADO,
  MESES_VIGENCIA_POR_DEFECTO,
  TIPOS_LICENCIA,
  etiquetaTipoLicencia,
  type EstadoLicencia,
  type ResumenLicencias,
} from "@/lib/licencias"
import { exportarLicenciasExcel, exportarOrdenesSigaExcel } from "@/lib/excel-export-licencias"
import { ReporteVigentes } from "./reporte-vigentes"

export interface Licencia {
  id: string
  nombre: string
  tipo: string
  descripcion: string | null
  proveedor: string | null
  cantidad: number | null
  montoSoles: number | null
  sigaAnoEje: number | null
  sigaTipoBien: string | null
  sigaNroOrden: number | null
  sigaItem: string | null
  fechaOrden: string | null
  fechaInicio: string | null
  fechaFin: string | null
  dependenciaId: string | null
  dependencia: { id: string; nombre: string; siglas: string | null } | null
  responsable: string | null
  observaciones: string | null
  renovable: boolean
  activo: boolean
  estado: EstadoLicencia
  diasRestantes: number | null
}

interface OrdenSiga {
  ano_eje: number
  tipo_bien: string
  nro_orden: number
  item_codigo: string
  nombre_item: string | null
  cantidad: number | null
  monto_soles: number | null
  proveedor: string | null
  ruc: string | null
  fecha_orden: string | null
  fecha_recepcion: string | null
  concepto: string | null
  tipo_sugerido: string
  licencia_id: string | null
}

interface Dependencia {
  id: string
  nombre: string
  siglas: string | null
}

interface FormLicencia {
  nombre: string
  tipo: string
  descripcion: string
  proveedor: string
  cantidad: string
  montoSoles: string
  sigaAnoEje: number | null
  sigaTipoBien: string | null
  sigaNroOrden: number | null
  sigaItem: string | null
  fechaOrden: string
  fechaInicio: string
  fechaFin: string
  dependenciaId: string
  responsable: string
  observaciones: string
  renovable: boolean
  activo: boolean
}

const FORM_VACIO: FormLicencia = {
  nombre: "",
  tipo: "OTRO",
  descripcion: "",
  proveedor: "",
  cantidad: "",
  montoSoles: "",
  sigaAnoEje: null,
  sigaTipoBien: null,
  sigaNroOrden: null,
  sigaItem: null,
  fechaOrden: "",
  fechaInicio: "",
  fechaFin: "",
  dependenciaId: "",
  responsable: "",
  observaciones: "",
  renovable: true,
  activo: true,
}

const SIN_DEPENDENCIA = "__ninguna__"

const ESTILO_ESTADO: Record<EstadoLicencia, string> = {
  VIGENTE: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900",
  POR_VENCER: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  VENCIDA: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
  SIN_FECHA: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800",
  INACTIVA: "bg-slate-100 text-slate-500 border-slate-200 line-through dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800",
}

const formatoSoles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" })

// Las fechas llegan como ISO en medianoche UTC: se muestran sin convertir de zona
function aFechaCorta(iso: string | null): string {
  if (!iso) return "—"
  const [a, m, d] = iso.slice(0, 10).split("-")
  return `${d}/${m}/${a}`
}

function aInputFecha(iso: string | null): string {
  return iso ? iso.slice(0, 10) : ""
}

function etiquetaOrden(tipo: string | null, nro: number | null, anio: number | null): string {
  if (!tipo || nro === null || anio === null) return "—"
  return `${tipo === "B" ? "OC" : "OS"} ${nro}-${anio}`
}

const TODOS = "__todos__"

// Año de la adquisición: el de la orden del SIGA o, si no hay, el de las fechas
function anioLicencia(l: Licencia): string | null {
  if (l.sigaAnoEje) return String(l.sigaAnoEje)
  const fecha = l.fechaOrden ?? l.fechaInicio
  return fecha ? fecha.slice(0, 4) : null
}

function claveOrden(o: OrdenSiga): string {
  return `${o.ano_eje}-${o.tipo_bien}-${o.nro_orden}-${o.item_codigo}`
}

// Datos propuestos al registrar una orden: vigencia de 12 meses desde la recepción
function formDesdeOrden(o: OrdenSiga): FormLicencia {
  const inicio = aInputFecha(o.fecha_recepcion ?? o.fecha_orden)
  return {
    ...FORM_VACIO,
    nombre: o.nombre_item ?? "",
    tipo: o.tipo_sugerido,
    descripcion: o.concepto?.trim() ?? "",
    proveedor: o.proveedor?.trim() ?? "",
    cantidad: o.cantidad !== null && Number.isInteger(o.cantidad) && o.tipo_bien === "B" ? String(o.cantidad) : "",
    montoSoles: o.monto_soles !== null ? String(o.monto_soles) : "",
    sigaAnoEje: o.ano_eje,
    sigaTipoBien: o.tipo_bien,
    sigaNroOrden: o.nro_orden,
    sigaItem: o.item_codigo,
    fechaOrden: aInputFecha(o.fecha_orden),
    fechaInicio: inicio,
    fechaFin: inicio ? calcularFechaFin(inicio, MESES_VIGENCIA_POR_DEFECTO).toISOString().slice(0, 10) : "",
  }
}

function textoDias(l: Pick<Licencia, "estado" | "diasRestantes">): string | null {
  if (l.diasRestantes === null) return null
  if (l.estado === "VENCIDA") return `hace ${Math.abs(l.diasRestantes)} días`
  if (l.diasRestantes === 0) return "vence hoy"
  return `${l.diasRestantes} días`
}

function EstadoBadge({ licencia }: { licencia: Pick<Licencia, "estado" | "diasRestantes"> }) {
  const dias = textoDias(licencia)
  return (
    <div className="flex flex-col items-start gap-0.5">
      <Badge variant="outline" className={cn("whitespace-nowrap", ESTILO_ESTADO[licencia.estado])}>
        {ETIQUETAS_ESTADO[licencia.estado]}
      </Badge>
      {dias && <span className="text-xs text-muted-foreground">{dias}</span>}
    </div>
  )
}

interface Props {
  puedeCrear: boolean
  puedeEditar: boolean
  puedeEliminar: boolean
}

export function LicenciasCliente({ puedeCrear, puedeEditar, puedeEliminar }: Props) {
  const anioActual = new Date().getFullYear()

  const [licencias, setLicencias] = useState<Licencia[]>([])
  const [resumen, setResumen] = useState<ResumenLicencias | null>(null)
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState("")
  const [filtroEstado, setFiltroEstado] = useState<string>("ACTIVAS")
  const [filtroTipo, setFiltroTipo] = useState(TODOS)
  const [filtroAnio, setFiltroAnio] = useState(TODOS)
  const [filtroDependencia, setFiltroDependencia] = useState(TODOS)
  const [pestana, setPestana] = useState("registradas")

  const [ordenes, setOrdenes] = useState<OrdenSiga[] | null>(null)
  const [cargandoSiga, setCargandoSiga] = useState(false)
  const [anioDesde, setAnioDesde] = useState(String(anioActual - 2))
  const [busquedaSiga, setBusquedaSiga] = useState("")
  const [soloSinRegistrar, setSoloSinRegistrar] = useState(true)
  const [seleccionSiga, setSeleccionSiga] = useState<Set<string>>(new Set())
  const [registrandoLote, setRegistrandoLote] = useState(false)

  const [dependencias, setDependencias] = useState<Dependencia[]>([])
  const [dialogAbierto, setDialogAbierto] = useState(false)
  const [editando, setEditando] = useState<Licencia | null>(null)
  const [form, setForm] = useState<FormLicencia>(FORM_VACIO)
  const [guardando, setGuardando] = useState(false)
  const [porEliminar, setPorEliminar] = useState<Licencia | null>(null)

  const cargarLicencias = useCallback(async () => {
    try {
      const res = await fetch("/api/licencias")
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setLicencias(data.licencias)
      setResumen(data.resumen)
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Error al cargar licencias")
    } finally {
      setCargando(false)
    }
  }, [])

  const cargarOrdenesSiga = useCallback(async (desde: string) => {
    setCargandoSiga(true)
    try {
      const res = await fetch(`/api/licencias/siga?desde=${desde}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setOrdenes(data.ordenes)
      setSeleccionSiga(new Set())
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Error al consultar el SIGA")
    } finally {
      setCargandoSiga(false)
    }
  }, [])

  useEffect(() => {
    cargarLicencias()
    fetch("/api/dependencias")
      .then((r) => (r.ok ? r.json() : []))
      .then(setDependencias)
      .catch(() => setDependencias([]))
  }, [cargarLicencias])

  const licenciasFiltradas = useMemo(() => {
    const q = busqueda.trim().toUpperCase()
    return licencias.filter((l) => {
      if (filtroEstado === "ACTIVAS" && l.estado === "INACTIVA") return false
      if (filtroEstado !== "ACTIVAS" && filtroEstado !== "TODAS" && l.estado !== filtroEstado) return false
      if (filtroTipo !== TODOS && l.tipo !== filtroTipo) return false
      if (filtroAnio !== TODOS && anioLicencia(l) !== filtroAnio) return false
      if (filtroDependencia !== TODOS && (l.dependenciaId ?? SIN_DEPENDENCIA) !== filtroDependencia) return false
      if (!q) return true
      return [l.nombre, etiquetaTipoLicencia(l.tipo), l.proveedor, l.descripcion, l.responsable, l.dependencia?.nombre, l.dependencia?.siglas,
        etiquetaOrden(l.sigaTipoBien, l.sigaNroOrden, l.sigaAnoEje)]
        .some((v) => v?.toUpperCase().includes(q))
    })
  }, [licencias, busqueda, filtroEstado, filtroTipo, filtroAnio, filtroDependencia])

  // Opciones de filtro a partir de lo registrado (solo valores que existen)
  const opcionesAnio = useMemo(
    () => [...new Set(licencias.map(anioLicencia).filter((a): a is string => a !== null))].sort().reverse(),
    [licencias]
  )
  const opcionesDependencia = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const l of licencias) {
      if (l.dependencia) mapa.set(l.dependencia.id, l.dependencia.siglas || l.dependencia.nombre)
    }
    return [...mapa.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [licencias])
  const hayFiltros = busqueda.trim() !== "" || filtroEstado !== "ACTIVAS" || filtroTipo !== TODOS ||
    filtroAnio !== TODOS || filtroDependencia !== TODOS

  const limpiarFiltros = () => {
    setBusqueda("")
    setFiltroEstado("ACTIVAS")
    setFiltroTipo(TODOS)
    setFiltroAnio(TODOS)
    setFiltroDependencia(TODOS)
  }

  const exportarListado = async () => {
    const partes = [
      filtroEstado === "ACTIVAS" ? "Sin las de baja" : filtroEstado === "TODAS" ? "Todos los estados" : ETIQUETAS_ESTADO[filtroEstado as EstadoLicencia],
      filtroTipo !== TODOS && `Tipo: ${etiquetaTipoLicencia(filtroTipo)}`,
      filtroAnio !== TODOS && `Año: ${filtroAnio}`,
      filtroDependencia !== TODOS && `Dependencia: ${opcionesDependencia.find(([id]) => id === filtroDependencia)?.[1] ?? "Sin dependencia"}`,
      busqueda.trim() && `Búsqueda: "${busqueda.trim()}"`,
    ].filter(Boolean)
    try {
      await exportarLicenciasExcel(licenciasFiltradas, `Filtros: ${partes.join(" · ")}`)
    } catch {
      toast.error("No se pudo generar el Excel")
    }
  }

  const ordenesFiltradas = useMemo(() => {
    if (!ordenes) return []
    const q = busquedaSiga.trim().toUpperCase()
    return ordenes.filter((o) => {
      if (soloSinRegistrar && o.licencia_id) return false
      if (!q) return true
      return [o.nombre_item, o.proveedor, o.concepto, o.ruc, etiquetaOrden(o.tipo_bien, o.nro_orden, o.ano_eje)]
        .some((v) => v?.toUpperCase().includes(q))
    })
  }, [ordenes, busquedaSiga, soloSinRegistrar])

  const abrirNueva = () => {
    setEditando(null)
    setForm(FORM_VACIO)
    setDialogAbierto(true)
  }

  const abrirDesdeSiga = (o: OrdenSiga) => {
    setEditando(null)
    setForm(formDesdeOrden(o))
    setDialogAbierto(true)
  }

  const ordenesSeleccionables = ordenesFiltradas.filter((o) => !o.licencia_id)
  const todasSeleccionadas =
    ordenesSeleccionables.length > 0 && ordenesSeleccionables.every((o) => seleccionSiga.has(claveOrden(o)))
  const algunaSeleccionada = ordenesSeleccionables.some((o) => seleccionSiga.has(claveOrden(o)))

  const alternarSeleccion = (o: OrdenSiga) => {
    const nueva = new Set(seleccionSiga)
    const clave = claveOrden(o)
    if (nueva.has(clave)) nueva.delete(clave)
    else nueva.add(clave)
    setSeleccionSiga(nueva)
  }

  const alternarTodas = () => {
    setSeleccionSiga(todasSeleccionadas ? new Set() : new Set(ordenesSeleccionables.map(claveOrden)))
  }

  const exportarOrdenes = async () => {
    const partes = [
      `Desde ${anioDesde}`,
      soloSinRegistrar ? "Solo sin registrar" : "Registradas y sin registrar",
      busquedaSiga.trim() && `Búsqueda: "${busquedaSiga.trim()}"`,
    ].filter(Boolean)
    try {
      await exportarOrdenesSigaExcel(ordenesFiltradas, `Filtros: ${partes.join(" · ")}`)
    } catch {
      toast.error("No se pudo generar el Excel")
    }
  }

  const registrarSeleccionadas = async () => {
    const elegidas = (ordenes ?? []).filter((o) => !o.licencia_id && seleccionSiga.has(claveOrden(o)))
    if (elegidas.length === 0) return
    setRegistrandoLote(true)
    try {
      const res = await fetch("/api/licencias/lote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ licencias: elegidas.map(formDesdeOrden) }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast.success(
        `${data.registradas} licencia(s) registradas con vigencia de ${MESES_VIGENCIA_POR_DEFECTO} meses` +
          (data.omitidas ? ` (${data.omitidas} ya estaban registradas)` : "") +
          ". Revisa las fechas y cantidades en «Registradas»."
      )
      await Promise.all([cargarLicencias(), cargarOrdenesSiga(anioDesde)])
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Error al registrar")
    } finally {
      setRegistrandoLote(false)
    }
  }

  const abrirEdicion = (l: Licencia) => {
    setEditando(l)
    setForm({
      nombre: l.nombre,
      tipo: l.tipo,
      descripcion: l.descripcion ?? "",
      proveedor: l.proveedor ?? "",
      cantidad: l.cantidad !== null ? String(l.cantidad) : "",
      montoSoles: l.montoSoles !== null ? String(l.montoSoles) : "",
      sigaAnoEje: l.sigaAnoEje,
      sigaTipoBien: l.sigaTipoBien,
      sigaNroOrden: l.sigaNroOrden,
      sigaItem: l.sigaItem,
      fechaOrden: aInputFecha(l.fechaOrden),
      fechaInicio: aInputFecha(l.fechaInicio),
      fechaFin: aInputFecha(l.fechaFin),
      dependenciaId: l.dependenciaId ?? "",
      responsable: l.responsable ?? "",
      observaciones: l.observaciones ?? "",
      renovable: l.renovable,
      activo: l.activo,
    })
    setDialogAbierto(true)
  }

  const aplicarVigencia = (meses: number) => {
    if (!form.fechaInicio) {
      toast.error("Primero indica la fecha de inicio")
      return
    }
    setForm({ ...form, fechaFin: calcularFechaFin(form.fechaInicio, meses).toISOString().slice(0, 10) })
  }

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    try {
      const res = await fetch(editando ? `/api/licencias/${editando.id}` : "/api/licencias", {
        method: editando ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast.success(editando ? "Licencia actualizada" : "Licencia registrada")
      setDialogAbierto(false)
      await cargarLicencias()
      if (ordenes) await cargarOrdenesSiga(anioDesde)
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Error al guardar")
    } finally {
      setGuardando(false)
    }
  }

  const eliminar = async () => {
    if (!porEliminar) return
    try {
      const res = await fetch(`/api/licencias/${porEliminar.id}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast.success("Licencia eliminada")
      await cargarLicencias()
      if (ordenes) await cargarOrdenesSiga(anioDesde)
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Error al eliminar")
    } finally {
      setPorEliminar(null)
    }
  }

  const tarjetas = [
    { clave: "VIGENTE", titulo: "Vigentes", valor: resumen?.vigentes, icono: CheckCircle2, color: "text-emerald-600" },
    { clave: "POR_VENCER", titulo: `Vencen en ${DIAS_ALERTA_VENCIMIENTO} días`, valor: resumen?.porVencer, icono: AlertTriangle, color: "text-amber-600" },
    { clave: "VENCIDA", titulo: "Vencidas", valor: resumen?.vencidas, icono: XCircle, color: "text-red-600" },
    { clave: "SIN_FECHA", titulo: "Sin fecha de fin", valor: resumen?.sinFecha, icono: CalendarClock, color: "text-slate-500" },
  ]

  const aniosDisponibles = Array.from({ length: anioActual - 2019 }, (_, i) => String(anioActual - i))

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <KeyRound className="h-6 w-6" />
            Licencias y Suscripciones
          </h1>
          <p className="text-muted-foreground">
            Control de vigencia de licencias de software y suscripciones adquiridas por orden de compra o servicio
          </p>
        </div>
        {puedeCrear && (
          <Button onClick={abrirNueva}>
            <Plus className="mr-2 h-4 w-4" />
            Nueva licencia
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tarjetas.map((t) => (
          <Card
            key={t.clave}
            className={cn("cursor-pointer gap-2 py-4 transition-colors hover:bg-muted/50", filtroEstado === t.clave && "ring-2 ring-primary")}
            onClick={() => {
              setFiltroEstado(filtroEstado === t.clave ? "ACTIVAS" : t.clave)
              setPestana("registradas")
            }}
          >
            <CardHeader className="flex flex-row items-center justify-between px-4">
              <CardDescription>{t.titulo}</CardDescription>
              <t.icono className={cn("h-4 w-4", t.color)} />
            </CardHeader>
            <CardContent className="px-4">
              <div className="text-2xl font-bold tabular-nums">{t.valor ?? "—"}</div>
            </CardContent>
          </Card>
        ))}
        <Card className="col-span-2 gap-2 py-4 lg:col-span-1">
          <CardHeader className="px-4">
            <CardDescription>Monto de licencias vigentes</CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            <div className="text-2xl font-bold tabular-nums">
              {resumen ? formatoSoles.format(resumen.montoVigente) : "—"}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs
        className="min-w-0"
        value={pestana}
        onValueChange={(v) => {
          setPestana(v)
          if (v === "siga" && ordenes === null) cargarOrdenesSiga(anioDesde)
        }}
      >
        <TabsList>
          <TabsTrigger value="registradas">Registradas ({resumen?.total ?? 0})</TabsTrigger>
          <TabsTrigger value="siga">
            <Database className="mr-1 h-4 w-4" />
            Órdenes del SIGA
          </TabsTrigger>
          <TabsTrigger value="reporte">
            <BarChart3 className="mr-1 h-4 w-4" />
            Reporte de vigentes
          </TabsTrigger>
        </TabsList>

        <TabsContent value="reporte" className="min-w-0">
          <ReporteVigentes licencias={licencias} cargando={cargando} />
        </TabsContent>

        <TabsContent value="registradas" className="min-w-0">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nombre, proveedor, orden, dependencia..."
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    className="pl-8"
                  />
                </div>
                <Select value={filtroEstado} onValueChange={setFiltroEstado}>
                  <SelectTrigger className="w-[190px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVAS">Todas (sin las de baja)</SelectItem>
                    <SelectItem value="VIGENTE">Vigentes</SelectItem>
                    <SelectItem value="POR_VENCER">Por vencer</SelectItem>
                    <SelectItem value="VENCIDA">Vencidas</SelectItem>
                    <SelectItem value="SIN_FECHA">Sin fecha de fin</SelectItem>
                    <SelectItem value="INACTIVA">De baja</SelectItem>
                    <SelectItem value="TODAS">Todas</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                  <SelectTrigger className="w-[220px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todos los tipos</SelectItem>
                    {TIPOS_LICENCIA.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={filtroAnio} onValueChange={setFiltroAnio}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todos los años</SelectItem>
                    {opcionesAnio.map((a) => (
                      <SelectItem key={a} value={a}>Adquirida en {a}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={filtroDependencia} onValueChange={setFiltroDependencia}>
                  <SelectTrigger className="w-[190px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value={TODOS}>Todas las dependencias</SelectItem>
                    <SelectItem value={SIN_DEPENDENCIA}>Sin dependencia</SelectItem>
                    {opcionesDependencia.map(([id, nombre]) => (
                      <SelectItem key={id} value={id}>{nombre}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {hayFiltros && (
                  <Button variant="ghost" size="sm" onClick={limpiarFiltros}>
                    Limpiar filtros
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportarListado}
                  disabled={licenciasFiltradas.length === 0}
                  className="ml-auto"
                >
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  Exportar Excel
                </Button>
              </div>
              {!cargando && licencias.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  {licenciasFiltradas.length} de {licencias.length} registros ·{" "}
                  {licenciasFiltradas.reduce((suma, l) => suma + (l.cantidad ?? 0), 0).toLocaleString("es-PE")} licencias ·{" "}
                  {formatoSoles.format(licenciasFiltradas.reduce((suma, l) => suma + (l.montoSoles ?? 0), 0))}
                </p>
              )}
            </CardHeader>
            <CardContent>
              {cargando ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : licenciasFiltradas.length === 0 ? (
                <div className="py-10 text-center text-muted-foreground">
                  {licencias.length === 0
                    ? "Aún no hay licencias registradas. Regístralas desde la pestaña «Órdenes del SIGA»."
                    : "No hay licencias con ese filtro."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Licencia</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Orden</TableHead>
                        <TableHead className="text-right">Cant.</TableHead>
                        <TableHead className="text-right">Monto</TableHead>
                        <TableHead>Inicio</TableHead>
                        <TableHead>Fin</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Dependencia</TableHead>
                        {(puedeEditar || puedeEliminar) && <TableHead className="w-[90px]" />}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {licenciasFiltradas.map((l) => (
                        <TableRow key={l.id}>
                          <TableCell className="min-w-[220px] max-w-[320px] whitespace-normal">
                            <div className="font-medium">{l.nombre}</div>
                            {l.proveedor && <div className="text-xs text-muted-foreground">{l.proveedor}</div>}
                          </TableCell>
                          <TableCell className="max-w-[170px] whitespace-normal text-sm">{etiquetaTipoLicencia(l.tipo)}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {etiquetaOrden(l.sigaTipoBien, l.sigaNroOrden, l.sigaAnoEje)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{l.cantidad ?? "—"}</TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap">
                            {l.montoSoles !== null ? formatoSoles.format(l.montoSoles) : "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{aFechaCorta(l.fechaInicio)}</TableCell>
                          <TableCell className="whitespace-nowrap">{aFechaCorta(l.fechaFin)}</TableCell>
                          <TableCell><EstadoBadge licencia={l} /></TableCell>
                          <TableCell className="max-w-[180px] truncate" title={l.dependencia?.nombre}>
                            {l.dependencia?.siglas || l.dependencia?.nombre || l.responsable || "—"}
                          </TableCell>
                          {(puedeEditar || puedeEliminar) && (
                            <TableCell>
                              <div className="flex gap-1">
                                {puedeEditar && (
                                  <Button variant="ghost" size="icon" onClick={() => abrirEdicion(l)} title="Editar">
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                )}
                                {puedeEliminar && (
                                  <Button variant="ghost" size="icon" onClick={() => setPorEliminar(l)} title="Eliminar">
                                    <Trash2 className="h-4 w-4 text-red-600" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="siga" className="min-w-0">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Órdenes de compra y servicio de licencias en el SIGA</CardTitle>
              <CardDescription>
                El SIGA no guarda la vigencia de la licencia. Al registrar una orden se propone{" "}
                {MESES_VIGENCIA_POR_DEFECTO} meses desde la recepción; ajústalo según el contrato o las
                especificaciones técnicas.
              </CardDescription>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por ítem, proveedor, RUC, concepto..."
                    value={busquedaSiga}
                    onChange={(e) => setBusquedaSiga(e.target.value)}
                    className="pl-8"
                  />
                </div>
                <Select
                  value={anioDesde}
                  onValueChange={(v) => {
                    setAnioDesde(v)
                    cargarOrdenesSiga(v)
                  }}
                >
                  <SelectTrigger className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {aniosDisponibles.map((a) => (
                      <SelectItem key={a} value={a}>Desde {a}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={soloSinRegistrar} onCheckedChange={setSoloSinRegistrar} />
                  Solo sin registrar
                </label>
                <Button variant="outline" size="icon" onClick={() => cargarOrdenesSiga(anioDesde)} title="Actualizar">
                  <RefreshCw className={cn("h-4 w-4", cargandoSiga && "animate-spin")} />
                </Button>
                <Button variant="outline" onClick={exportarOrdenes} disabled={ordenesFiltradas.length === 0}>
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  Exportar Excel
                </Button>
                {puedeCrear && (
                  <Button onClick={registrarSeleccionadas} disabled={seleccionSiga.size === 0 || registrandoLote}>
                    {registrandoLote ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    Registrar seleccionadas ({seleccionSiga.size})
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {cargandoSiga && ordenes === null ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : ordenesFiltradas.length === 0 ? (
                <div className="py-10 text-center text-muted-foreground">
                  {soloSinRegistrar && ordenes && ordenes.length > 0
                    ? "Todas las órdenes de este periodo ya están registradas."
                    : "No se encontraron órdenes de licencias en el periodo."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {puedeCrear && (
                          <TableHead className="w-[36px]">
                            <Checkbox
                              checked={todasSeleccionadas ? true : algunaSeleccionada ? "indeterminate" : false}
                              onCheckedChange={alternarTodas}
                              disabled={ordenesSeleccionables.length === 0}
                              aria-label="Seleccionar todas"
                            />
                          </TableHead>
                        )}
                        <TableHead>Fecha</TableHead>
                        <TableHead>Orden</TableHead>
                        <TableHead>Ítem / concepto</TableHead>
                        <TableHead className="text-right">Cant.</TableHead>
                        <TableHead className="text-right">Monto</TableHead>
                        <TableHead>Proveedor</TableHead>
                        <TableHead className="w-[120px]" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ordenesFiltradas.map((o) => (
                        <TableRow key={claveOrden(o)} data-state={seleccionSiga.has(claveOrden(o)) ? "selected" : undefined}>
                          {puedeCrear && (
                            <TableCell>
                              {!o.licencia_id && (
                                <Checkbox
                                  checked={seleccionSiga.has(claveOrden(o))}
                                  onCheckedChange={() => alternarSeleccion(o)}
                                  aria-label="Seleccionar orden"
                                />
                              )}
                            </TableCell>
                          )}
                          <TableCell className="whitespace-nowrap">{aFechaCorta(o.fecha_orden)}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {etiquetaOrden(o.tipo_bien, o.nro_orden, o.ano_eje)}
                          </TableCell>
                          <TableCell className="max-w-[420px] whitespace-normal">
                            <div className="font-medium">{o.nombre_item ?? o.item_codigo}</div>
                            <div className="text-xs font-medium text-sky-700 dark:text-sky-400">
                              {etiquetaTipoLicencia(o.tipo_sugerido)}
                            </div>
                            {o.concepto && (
                              <div className="line-clamp-2 text-xs text-muted-foreground" title={o.concepto}>
                                {o.concepto}
                              </div>
                            )}
                          </TableCell>
                          {/* En órdenes de servicio el SIGA guarda el monto en CANT_ITEM: no es un número de licencias */}
                          <TableCell className="text-right tabular-nums">
                            {o.tipo_bien === "B" ? (o.cantidad ?? "—") : "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap">
                            {o.monto_soles !== null ? formatoSoles.format(o.monto_soles) : "—"}
                          </TableCell>
                          <TableCell className="max-w-[200px] truncate" title={o.proveedor ?? undefined}>
                            {o.proveedor ?? "—"}
                          </TableCell>
                          <TableCell>
                            {o.licencia_id ? (
                              <Badge variant="outline" className={ESTILO_ESTADO.VIGENTE}>Registrada</Badge>
                            ) : puedeCrear ? (
                              <Button size="sm" variant="outline" onClick={() => abrirDesdeSiga(o)}>
                                <Plus className="mr-1 h-3.5 w-3.5" />
                                Registrar
                              </Button>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={dialogAbierto} onOpenChange={setDialogAbierto}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[640px]">
          <form onSubmit={guardar}>
            <DialogHeader>
              <DialogTitle>{editando ? "Editar licencia" : "Registrar licencia"}</DialogTitle>
              <DialogDescription>
                {form.sigaNroOrden !== null
                  ? `Orden del SIGA: ${etiquetaOrden(form.sigaTipoBien, form.sigaNroOrden, form.sigaAnoEje)} · ítem ${form.sigaItem}`
                  : "Licencia registrada manualmente (sin orden del SIGA)"}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4 sm:grid-cols-2">
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="nombre">Nombre de la licencia *</Label>
                <Input
                  id="nombre"
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  placeholder="Ej: Microsoft 365, antivirus corporativo"
                  required
                />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label>Tipo de licencia *</Label>
                <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_LICENCIA.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                        {!t.esSoftware && " — no es software"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="descripcion">Descripción / concepto</Label>
                <Textarea
                  id="descripcion"
                  value={form.descripcion}
                  onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                  rows={2}
                />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="proveedor">Proveedor</Label>
                <Input
                  id="proveedor"
                  value={form.proveedor}
                  onChange={(e) => setForm({ ...form, proveedor: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="cantidad">Cantidad de licencias</Label>
                <Input
                  id="cantidad"
                  type="number"
                  min={0}
                  step={1}
                  value={form.cantidad}
                  onChange={(e) => setForm({ ...form, cantidad: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="monto">Monto (S/)</Label>
                <Input
                  id="monto"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.montoSoles}
                  onChange={(e) => setForm({ ...form, montoSoles: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="inicio">Inicio de vigencia</Label>
                <Input
                  id="inicio"
                  type="date"
                  value={form.fechaInicio}
                  onChange={(e) => setForm({ ...form, fechaInicio: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fin">Fin de vigencia</Label>
                <Input
                  id="fin"
                  type="date"
                  value={form.fechaFin}
                  onChange={(e) => setForm({ ...form, fechaFin: e.target.value })}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <span className="text-sm text-muted-foreground">Calcular fin:</span>
                {[1, 6, 12, 24, 36].map((m) => (
                  <Button key={m} type="button" size="sm" variant="outline" onClick={() => aplicarVigencia(m)}>
                    {m === 1 ? "1 mes" : m < 12 ? `${m} meses` : `${m / 12} ${m === 12 ? "año" : "años"}`}
                  </Button>
                ))}
                <Button type="button" size="sm" variant="ghost" onClick={() => setForm({ ...form, fechaFin: "" })}>
                  Perpetua / sin fecha
                </Button>
              </div>
              <div className="grid gap-2">
                <Label>Dependencia usuaria</Label>
                <Select
                  value={form.dependenciaId || SIN_DEPENDENCIA}
                  onValueChange={(v) => setForm({ ...form, dependenciaId: v === SIN_DEPENDENCIA ? "" : v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value={SIN_DEPENDENCIA}>Sin especificar</SelectItem>
                    {dependencias.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.siglas ? `${d.siglas} - ${d.nombre}` : d.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="responsable">Responsable / administrador</Label>
                <Input
                  id="responsable"
                  value={form.responsable}
                  onChange={(e) => setForm({ ...form, responsable: e.target.value })}
                  placeholder="Ej: OTI - Redes"
                />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="observaciones">Observaciones</Label>
                <Textarea
                  id="observaciones"
                  value={form.observaciones}
                  onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                  rows={2}
                  placeholder="No guardes aquí claves de activación"
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.renovable} onCheckedChange={(v) => setForm({ ...form, renovable: v })} />
                Se renueva periódicamente
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.activo} onCheckedChange={(v) => setForm({ ...form, activo: v })} />
                Activa (desmarcar si se dio de baja)
              </label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogAbierto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={guardando}>
                {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={porEliminar !== null} onOpenChange={(abierto) => !abierto && setPorEliminar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta licencia?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el registro de «{porEliminar?.nombre}». Si viene del SIGA, la orden volverá a
              aparecer como pendiente. Si solo dejó de usarse, mejor edítala y márcala como de baja.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={eliminar} className="bg-red-600 hover:bg-red-700">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
