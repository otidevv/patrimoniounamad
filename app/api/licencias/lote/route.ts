import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession, tienePermiso } from "@/lib/auth"
import { validarLicenciaInput } from "@/lib/licencias"

const MAXIMO_POR_LOTE = 200

// POST: Registrar varias órdenes del SIGA de una vez (las ya registradas se omiten)
export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    if (!(await tienePermiso("LICENCIAS", "crear"))) {
      return NextResponse.json({ error: "Sin permiso para registrar licencias" }, { status: 403 })
    }

    const body = await request.json()
    const items: unknown = body?.licencias
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "No se enviaron licencias" }, { status: 400 })
    }
    if (items.length > MAXIMO_POR_LOTE) {
      return NextResponse.json({ error: `Máximo ${MAXIMO_POR_LOTE} licencias por lote` }, { status: 400 })
    }

    const datos = []
    for (const [i, item] of items.entries()) {
      const validacion = validarLicenciaInput(item as Record<string, unknown>)
      if (!validacion.ok) {
        return NextResponse.json({ error: `Fila ${i + 1}: ${validacion.error}` }, { status: 400 })
      }
      datos.push({ ...validacion.data, registradoPorId: session.id })
    }

    const { count } = await prisma.licencia.createMany({ data: datos, skipDuplicates: true })

    return NextResponse.json({ registradas: count, omitidas: datos.length - count }, { status: 201 })
  } catch (error) {
    console.error("Error al registrar licencias en lote:", error)
    return NextResponse.json({ error: "Error al registrar las licencias" }, { status: 500 })
  }
}
