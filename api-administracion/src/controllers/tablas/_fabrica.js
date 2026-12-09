// src/controllers/tablas/_fabrica.js
// Fabrica de los controladores POR TABLA (uno por cada tabla del esquema
// produccion, como pide el trabajo). Son delgados a proposito: describen su
// tabla y delegan en el controlador generico, que ya sabe listar con
// paginacion y orden y devolver un registro.
//
// Son de SOLO LECTURA, y es una decision de seguridad, no una comodidad:
// escribir por aca saltaria las funciones de negocio de la base (un POST a
// pago insertaria una fila sin fn_registrar_pago, es decir sin validar el
// saldo ni dejar bitacora). Las escrituras siguen entrando por el modulo que
// le corresponde a cada documento: ventas, compras, inventario, catalogo.
//
// La descripcion de columnas sale del MODELO (modelo.rawAttributes), no se
// escribe a mano: si una migracion agrega una columna, aparece sola.
import { controladorRecurso } from "../recursos.controller.js";

export function controladorTabla({ tabla, modelo, singular = null }) {
    // Las columnas CLOB (auditoria.valores_*, log_evento.detalle,
    // producto.descripcion) quedan fuera: el driver las devuelve como Lob y hoy
    // nadie las convierte a texto en esta API, asi que un listado las enviaria
    // como un objeto inservible. Ademas un listado no es el lugar para un JSON
    // largo; se leen desde el modulo que las usa.
    const esClob = (c) => modelo.rawAttributes[c].type?.key === "TEXT";
    const columnas = Object.keys(modelo.rawAttributes).filter((c) => !esClob(c));
    const claves = columnas.filter((c) => modelo.rawAttributes[c].primaryKey);
    const pk = claves[0] ?? columnas[0];

    const recurso = {
        ruta: `tablas/${tabla}`,
        titulo: tabla,
        singular: singular ?? `registro de ${tabla}`,
        modelo,
        pk,
        // todas las columnas, para que la lectura muestre la tabla completa
        campos: columnas.map((nombre) => ({ nombre, etiqueta: nombre })),
        etiqueta: (fila) => String(fila[pk] ?? ""),
        orden: [[pk, "ASC"]],
        soloLectura: true,
    };

    const generico = controladorRecurso(recurso);
    // Con clave compuesta (usuario_rol, rol_permiso, categoria_atributo,
    // variante_valor) no hay un :id que identifique la fila: findByPk no sirve,
    // asi que esas tablas solo publican el listado.
    return claves.length > 1
        ? { recurso, claves, listar: generico.listar }
        : { recurso, claves, listar: generico.listar, obtener: generico.obtener };
}
