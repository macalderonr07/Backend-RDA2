// src/controllers/tablas/historial_precio.controller.js
// Tabla produccion.historial_precio — controlador de LECTURA.
// Se escribe desde SOLO INSERCION: fn_registrar_precio deja el historial. Un precio no se edita, se registra otro.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "historial_precio", modelo: m.HistorialPrecio });
