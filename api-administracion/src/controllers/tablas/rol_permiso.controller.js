// src/controllers/tablas/rol_permiso.controller.js
// Tabla produccion.rol_permiso — controlador de LECTURA.
// Se escribe desde seguridad, al editar los permisos de un rol.//
// Clave compuesta (idRol + idPermiso): no hay un :id que identifique una
// fila, asi que esta tabla solo publica el listado.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "rol_permiso", modelo: m.RolPermiso });
