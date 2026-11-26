import { terminosBusquedaDescripcion } from "@/lib/busqueda-descripcion"

describe("terminosBusquedaDescripcion", () => {
  it("laptop busca como se registra en el SIGA", () => {
    expect(terminosBusquedaDescripcion("laptop")).toEqual([
      ["%COMPUTADORA PERSONAL PORTATIL%", "%LAPTOP%", "%NOTEBOOK%"],
    ])
  })

  it("separa palabras, quita tildes y palabras vacías", () => {
    expect(terminosBusquedaDescripcion("  Computadora de  portátil ")).toEqual([["%COMPUTADORA%"], ["%PORTATIL%"]])
  })

  it("no deja pasar comodines de LIKE escritos por el usuario", () => {
    expect(terminosBusquedaDescripcion("50%_[x]")).toEqual([["%50%"], ["%X%"]])
  })

  it("sin términos útiles devuelve vacío y limita a 6 palabras", () => {
    expect(terminosBusquedaDescripcion(" de la ")).toEqual([])
    expect(terminosBusquedaDescripcion("a1 b2 c3 d4 e5 f6 g7 h8")).toHaveLength(6)
  })
})
