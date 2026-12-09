// src/controllers/tablas/combo.controller.js
// Tabla produccion.combo — controlador de LECTURA.
// Se escribe desde catalogo (combos de la tienda).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "combo", modelo: m.Combo });
