// scripts/restablecer-clave.mjs — restablece la clave de un usuario (npm run clave)
//
// Recuperacion fuera de la aplicacion: los dos caminos que tiene la API para
// cambiar una clave (PUT /auth/clave y PUT /seguridad/usuarios/:id/clave) piden
// una sesion abierta, asi que no sirven cuando nadie puede entrar. Este script
// se corre en el servidor, donde estan el .env y la base: tener acceso a la
// maquina ya es la autorizacion.
//
// La clave se pide por teclado sin que se vea (no queda en el historial del
// shell ni en la lista de procesos) y solo se guarda como hash scrypt. El
// cambio va por el Repository, igual que el de la API, para que quede en la
// auditoria de la base a nombre del usuario tecnico del sistema.
//
//   npm run clave -- admin@comercialelite.ec
//   npm run clave -- admin@comercialelite.ec --activar --generar
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { consulta, ESQUEMA, sequelize } from "../src/config/db.js";
import { usuarioParaIngreso } from "../src/repositories/auth.repository.js";
import { actualizar, restablecerClave } from "../src/repositories/usuario.repository.js";
import { crearHashClave } from "../src/utils/clave.js";
import { PATRONES, regex } from "../src/utils/patrones.js";

const SISTEMA = "sistema@comercialelite.local";

const USO = `
Uso: npm run clave -- <correo> [--activar] [--generar]

  <correo>    usuario al que se le restablece la clave
  --activar   reactiva la cuenta si esta desactivada (si no, solo avisa)
  --generar   genera una clave aleatoria y la muestra una sola vez

Sin --generar la clave se pide por teclado (no se ve al escribirla).
Para uso desatendido se puede pasar en la variable CLAVE_NUEVA.
`;

/** Pregunta sin eco: apaga la escritura de readline mientras se escribe. */
async function preguntarOculto(texto) {
    const rl = createInterface({ input: stdin, output: stdout, terminal: true });
    rl._writeToOutput = () => {}; // hook privado: es lo unico que apaga el eco
    stdout.write(texto);
    const valor = await rl.question("");
    rl.close();
    stdout.write("\n");
    return valor;
}

/** Clave aleatoria que cumple PATRONES.clave (reintenta: base64url puede salir sin digito). */
function claveAleatoria() {
    for (;;) {
        const candidata = randomBytes(18).toString("base64url");
        if (regex("clave").test(candidata)) return candidata;
    }
}

async function main() {
    const argumentos = process.argv.slice(2);
    const opciones = new Set(argumentos.filter((a) => a.startsWith("--")));
    const correo = (argumentos.find((a) => !a.startsWith("--")) ?? "").trim().toLowerCase();

    const desconocidas = [...opciones].filter((o) => !["--activar", "--generar"].includes(o));
    if (desconocidas.length > 0) throw new Error(`Opcion no reconocida: ${desconocidas.join(", ")}${USO}`);
    if (!regex("correo").test(correo)) throw new Error(`Falta el correo del usuario o no es valido.${USO}`);

    // El usuario tecnico firma el cambio: la auditoria de la base nunca queda sin autor
    const [sistema] = await consulta(`SELECT id_usuario FROM ${ESQUEMA}.usuario WHERE usu_correo = :c`, { c: SISTEMA });
    if (!sistema) {
        throw new Error(
            `No existe el usuario tecnico ${SISTEMA} en esta base: la instalacion esta incompleta.\n` +
            "Corre primero las migraciones y db/11_administracion.sql."
        );
    }

    const objetivo = await usuarioParaIngreso(correo);
    if (!objetivo) {
        // El login responde el mismo 401 exista o no el correo, asi que desde
        // afuera no hay forma de distinguirlo: aqui si se puede, y es el error
        // mas facil de cometer (equivocarse de correo o no haber sembrado).
        const existentes = await consulta(
            `SELECT usu_correo AS correo, usu_activo AS activo FROM ${ESQUEMA}.usuario
             WHERE usu_correo NOT LIKE '%@comercialelite.local'
             ORDER BY 1 FETCH FIRST 20 ROWS ONLY`
        );
        const lista = existentes.length
            ? existentes.map((u) => `  - ${u.correo}${u.activo === 1 ? "" : "  (desactivado)"}`).join("\n")
            : "  (ninguno: esta base no tiene usuarios todavia, corre npm run semilla)";
        throw new Error(`En esta base no hay ningun usuario con el correo ${correo}.\nLos que hay:\n${lista}`);
    }

    let clave;
    if (opciones.has("--generar")) {
        clave = claveAleatoria();
    } else if (process.env.CLAVE_NUEVA) {
        clave = process.env.CLAVE_NUEVA;
    } else {
        clave = await preguntarOculto(`Clave nueva para ${correo}: `);
        if ((await preguntarOculto("Repetir la clave: ")) !== clave) throw new Error("Las dos claves no coinciden.");
    }

    // Las mismas reglas que la API: el script no puede dejar una clave que
    // despues el login rechace, ni una mas debil que las que acepta el panel.
    if (!regex("clave").test(clave)) throw new Error(`Clave no valida: ${PATRONES.clave.mensaje}`);
    const local = correo.split("@")[0];
    if (local.length >= 4 && clave.toLowerCase().includes(local)) throw new Error("La clave no debe contener el correo.");

    if (!(await restablecerClave(objetivo.idUsuario, await crearHashClave(clave), sistema.id_usuario))) {
        throw new Error(`${correo} es un usuario tecnico de la base y no tiene clave de acceso.`);
    }
    console.log(`Clave de ${correo} (id ${objetivo.idUsuario}) restablecida.`);

    // Una cuenta desactivada rebota con el mismo mensaje que una clave errada:
    // sin este aviso, el reset parece no haber funcionado.
    if (!objetivo.activo) {
        if (opciones.has("--activar")) {
            await actualizar(objetivo.idUsuario, { activo: 1 }, sistema.id_usuario);
            console.log("La cuenta estaba desactivada: se reactivo.");
        } else {
            console.log(
                "AVISO: la cuenta esta DESACTIVADA, asi que todavia no podra entrar\n" +
                "       (el login responde igual que con una clave incorrecta).\n" +
                "       Volve a correr el comando con --activar para reactivarla."
            );
        }
    }

    if (opciones.has("--generar")) console.log(`\nClave generada (no se vuelve a mostrar):  ${clave}\n`);
    console.log("No hace falta reiniciar la API: el login consulta la base en cada intento.");
}

try {
    await main();
} catch (err) {
    console.error(`\n${err.message}`);
    process.exitCode = 1;
} finally {
    await sequelize.close().catch(() => {});
}
