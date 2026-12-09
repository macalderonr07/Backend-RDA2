/*==============================================================*/
/* Migracion 30: corregir una orden de compra en BORRADOR, y la  */
/* maquina de estados que le faltaba                            */
/*                                                              */
/* Los tres documentos de cabecera-detalle del sistema no se     */
/* comportaban igual despues de llenar datos y productos:        */
/*                                                              */
/*   cotizacion  -> se agregan, cambian y quitan lineas mientras */
/*                  este PENDIENTE (lo exige la API, con FOR     */
/*                  UPDATE, en cotizacion.repository.js)         */
/*   pedido      -> PUT /pedidos/:id/lineas mientras este PEN,   */
/*                  sin pagos y sin comprobante (fn_editar_pedido)*/
/*   orden de    -> NO se podia corregir de ninguna forma: si se */
/*   compra         erraba una cantidad o un costo habia que     */
/*                  anularla y hacerla de nuevo.                 */
/*                                                              */
/* Esta migracion cierra esa asimetria y dos agujeros que        */
/* aparecieron al revisarla:                                     */
/*                                                              */
/* 1. fn_editar_orden_compra (nueva). Reemplaza las lineas de    */
/*    una OC, con el mismo molde que fn_editar_pedido: permiso,  */
/*    la orden tiene que existir y estar en BORRADOR, no puede   */
/*    quedar sin lineas, nada recibido, bloqueo de la fila y de  */
/*    las variantes, y bitacora. Una orden ya EMITIDA no se      */
/*    corrige: el proveedor ya la vio.                           */
/*                                                               */
/* 2. fn_cambiar_estado_oc NO validaba la transicion. Era un      */
/*    UPDATE pelado: aceptaba ANULADA -> EMITIDA, CERRADA ->      */
/*    BORRADOR y cualquier otro salto; lo unico que lo limitaba   */
/*    era el CHECK de valores validos. Compararlo con el pedido,  */
/*    que tiene tr_historial_estado_validar cuidando la suya.     */
/*    Ahora: BORRADOR -> EMITIDA|ANULADA, EMITIDA -> CERRADA|     */
/*    ANULADA, y CERRADA y ANULADA son finales. Anular una orden  */
/*    con mercaderia ya recibida tampoco se permite: eso se       */
/*    cierra, no se anula.                                        */
/*                                                               */
/* 3. fn_recepcionar_compra no miraba el estado de la orden: se   */
/*    podia ingresar mercaderia a bodega contra un BORRADOR o     */
/*    contra una ANULADA. Ahora exige EMITIDA. Se reemplaza       */
/*    completa porque solo cambia su guarda inicial.              */
/*                                                               */
/*    OJO para la proxima: la version VIGENTE de esa funcion es   */
/*    la de la migracion 19 (codigo de lote automatico), NO la    */
/*    del archivo de logica base, que es anterior y todavia no    */
/*    genera el codigo. Reemplazarla desde el archivo base        */
/*    revierte la 19 sin que nada se queje: los lotes entran sin  */
/*    codigo. Lo detecto npm run humo en la primera corrida de    */
/*    esta migracion ("2 recepciones parciales = 2 lotes con      */
/*    codigo generado" devolvia una lista vacia).                 */
/*                                                               */
/* Nada de esto cambia el esquema: son tres programas. Las dos    */
/* suites ya emitian antes de recibir, asi que la guarda nueva    */
/* no les afecta.                                                 */
/*                                                               */
/*   sqlplus system@//localhost:1521/FREEPDB1 @30_editar_orden_compra.sql */
/*==============================================================*/
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
ALTER SESSION SET CURRENT_SCHEMA = produccion;

/*--------------------------------------------------------------*/
/* 1. Corregir las lineas de una orden en BORRADOR              */
/*--------------------------------------------------------------*/
CREATE OR REPLACE FUNCTION fn_editar_orden_compra(p_orden IN NUMBER, p_lineas IN CLOB, p_usuario IN NUMBER)
RETURN NUMBER IS
    v_estado    orden_compra.oc_estado%TYPE;
    v_n         NUMBER;
    v_recibido  NUMBER;
    v_dummy     NUMBER;
BEGIN
    fn_exigir_permiso(p_usuario, 'COMPRA_GESTIONAR');

    SELECT COUNT(*) INTO v_n
    FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (id_variante NUMBER PATH '$.id_variante'));
    IF p_lineas IS NULL OR v_n = 0 THEN
        pr_error('La orden no puede quedar sin líneas: si ya no se va a comprar, anúlala');
    END IF;

    BEGIN
        SELECT oc_estado INTO v_estado FROM orden_compra WHERE id_orden_compra = p_orden FOR UPDATE;
    EXCEPTION WHEN NO_DATA_FOUND THEN
        pr_error('La OC ' || p_orden || ' no existe');
    END;
    IF v_estado <> 'BORRADOR' THEN
        pr_error('Solo se corrige una orden en borrador: la ' || p_orden || ' está ' || v_estado
                 || '. Una orden ya emitida se anula y se hace de nuevo.');
    END IF;

    -- Defensa en profundidad: un borrador no deberia tener recepciones (ahora
    -- fn_recepcionar_compra exige EMITIDA), pero si una base vieja las tiene,
    -- reemplazar las lineas dejaria al karde apuntando a lineas que ya no estan.
    SELECT NVL(SUM(cantidad_recibida), 0) INTO v_recibido
    FROM v_orden_compra_detalle WHERE id_orden_compra = p_orden;
    IF v_recibido > 0 THEN
        pr_error('La OC ' || p_orden || ' ya tiene mercadería recibida: no se corrige');
    END IF;

    -- ak_detalle_oc_variante no admite la misma variante dos veces: se avisa
    -- claro en vez de dejar que choque la restriccion con un ORA-00001.
    SELECT COUNT(*) INTO v_n FROM (
        SELECT 1 FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (id_variante NUMBER PATH '$.id_variante'))
        GROUP BY id_variante HAVING COUNT(*) > 1);
    IF v_n > 0 THEN
        pr_error('Hay más de una línea para la misma variante: súmalas en una sola');
    END IF;

    -- Cada linea con su mensaje propio: los CHECK de la tabla dirian solo
    -- "los datos no cumplen una regla del negocio".
    FOR r IN (SELECT j.* FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (
                  id_variante    NUMBER PATH '$.id_variante',
                  cantidad       NUMBER PATH '$.cantidad',
                  costo_unitario NUMBER PATH '$.costo_unitario')) j) LOOP
        IF r.id_variante IS NULL OR r.cantidad IS NULL OR r.costo_unitario IS NULL THEN
            pr_error('Cada línea necesita su variante, su cantidad y su costo');
        END IF;
        -- Se bloquea la variante igual que al crear un pedido: la cantidad
        -- pedida al proveedor entra en los calculos de reposicion.
        BEGIN
            SELECT id_variante INTO v_dummy FROM variante WHERE id_variante = r.id_variante FOR UPDATE;
        EXCEPTION WHEN NO_DATA_FOUND THEN
            pr_error('La variante ' || r.id_variante || ' no existe');
        END;
        IF r.cantidad <= 0 THEN
            pr_error('La cantidad de la variante ' || r.id_variante || ' tiene que ser mayor que cero');
        END IF;
        IF r.costo_unitario < 0 THEN
            pr_error('El costo de la variante ' || r.id_variante || ' no puede ser negativo');
        END IF;
    END LOOP;

    DELETE FROM detalle_orden_compra WHERE id_orden_compra = p_orden;
    INSERT INTO detalle_orden_compra (id_orden_compra, id_variante, dco_cantidad, dco_costo_unitario)
    SELECT p_orden, j.id_variante, j.cantidad, j.costo_unitario
    FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (
             id_variante    NUMBER PATH '$.id_variante',
             cantidad       NUMBER PATH '$.cantidad',
             costo_unitario NUMBER PATH '$.costo_unitario')) j;
    v_n := SQL%ROWCOUNT;

    pr_log('INFO', 'COMPRAS', 'OC_EDITADA',
           'Se reemplazaron las líneas de la orden de compra ' || p_orden || ' (en borrador, sin recepciones)',
           p_usuario, '{"id_orden_compra": ' || p_orden || ', "lineas": ' || v_n || '}');
    RETURN p_orden;
END fn_editar_orden_compra;
/
GRANT EXECUTE ON fn_editar_orden_compra TO elite_produccion;

/*--------------------------------------------------------------*/
/* 2. Estado de la OC: ahora con maquina de estados             */
/*--------------------------------------------------------------*/
CREATE OR REPLACE PROCEDURE fn_cambiar_estado_oc(p_orden IN NUMBER, p_estado IN VARCHAR2, p_usuario IN NUMBER) IS
    v_estado   orden_compra.oc_estado%TYPE;
    v_recibido NUMBER;
BEGIN
    fn_exigir_permiso(p_usuario, 'COMPRA_GESTIONAR');
    BEGIN
        SELECT oc_estado INTO v_estado FROM orden_compra WHERE id_orden_compra = p_orden FOR UPDATE;
    EXCEPTION WHEN NO_DATA_FOUND THEN
        pr_error('La OC ' || p_orden || ' no existe');
    END;

    IF p_estado NOT IN ('BORRADOR', 'EMITIDA', 'CERRADA', 'ANULADA') THEN
        pr_error('Estado de orden de compra no válido: ' || p_estado);
    END IF;
    IF v_estado = p_estado THEN
        pr_error('La OC ' || p_orden || ' ya está ' || p_estado);
    END IF;
    -- BORRADOR -> EMITIDA | ANULADA ;  EMITIDA -> CERRADA | ANULADA
    -- CERRADA y ANULADA son finales: una orden cerrada no vuelve a borrador.
    IF NOT ((v_estado = 'BORRADOR' AND p_estado IN ('EMITIDA', 'ANULADA'))
         OR (v_estado = 'EMITIDA'  AND p_estado IN ('CERRADA', 'ANULADA'))) THEN
        pr_error('Transición no permitida en la orden de compra ' || p_orden || ': ' || v_estado || ' -> ' || p_estado);
    END IF;

    IF p_estado = 'ANULADA' THEN
        SELECT NVL(SUM(cantidad_recibida), 0) INTO v_recibido
        FROM v_orden_compra_detalle WHERE id_orden_compra = p_orden;
        IF v_recibido > 0 THEN
            pr_error('La OC ' || p_orden || ' ya tiene mercadería recibida: ciérrala en vez de anularla');
        END IF;
    END IF;

    UPDATE orden_compra SET oc_estado = p_estado WHERE id_orden_compra = p_orden;
    pr_log('INFO', 'COMPRAS', 'OC_ESTADO',
           'Orden de compra ' || p_orden || ': ' || v_estado || ' -> ' || p_estado, p_usuario,
           '{"id_orden_compra": ' || p_orden || ', "desde": "' || v_estado || '", "hasta": "' || p_estado || '"}');
END fn_cambiar_estado_oc;
/

/*--------------------------------------------------------------*/
/* 3. Recibir mercaderia solo de una orden EMITIDA              */
/*--------------------------------------------------------------*/
CREATE OR REPLACE FUNCTION fn_recepcionar_compra(p_orden IN NUMBER, p_usuario IN NUMBER, p_lineas IN CLOB,
                                                 p_comprobante_compra IN NUMBER DEFAULT NULL,
                                                 p_fechahora IN TIMESTAMP DEFAULT LOCALTIMESTAMP)
RETURN NUMBER IS
    v_movimiento NUMBER;
    v_lote       NUMBER;
    v_estado     orden_compra.oc_estado%TYPE;
    v_n          NUMBER;
    d            v_orden_compra_detalle%ROWTYPE;
BEGIN
    fn_exigir_permiso(p_usuario, 'INV_RECEPCIONAR');
    -- Antes se bloqueaba la OC solo si existia, y no se miraba su estado: se
    -- podia ingresar mercaderia a bodega contra un BORRADOR (que el proveedor
    -- nunca vio) o contra una ANULADA. El lote entraba igual y quedaba un
    -- movimiento de inventario con un origen que no autorizaba nada.
    BEGIN
        SELECT oc_estado INTO v_estado FROM orden_compra WHERE id_orden_compra = p_orden FOR UPDATE;
    EXCEPTION WHEN NO_DATA_FOUND THEN
        pr_error('La OC ' || p_orden || ' no existe');
    END;
    IF v_estado <> 'EMITIDA' THEN
        pr_error('Solo se recibe mercadería de una orden emitida: la ' || p_orden || ' está ' || v_estado);
    END IF;

    INSERT INTO movimiento_inventario (id_tipo_movimiento, mov_fechahora, id_usuario, id_orden_compra, id_comprobante_compra)
    VALUES ('COM', p_fechahora, p_usuario, p_orden, p_comprobante_compra)
    RETURNING id_movimiento INTO v_movimiento;

    -- lotes ya recibidos de esta OC: el codigo automatico sigue desde ahi
    SELECT COUNT(DISTINCT dm.id_lote) INTO v_n
    FROM detalle_movimiento dm
    JOIN detalle_orden_compra doc ON doc.id_detalle_orden_compra = dm.id_detalle_orden_compra
    WHERE doc.id_orden_compra = p_orden;

    FOR r IN (SELECT j.*
              FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (
                       id_detalle_orden_compra NUMBER        PATH '$.id_detalle_orden_compra',
                       cantidad                NUMBER        PATH '$.cantidad',
                       costo_unitario          NUMBER        PATH '$.costo_unitario',
                       fecha_vencimiento       VARCHAR2(10)  PATH '$.fecha_vencimiento',
                       codigo_lote             VARCHAR2(30)  PATH '$.codigo_lote')) j) LOOP
        BEGIN
            SELECT * INTO d FROM v_orden_compra_detalle
            WHERE id_detalle_orden_compra = r.id_detalle_orden_compra AND id_orden_compra = p_orden;
        EXCEPTION WHEN NO_DATA_FOUND THEN
            pr_error('La línea ' || r.id_detalle_orden_compra || ' no pertenece a la OC ' || p_orden);
        END;
        IF r.cantidad > d.cantidad_pendiente THEN
            pr_error('Se intenta recibir ' || r.cantidad || ' de ' || d.var_sku || ', pero solo quedan '
                     || d.cantidad_pendiente || ' pendientes');
        END IF;

        v_n := v_n + 1;
        INSERT INTO lote (id_variante, lot_costo_unitario, lot_fecha_vencimiento, lot_codigo_proveedor)
        VALUES (d.id_variante, NVL(r.costo_unitario, d.costo_pactado), TO_DATE(r.fecha_vencimiento, 'YYYY-MM-DD'),
                NVL(TRIM(r.codigo_lote), 'OC' || p_orden || '-' || v_n))
        RETURNING id_lote INTO v_lote;

        INSERT INTO detalle_movimiento (id_movimiento, id_lote, dmo_cantidad, id_detalle_orden_compra)
        VALUES (v_movimiento, v_lote, r.cantidad, r.id_detalle_orden_compra);
    END LOOP;

    RETURN v_movimiento;
END fn_recepcionar_compra;
/
GRANT EXECUTE ON fn_recepcionar_compra TO elite_produccion;

BEGIN
    DBMS_UTILITY.COMPILE_SCHEMA(schema => 'PRODUCCION', compile_all => FALSE);
    DBMS_UTILITY.COMPILE_SCHEMA(schema => 'ECOMMERCE', compile_all => FALSE);
END;
/
SELECT object_name, object_type, status FROM dba_objects
WHERE owner = 'PRODUCCION'
  AND object_name IN ('FN_EDITAR_ORDEN_COMPRA', 'FN_CAMBIAR_ESTADO_OC', 'FN_RECEPCIONAR_COMPRA')
ORDER BY object_name;
SELECT owner, object_name, object_type FROM dba_objects WHERE owner IN ('PRODUCCION', 'ECOMMERCE') AND status <> 'VALID';
PROMPT (si la ultima consulta no devolvio filas, todo quedo valido)
EXIT
