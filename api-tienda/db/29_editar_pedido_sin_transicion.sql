/*==============================================================*/
/* Migracion: editar un pedido pendiente NO es una transicion    */
/* de estado                                                    */
/*                                                              */
/* La migracion 28 dejaba constancia de la edicion insertando   */
/* una fila en historial_estado_pedido con estado 'PEN'. Pero   */
/* el trigger tr_historial_estado_validar (logica base, B3)     */
/* solo admite (nuevo)->PEN, PEN->PAG|CAN, PAG->FAC|CAN,        */
/* FAC->DES|ENT y DES->ENT. PEN->PEN no esta en la lista, asi   */
/* que TODA edicion fallaba con:                                */
/*                                                              */
/*   Transicion no permitida en el pedido N: PEN -> PEN          */
/*                                                              */
/* Lo detecto npm run flujos: 40 fallos, las 10 vueltas. El     */
/* pedido quedaba intacto (la transaccion revierte), pero la    */
/* funcion no servia.                                           */
/*                                                              */
/* El INSERT era ademas redundante: dos lineas mas abajo la     */
/* misma funcion ya registra la edicion con pr_log (origen      */
/* VENTAS, evento PEDIDO_EDITADO, con cuantas piezas de fibra   */
/* cortadas quedaron libres en el detalle JSON). Editar las     */
/* lineas de un pedido no cambia su estado: sigue PENDIENTE.    */
/* Por eso se quita el INSERT y no se toca el trigger, que      */
/* protege la maquina de estados de todo el resto del sistema.  */
/*                                                              */
/* Lo que se pierde: la nota ya no aparece en el historial del   */
/* pedido (GET /pedidos/:id). Queda en log_evento, consultable  */
/* por evento PEDIDO_EDITADO. Mostrarla en el historial del     */
/* pedido pedria una tabla de auditoria aparte, que es otro     */
/* cambio y mas grande.                                         */
/*                                                              */
/* Solo reemplaza fn_editar_pedido: pr_armar_lineas_pedido,     */
/* pr_bloquear_variantes y fn_crear_pedido quedan como estan.   */
/*                                                              */
/*   sqlplus system@//localhost:1521/FREEPDB1 @29_editar_pedido_sin_transicion.sql */
/*==============================================================*/
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
ALTER SESSION SET CURRENT_SCHEMA = produccion;

CREATE OR REPLACE FUNCTION fn_editar_pedido(p_pedido IN NUMBER, p_lineas IN CLOB, p_usuario IN NUMBER)
RETURN NUMBER IS
    v_estado  VARCHAR2(3);
    v_pagado  NUMBER;
    v_canal   pedido.id_canal_venta%TYPE;
    v_n       NUMBER;
    v_dummy   NUMBER;
    v_cortes  NUMBER;
BEGIN
    fn_exigir_permiso(p_usuario, 'VENTA_REGISTRAR');
    SELECT COUNT(*) INTO v_n
    FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (id_presentacion NUMBER PATH '$.id_presentacion'));
    IF p_lineas IS NULL OR v_n = 0 THEN
        pr_error('El pedido no puede quedar sin líneas: si ya no se quiere, cancélalo');
    END IF;

    BEGIN
        SELECT id_canal_venta INTO v_canal FROM pedido WHERE id_pedido = p_pedido FOR UPDATE;
    EXCEPTION WHEN NO_DATA_FOUND THEN
        pr_error('El pedido ' || p_pedido || ' no existe');
    END;

    -- NVL a propósito: sin NVL, un pedido sin historial daría v_estado NULL,
    -- la comparación sería NULL (ni verdadera ni falsa), el IF no entraría y
    -- se editaría un pedido cuyo estado no se pudo comprobar.
    SELECT NVL(MAX(id_estado_pedido), 'SIN') INTO v_estado FROM v_pedido_estado_actual WHERE id_pedido = p_pedido;
    IF v_estado <> 'PEN' THEN
        pr_error('Solo se edita un pedido pendiente: el ' || p_pedido || ' está en estado ' || v_estado);
    END IF;

    SELECT NVL(MAX(pagado), 0) INTO v_pagado FROM v_pedido_pagos WHERE id_pedido = p_pedido;
    IF v_pagado > 0 THEN
        pr_error('El pedido ' || p_pedido || ' ya tiene ' || TO_CHAR(v_pagado, 'FM999G999G990D00')
                 || ' pagado: para cambiarlo hay que devolver el pago, no editarlo');
    END IF;

    SELECT COUNT(*) INTO v_n FROM v_comprobante_venta WHERE id_pedido = p_pedido;
    IF v_n > 0 THEN
        pr_error('El pedido ' || p_pedido || ' ya tiene comprobante emitido: no se edita');
    END IF;

    -- Se bloquean las variantes de las lineas NUEVAS y tambien las de las
    -- viejas: liberar una reserva es tan sensible como tomarla.
    pr_bloquear_variantes(p_lineas);
    FOR r IN (SELECT DISTINCT pr.id_variante
              FROM detalle_pedido d JOIN presentacion pr ON pr.id_presentacion = d.id_presentacion
              WHERE d.id_pedido = p_pedido ORDER BY 1) LOOP
        SELECT id_variante INTO v_dummy FROM variante WHERE id_variante = r.id_variante FOR UPDATE;
    END LOOP;

    -- Aviso, no error: un corte de fibra ya hecho no se deshace. La pieza
    -- cortada vuelve a inventario LIBRE con su medida, que es lo que de verdad
    -- paso en la bodega; no se vuelve a pegar a la plancha de la que salio.
    SELECT COUNT(*) INTO v_cortes
    FROM detalle_pedido d
    JOIN presentacion pr ON pr.id_presentacion = d.id_presentacion
    JOIN variante v      ON v.id_variante      = pr.id_variante
    JOIN producto p      ON p.id_producto      = v.id_producto
    WHERE d.id_pedido = p_pedido AND p.prd_cortes_estandar = 1;

    DELETE FROM detalle_pedido WHERE id_pedido = p_pedido;
    pr_armar_lineas_pedido(p_pedido, v_canal, p_lineas, p_usuario);

    pr_log(CASE WHEN v_cortes > 0 THEN 'AVISO' ELSE 'INFO' END, 'VENTAS', 'PEDIDO_EDITADO',
           'Se reemplazaron las líneas del pedido ' || p_pedido || ' (pendiente, sin pagos)',
           p_usuario, '{"id_pedido": ' || p_pedido || ', "lineas_cortadas_liberadas": ' || v_cortes || '}');
    RETURN p_pedido;
END fn_editar_pedido;
/
GRANT EXECUTE ON fn_editar_pedido TO elite_produccion;

BEGIN
    DBMS_UTILITY.COMPILE_SCHEMA(schema => 'PRODUCCION', compile_all => FALSE);
    DBMS_UTILITY.COMPILE_SCHEMA(schema => 'ECOMMERCE', compile_all => FALSE);
END;
/
SELECT object_name, object_type, status FROM dba_objects
WHERE owner = 'PRODUCCION' AND object_name = 'FN_EDITAR_PEDIDO';
SELECT owner, object_name, object_type FROM dba_objects WHERE owner IN ('PRODUCCION', 'ECOMMERCE') AND status <> 'VALID';
PROMPT (si la ultima consulta no devolvio filas, todo quedo valido)
EXIT
