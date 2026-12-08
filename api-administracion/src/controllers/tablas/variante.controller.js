// src/controllers/tablas/variante.controller.js
// Tabla produccion.variante — controlador de LECTURA.
// Se escribe desde catalogo (POST /catalogo/productos y sus variantes).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "variante", modelo: m.Variante });
