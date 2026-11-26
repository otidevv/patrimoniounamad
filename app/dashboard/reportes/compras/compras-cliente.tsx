"use client"

import { Fragment, useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Info,
  Loader2,
  Package,
  Receipt,
  Search,
  ShoppingCart,
  Store,
  X,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  agruparPorGrupo,
  agruparPorItem,
  agruparPorMes,
  agruparPorProveedor,
  filtrarCompras,
  formatoCantidades,
  totalesCompras,
  type ItemCompra,
  type Naturaleza,
  type TipoCompra,
} from "@/lib/compras"
import { exportarComprasExcel } from "@/lib/excel-export-compras"

const formatoSoles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" })
const formatoSolesCorto = new Intl.NumberFormat("es-PE", {
  style: "currency", currency: "PEN", notation: "compact", maximumFractionDigits: 1,
})
const formatoEntero = new Intl.NumberFormat("es-PE")
const formatoCantidad = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 })
const formatoPct = new Intl.NumberFormat("es-PE", { style: "percent", maximumFractionDigits: 1 })

// Búsquedas frecuentes: palabras que buscan en ítem, familia y grupo
const ATAJOS = [
  { etiqueta: "Papel bond", texto: "papel bond" },
  { etiqueta: "Útiles de oficina", texto: "papeleria utiles" },
  { etiqueta: "Tóner", texto: "toner" },
  { etiqueta: "Limpieza", texto: "limpieza" },
  { etiqueta: "Combustible", texto: "combustible" },
  { etiqueta: "Alimentos", texto: "alimentos" },
  { etiqueta: "Computadoras", texto: "computadora" },
]

const POR_PAGINA = 100

type Vista = "grupo" | "item" | "mes" | "proveedor"

function BarraPct({ valor }: { valor: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:w-24">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, valor * 100)}%` }} />
      </div>
      <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">{formatoPct.format(valor)}</span>
    </div>
  )
}

export function ComprasCliente() {
  const anioActual = new Date().getFullYear()
  const anios = Array.from({ length: anioActual - 2019 }, (_, i) => anioActual - i)

  const [anio, setAnio] = useState(anioActual - 1)
  const [items, setItems] = useState<ItemCompra[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [tipo, setTipo] = useState<TipoCompra | "TODOS">("B")
  const [naturaleza, setNaturaleza] = useState<Naturaleza>("TODOS")
  const [texto, setTexto] = useState("")
  const [vista, setVista] = useState<Vista>("grupo")
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const [limiteItems, setLimiteItems] = useState(POR_PAGINA)
  const [exportando, setExportando] = useState(false)

  const cargar = useCallback(async (a: number) => {
    setCargando(true)
    setError(null)
    try {
      const res = await fetch(`/api/reportes/compras?anio=${a}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Error al consultar")
      setItems(data.items)
    } catch (e) {
      setItems([])
      setError(e instanceof Error ? e.message : "Error al consultar el SIGA")
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargar(anio)
  }, [anio, cargar])

  useEffect(() => {
    setLimiteItems(POR_PAGINA)
  }, [tipo, naturaleza, texto, anio])

  const filtrados = useMemo(
    () => filtrarCompras(items, { tipo, naturaleza: tipo === "S" ? "TODOS" : naturaleza, texto }),
    [items, tipo, naturaleza, texto]
  )
  const totales = useMemo(() => totalesCompras(filtrados), [filtrados])
  const grupos = useMemo(() => (vista === "grupo" ? agruparPorGrupo(filtrados) : []), [filtrados, vista])
  const porItem = useMemo(() => (vista === "item" ? agruparPorItem(filtrados) : []), [filtrados, vista])
  const porMes = useMemo(() => (vista === "mes" ? agruparPorMes(filtrados) : []), [filtrados, vista])
  const porProveedor = useMemo(() => (vista === "proveedor" ? agruparPorProveedor(filtrados) : []), [filtrados, vista])
  const itemsDistintos = useMemo(() => new Set(filtrados.map((i) => `${i.tipo_bien}-${i.item_codigo}`)).size, [filtrados])

  // Con una búsqueda activa se despliega todo para ver directamente los ítems
  const expandirTodo = texto.trim() !== ""
  const alternar = (clave: string) =>
    setAbiertos((prev) => {
      const s = new Set(prev)
      if (s.has(clave)) s.delete(clave)
      else s.add(clave)
      return s
    })

  const pct = (m: number) => (totales.monto > 0 ? m / totales.monto : 0)
  const maxMes = Math.max(1, ...porMes.map((m) => m.monto))

  const descripcionFiltros = [
    tipo === "TODOS" ? "Bienes y servicios" : tipo === "B" ? "Solo bienes" : "Solo servicios",
    tipo !== "S" && naturaleza === "CONSUMIBLE" ? "consumibles" : null,
    tipo !== "S" && naturaleza === "ACTIVO" ? "activos fijos" : null,
    texto.trim() ? `búsqueda «${texto.trim()}»` : null,
  ].filter(Boolean).join(" · ")

  const exportar = async () => {
    setExportando(true)
    try {
      await exportarComprasExcel({ anio, filtros: descripcionFiltros, items: filtrados })
    } catch {
      toast.error("No se pudo generar el Excel")
    } finally {
      setExportando(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Button asChild variant="ghost" size="icon" className="mt-0.5 shrink-0">
            <Link href="/dashboard/reportes" aria-label="Volver a reportes">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Compras de la UNAMAD</h1>
            <p className="text-sm text-muted-foreground">
              Qué compró la universidad en el año, clasificado según el catálogo del SIGA (grupo → familia → ítem)
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={exportar} disabled={cargando || filtrados.length === 0 || exportando}>
          {exportando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
          Exportar Excel
        </Button>
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="grid gap-3 pt-6">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={String(anio)} onValueChange={(v) => setAnio(Number(v))}>
              <SelectTrigger className="w-[110px]" aria-label="Año">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {anios.map((a) => (
                  <SelectItem key={a} value={String(a)}>{a}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex rounded-md border p-0.5">
              {([["B", "Bienes"], ["S", "Servicios"], ["TODOS", "Todo"]] as const).map(([v, e]) => (
                <Button key={v} size="sm" variant={tipo === v ? "default" : "ghost"} className="h-7" onClick={() => setTipo(v)}>
                  {e}
                </Button>
              ))}
            </div>

            {tipo !== "S" && (
              <div className="flex rounded-md border p-0.5">
                {([["TODOS", "Todos los bienes"], ["CONSUMIBLE", "Consumibles / insumos"], ["ACTIVO", "Activo fijo"]] as const).map(
                  ([v, e]) => (
                    <Button key={v} size="sm" variant={naturaleza === v ? "default" : "ghost"} className="h-7" onClick={() => setNaturaleza(v)}>
                      {e}
                    </Button>
                  )
                )}
              </div>
            )}

            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Buscar ítem, familia, grupo o proveedor (p. ej. papel bond)"
                className="pl-8 pr-8"
              />
              {texto && (
                <button
                  type="button"
                  onClick={() => setTexto("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Rápido:</span>
            {ATAJOS.map((a) => (
              <Button
                key={a.texto}
                size="sm"
                variant={texto === a.texto ? "default" : "outline"}
                className="h-7 text-xs"
                onClick={() => {
                  setTexto(texto === a.texto ? "" : a.texto)
                  if (tipo === "S") setTipo("B")
                }}
              >
                {a.etiqueta}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Card>
          <CardContent className="flex items-center gap-2 py-8 text-destructive">
            <AlertCircle className="h-5 w-5" /> {error}
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => cargar(anio)}>Reintentar</Button>
          </CardContent>
        </Card>
      ) : cargando ? (
        <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          Consultando las órdenes de {anio} en el SIGA…
        </div>
      ) : (
        <>
          {/* Indicadores */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { titulo: "Monto comprado", valor: formatoSoles.format(totales.monto), icono: ShoppingCart },
              { titulo: "Órdenes", valor: formatoEntero.format(totales.ordenes), icono: Receipt },
              { titulo: "Ítems distintos", valor: formatoEntero.format(itemsDistintos), icono: Package },
              { titulo: "Proveedores", valor: formatoEntero.format(totales.proveedores), icono: Store },
            ].map((k) => (
              <Card key={k.titulo}>
                <CardContent className="flex items-center gap-3 p-4">
                  <k.icono className="h-8 w-8 shrink-0 rounded-md bg-primary/10 p-1.5 text-primary" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">{k.titulo}</div>
                    <div className="truncate text-lg font-semibold tabular-nums">{k.valor}</div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Tabs value={vista} onValueChange={(v) => setVista(v as Vista)}>
            <TabsList className="flex-wrap">
              <TabsTrigger value="grupo">Por clasificación</TabsTrigger>
              <TabsTrigger value="item">Por ítem</TabsTrigger>
              <TabsTrigger value="mes">Por mes</TabsTrigger>
              <TabsTrigger value="proveedor">Por proveedor</TabsTrigger>
            </TabsList>

            {filtrados.length === 0 ? (
              <Card className="mt-2">
                <CardContent className="py-10 text-center text-muted-foreground">
                  No hay compras en {anio} con estos filtros.
                </CardContent>
              </Card>
            ) : (
              <>
                <TabsContent value="grupo">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">Compras por grupo y familia del catálogo</CardTitle>
                      <CardDescription>Pulsa un grupo para ver sus familias y una familia para ver los ítems comprados.</CardDescription>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Clasificación</TableHead>
                            <TableHead className="text-right">Cantidad</TableHead>
                            <TableHead className="text-right">Órdenes</TableHead>
                            <TableHead className="text-right">Monto</TableHead>
                            <TableHead className="w-[160px]">% del total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {grupos.map((g) => {
                            const gAbierto = expandirTodo || abiertos.has(g.clave)
                            return (
                              <Fragment key={g.clave}>
                                <TableRow className="cursor-pointer bg-muted/40 hover:bg-muted" onClick={() => alternar(g.clave)}>
                                  <TableCell className="whitespace-normal font-medium">
                                    <div className="flex items-start gap-1.5">
                                      {gAbierto ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" />}
                                      <span>
                                        {g.nombre}
                                        <span className="ml-2 text-xs font-normal text-muted-foreground">{g.tipo_bien === "S" ? "Servicio" : `Grupo ${g.codigo}`}</span>
                                        {g.tipo_bien === "B" && (
                                          <Badge variant="outline" className="ml-2 text-[10px] font-normal">
                                            {g.esActivo ? "Activo fijo" : "Consumible"}
                                          </Badge>
                                        )}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-right text-xs text-muted-foreground">{g.familias.length} familias</TableCell>
                                  <TableCell className="text-right tabular-nums">{formatoEntero.format(g.ordenes)}</TableCell>
                                  <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{formatoSoles.format(g.monto)}</TableCell>
                                  <TableCell><BarraPct valor={pct(g.monto)} /></TableCell>
                                </TableRow>
                                {gAbierto &&
                                  g.familias.map((f) => {
                                    const fAbierta = expandirTodo || abiertos.has(f.clave)
                                    return (
                                      <Fragment key={f.clave}>
                                        <TableRow className="cursor-pointer" onClick={() => alternar(f.clave)}>
                                          <TableCell className="whitespace-normal pl-8">
                                            <div className="flex items-start gap-1.5">
                                              {fAbierta ? <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                                              <span>
                                                {f.nombre}
                                                <span className="ml-2 text-xs text-muted-foreground">{f.detalle.length} ítems</span>
                                              </span>
                                            </div>
                                          </TableCell>
                                          <TableCell />
                                          <TableCell className="text-right tabular-nums">{formatoEntero.format(f.ordenes)}</TableCell>
                                          <TableCell className="whitespace-nowrap text-right tabular-nums">{formatoSoles.format(f.monto)}</TableCell>
                                          <TableCell><BarraPct valor={pct(f.monto)} /></TableCell>
                                        </TableRow>
                                        {fAbierta &&
                                          f.detalle.map((i) => (
                                            <TableRow key={i.clave} className="text-sm text-muted-foreground">
                                              <TableCell className="whitespace-normal pl-16">
                                                {i.nombre}
                                                <span className="ml-2 font-mono text-[10px]">{i.codigo}</span>
                                              </TableCell>
                                              <TableCell className="whitespace-nowrap text-right tabular-nums">
                                                {i.tipo_bien === "B" ? formatoCantidades(i.cantidades, formatoCantidad) : "—"}
                                              </TableCell>
                                              <TableCell className="text-right tabular-nums">{formatoEntero.format(i.ordenes)}</TableCell>
                                              <TableCell className="whitespace-nowrap text-right tabular-nums">{formatoSoles.format(i.monto)}</TableCell>
                                              <TableCell><BarraPct valor={pct(i.monto)} /></TableCell>
                                            </TableRow>
                                          ))}
                                      </Fragment>
                                    )
                                  })}
                              </Fragment>
                            )
                          })}
                        </TableBody>
                        <TableFooter>
                          <TableRow>
                            <TableCell className="font-semibold">Total ({grupos.length} grupos)</TableCell>
                            <TableCell />
                            <TableCell className="text-right font-semibold tabular-nums">{formatoEntero.format(totales.ordenes)}</TableCell>
                            <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{formatoSoles.format(totales.monto)}</TableCell>
                            <TableCell />
                          </TableRow>
                        </TableFooter>
                      </Table>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="item">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">Qué se compró y cuánto</CardTitle>
                      <CardDescription>
                        Ítems ordenados por monto. La cantidad se suma por unidad de medida (p. ej. millares y empaques por separado).
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Ítem</TableHead>
                            <TableHead className="text-right">Cantidad</TableHead>
                            <TableHead className="text-right">Precio prom.</TableHead>
                            <TableHead className="text-right">Órdenes</TableHead>
                            <TableHead className="text-right">Monto</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {porItem.slice(0, limiteItems).map((i) => (
                            <TableRow key={i.clave}>
                              <TableCell className="max-w-[420px] whitespace-normal">
                                <div className="font-medium">{i.nombre}</div>
                                <div className="text-xs text-muted-foreground">{i.familia} · {i.grupo}</div>
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-right tabular-nums">
                                {i.tipo_bien === "B" ? formatoCantidades(i.cantidades, formatoCantidad) : "—"}
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                                {i.precioPromedio !== null ? formatoSoles.format(i.precioPromedio) : "—"}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">{formatoEntero.format(i.ordenes)}</TableCell>
                              <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">{formatoSoles.format(i.monto)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      {porItem.length > limiteItems && (
                        <div className="flex justify-center pt-3">
                          <Button variant="outline" size="sm" onClick={() => setLimiteItems((l) => l + POR_PAGINA)}>
                            Mostrar más ({formatoEntero.format(porItem.length - limiteItems)} restantes)
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="mes">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">Compras por mes</CardTitle>
                      <CardDescription>Según la fecha de la orden de compra o servicio.</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-2">
                      {porMes.map((m) => (
                        <div key={m.mes} className="grid grid-cols-[84px_1fr_auto] items-center gap-3 text-sm">
                          <span>{m.nombre}</span>
                          <div className="flex h-5 overflow-hidden rounded bg-muted" title={`Bienes ${formatoSoles.format(m.bienes)} · Servicios ${formatoSoles.format(m.servicios)}`}>
                            <div className="h-full bg-primary" style={{ width: `${(m.bienes / maxMes) * 100}%` }} />
                            <div className="h-full bg-primary/40" style={{ width: `${(m.servicios / maxMes) * 100}%` }} />
                          </div>
                          <span className="w-[150px] text-right tabular-nums">
                            {formatoSoles.format(m.monto)}
                            <span className="ml-1 text-xs text-muted-foreground">({m.ordenes})</span>
                          </span>
                        </div>
                      ))}
                      {tipo === "TODOS" && (
                        <div className="flex gap-4 pt-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Bienes</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary/40" /> Servicios</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="proveedor">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">A quién se le compró</CardTitle>
                      <CardDescription>Proveedores ordenados por monto, con el rubro (grupo) en el que más se les compró.</CardDescription>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Proveedor</TableHead>
                            <TableHead>Rubro principal</TableHead>
                            <TableHead className="text-right">Órdenes</TableHead>
                            <TableHead className="text-right">Monto</TableHead>
                            <TableHead className="w-[160px]">% del total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {porProveedor.slice(0, 200).map((p) => (
                            <TableRow key={p.clave}>
                              <TableCell className="max-w-[320px] whitespace-normal">
                                <div className="font-medium">{p.nombre}</div>
                                {p.ruc && <div className="font-mono text-xs text-muted-foreground">RUC {p.ruc}</div>}
                              </TableCell>
                              <TableCell className="max-w-[260px] whitespace-normal text-xs text-muted-foreground">{p.grupoPrincipal}</TableCell>
                              <TableCell className="text-right tabular-nums">{formatoEntero.format(p.ordenes)}</TableCell>
                              <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">{formatoSoles.format(p.monto)}</TableCell>
                              <TableCell><BarraPct valor={pct(p.monto)} /></TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      {porProveedor.length > 200 && (
                        <p className="pt-3 text-center text-xs text-muted-foreground">
                          Se muestran los 200 principales de {formatoEntero.format(porProveedor.length)}. El Excel incluye todos.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              </>
            )}
          </Tabs>

          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Fuente: órdenes de compra (OC) y de servicio (OS) del SIGA del año {anio}, sin las anuladas. Montos en soles con IGV,
              descontando rebajas. «Activo fijo» o «Consumible» según la familia del catálogo. Total del año sin filtros:{" "}
              {formatoSolesCorto.format(items.reduce((s, i) => s + i.monto_soles, 0))}.
            </span>
          </div>
        </>
      )}
    </div>
  )
}
