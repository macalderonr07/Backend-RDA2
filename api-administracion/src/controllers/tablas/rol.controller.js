// src/controllers/tablas/rol.controller.js
// Tabla produccion.rol — controlador de LECTURA.
// Se escribe desde seguridad (roles y permisos: POST /seguridad/roles).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "rol", modelo: m.Rol });
