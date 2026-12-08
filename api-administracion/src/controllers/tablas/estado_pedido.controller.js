// src/controllers/tablas/estado_pedido.controller.js
// Tabla produccion.estado_pedido — controlador de LECTURA.
// Se escribe desde catalogo fijo de la base (PEN, PAG, FAC, DES, ENT, CAN).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "estado_pedido", modelo: m.EstadoPedido });
