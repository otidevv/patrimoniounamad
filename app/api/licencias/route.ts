import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getSession, tienePermiso } from "@/lib/auth"
import { calcularEstadoLicencia, resumirLicencias, validarLicenciaInput } from "@/lib/licencias"

// GET: Listar licencias registradas con su estado de vigencia
export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    if (!(await tienePermiso("LICENCIAS", "ver"))) {
      return NextResponse.json({ error: "Sin permiso para ver licencias" }, { status: 403 })
    }

    const registros = await prisma.licencia.findMany({
      include: { dependencia: { select: { id: true, nombre: true, siglas: true } } },
      orderBy: [{ fechaFin: "asc" }, { nombre: "asc" }],
    })

    const licencias = registros.map((l) => ({ ...l, ...calcularEstadoLicencia(l) }))

    return NextResponse.json({ licencias, resumen: resumirLicencias(licencias) })
  } catch (error) {
    console.error("Error al listar licencias:", error)
    return NextResponse.json({ error: "Error al listar licencias" }, { status: 500 })
  }
}

// POST: Registrar una licencia (desde una orden del SIGA o manual)
export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    if (!(await tienePermiso("LICENCIAS", "crear"))) {
      return NextResponse.json({ error: "Sin permiso para registrar licencias" }, { status: 403 })
    }

    const validacion = validarLicenciaInput(await request.json())
    if (!validacion.ok) return NextResponse.json({ error: validacion.error }, { status: 400 })

    const licencia = await prisma.licencia.create({
      data: { ...validacion.data, registradoPorId: session.id },
    })

    return NextResponse.json(licencia, { status: 201 })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Esa orden del SIGA ya está registrada" }, { status: 409 })
    }
    console.error("Error al registrar licencia:", error)
    return NextResponse.json({ error: "Error al registrar la licencia" }, { status: 500 })
  }
}
