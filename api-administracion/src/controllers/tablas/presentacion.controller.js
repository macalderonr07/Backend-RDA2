// src/controllers/tablas/presentacion.controller.js
// Tabla produccion.presentacion — controlador de LECTURA.
// Se escribe desde catalogo (las formas de venta de una variante).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "presentacion", modelo: m.Presentacion });
