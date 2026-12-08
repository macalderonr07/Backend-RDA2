// src/controllers/tablas/producto_proveedor.controller.js
// Tabla produccion.producto_proveedor — controlador de LECTURA.
// Se escribe desde catalogo, al indicar que proveedores traen un producto.//
// Clave compuesta (idProducto + idProveedor): no hay un :id que identifique una
// fila, asi que esta tabla solo publica el listado.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "producto_proveedor", modelo: m.ProductoProveedor });
