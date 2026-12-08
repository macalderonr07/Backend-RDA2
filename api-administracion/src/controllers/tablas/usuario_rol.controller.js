// src/controllers/tablas/usuario_rol.controller.js
// Tabla produccion.usuario_rol — controlador de LECTURA.
// Se escribe desde seguridad, al asignar roles a un usuario.//
// Clave compuesta (idUsuario + idRol): no hay un :id que identifique una
// fila, asi que esta tabla solo publica el listado.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "usuario_rol", modelo: m.UsuarioRol });
