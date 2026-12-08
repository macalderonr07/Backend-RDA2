// src/controllers/tablas/historial_estado_pedido.controller.js
// Tabla produccion.historial_estado_pedido — controlador de LECTURA.
// Se escribe desde SOLO INSERCION: lo escribe la maquina de estados (tr_historial_estado_validar). Por aca no se corrige un estado.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "historial_estado_pedido", modelo: m.HistorialEstadoPedido });
