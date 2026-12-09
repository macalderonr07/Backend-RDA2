// src/controllers/tablas/permiso.controller.js
// Tabla produccion.permiso — controlador de LECTURA.
// Se escribe desde catalogo fijo de la base (los codigos no se crean desde la API).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "permiso", modelo: m.Permiso });
