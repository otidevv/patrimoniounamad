import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getSession, tienePermiso } from "@/lib/auth"
import { validarLicenciaInput } from "@/lib/licencias"

interface Params {
  params: Promise<{ id: string }>
}

// PUT: Actualizar una licencia (vigencia, dependencia, responsable, etc.)
export async function PUT(request: Request, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    if (!(await tienePermiso("LICENCIAS", "editar"))) {
      return NextResponse.json({ error: "Sin permiso para editar licencias" }, { status: 403 })
    }

    const { id } = await params
    const validacion = validarLicenciaInput(await request.json())
    if (!validacion.ok) return NextResponse.json({ error: validacion.error }, { status: 400 })

    const licencia = await prisma.licencia.update({ where: { id }, data: validacion.data })
    return NextResponse.json(licencia)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") return NextResponse.json({ error: "Licencia no encontrada" }, { status: 404 })
      if (error.code === "P2002") {
        return NextResponse.json({ error: "Esa orden del SIGA ya está registrada" }, { status: 409 })
      }
    }
    console.error("Error al actualizar licencia:", error)
    return NextResponse.json({ error: "Error al actualizar la licencia" }, { status: 500 })
  }
}

// DELETE: Eliminar el registro (la orden del SIGA vuelve a quedar sin registrar)
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    if (!(await tienePermiso("LICENCIAS", "eliminar"))) {
      return NextResponse.json({ error: "Sin permiso para eliminar licencias" }, { status: 403 })
    }

    const { id } = await params
    await prisma.licencia.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Licencia no encontrada" }, { status: 404 })
    }
    console.error("Error al eliminar licencia:", error)
    return NextResponse.json({ error: "Error al eliminar la licencia" }, { status: 500 })
  }
}
