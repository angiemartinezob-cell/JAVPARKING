// ==========================================
// CONFIGURACIÓN DE FIREBASE
// ==========================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, query, where, updateDoc, doc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAvWajmDA9J0Zl0aZjeNNuFdgPTpN6nlNw",
    authDomain: "jav-parking-system.firebaseapp.com",
    projectId: "jav-parking-system",
    storageBucket: "jav-parking-system.firebasestorage.app",
    messagingSenderId: "367630253587",
    appId: "1:367630253587:web:233ab5d09c2b1ba26b09e6"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// ==========================================
// CARGA INICIAL
// ==========================================
document.addEventListener("DOMContentLoaded", function() {
    let inputHora = document.getElementById("horaEntrada");
    let inputTipo = document.getElementById("tipoVehiculo");
    let inputPlaca = document.getElementById("placa");

    if (inputHora && inputTipo) {
        let ahora = new Date();
        inputHora.value = ahora.getHours().toString().padStart(2, '0') + ":" + ahora.getMinutes().toString().padStart(2, '0');
        const tipoGuardado = localStorage.getItem("tipoVehiculoTemporal");
        if (tipoGuardado) inputTipo.value = tipoGuardado;
    }

    // Truco para no perder la placa si van al mapa y vuelven
    if (inputPlaca) {
        let placaGuardada = localStorage.getItem("placaTemporal");
        if (placaGuardada) inputPlaca.value = placaGuardada;
    }

    if (document.getElementById("contenedorMapa")) actualizarMapaDesdeFirebase();
    if (document.getElementById("tablaVehiculos")) actualizarTablaDesdeFirebase();
    if (document.getElementById("contenedorPago")) cargarDatosPago();
});

// ==========================================
// INICIO Y OPCIONES DE REGISTRO (Auto vs Manual)
// ==========================================
function seleccionarTipo(tipo) {
    localStorage.setItem("tipoVehiculoTemporal", tipo);
    window.location.href = "registro.html";
}

// Opción 1: Automático
async function registroAutomatico() {
    const placa = document.getElementById("placa").value.trim().toUpperCase();
    if (!placa) return alert("Por favor, ingrese la placa primero.");
    
    const espacio = await buscarEspacioDisponible();
    if (!espacio) return alert("Lo sentimos, el parqueadero está lleno.");

    localStorage.setItem("espacioSeleccionado", espacio);
    await procesarRegistro(placa); // Llama a la función principal
}

// Opción 2: Manual (Ir al mapa) - VERSIÓN CORREGIDA
function prepararRegistroManual() {
    const placa = document.getElementById("placa").value.trim().toUpperCase();
    const tipo = document.getElementById("tipoVehiculo").value;
    const hora = document.getElementById("horaEntrada").value;

    if (!placa) return alert("Por favor, escriba la placa antes de ir al mapa.");
    
    // Guardamos TODO en la "maleta" (memoria del navegador)
    localStorage.setItem("placaTemporal", placa);
    localStorage.setItem("tipoTemporal", tipo);
    localStorage.setItem("horaTemporal", hora);
    
    window.location.href = "parqueadero.html";
}

// Función principal que hace el guardado real en Firebase - VERSIÓN CORREGIDA
async function procesarRegistro(placaRecibida) {
    // Si estamos en el mapa, sacamos los datos de la "maleta". Si estamos en registro, los leemos de los cuadros de texto.
    const hora = document.getElementById("horaEntrada") ? document.getElementById("horaEntrada").value : localStorage.getItem("horaTemporal");
    const tipo = document.getElementById("tipoVehiculo") ? document.getElementById("tipoVehiculo").value : localStorage.getItem("tipoTemporal");
    const placa = placaRecibida || localStorage.getItem("placaTemporal");
    
    let espacio = localStorage.getItem("espacioSeleccionado");

    if (!espacio) return alert("Error: No se ha seleccionado un espacio.");
    if (!placa) return alert("Error: No se encontró la placa.");

    try {
        await addDoc(collection(db, "vehiculos"), {
            placa: placa,
            tipo: tipo,
            horaEntrada: hora,
            espacio: espacio,
            estado: "activo",
            fecha: new Date()
        });

        // Limpiamos la maleta después de guardar
        localStorage.removeItem("espacioSeleccionado");
        localStorage.removeItem("placaTemporal");
        localStorage.removeItem("tipoTemporal");
        localStorage.removeItem("horaTemporal");
        
        alert("¡REGISTRADO CON ÉXITO!\nPlaca: " + placa + "\nEspacio: " + espacio);
        window.location.href = "index.html"; 

    } catch (e) {
        console.error("Error al guardar:", e);
        alert("Error de conexión con la base de datos.");
    }
}

async function buscarEspacioDisponible() {
    const lista = ["A1", "A2", "A3", "A4", "A5", "B1", "B2", "B3", "B4", "B5", "C1", "C2", "C3", "C4", "C5"];
    try {
        const querySnapshot = await getDocs(collection(db, "vehiculos"));
        let ocupados = [];
        querySnapshot.forEach(doc => {
            if (doc.data().estado === "activo") ocupados.push(doc.data().espacio);
        });
        return lista.find(e => !ocupados.includes(e));
    } catch (e) { return null; }
}

// ==========================================
// MAPA Y TABLA (Para el Admin)
// ==========================================
async function actualizarMapaDesdeFirebase() {
    try {
        const querySnapshot = await getDocs(collection(db, "vehiculos"));
        document.querySelectorAll('.space').forEach(div => {
            div.classList.remove('ocupado');
            div.classList.add('libre');
        });

        querySnapshot.forEach((doc) => {
            const datos = doc.data();
            if (datos.estado === "activo" && datos.espacio) {
                const elEspacio = document.getElementById(`espacio-${datos.espacio}`);
                if (elEspacio) {
                    elEspacio.classList.remove('libre');
                    elEspacio.classList.add('ocupado');
                    elEspacio.style.pointerEvents = "none";
                }
            }
        });
    } catch (e) { console.log(e); }
}

async function actualizarTablaDesdeFirebase() {
    const tabla = document.getElementById("tablaVehiculos");
    if (!tabla) return;
    try {
        const querySnapshot = await getDocs(collection(db, "vehiculos"));
        while(tabla.rows.length > 1) tabla.deleteRow(1);

        querySnapshot.forEach((doc) => {
            const v = doc.data();
            if (v.estado === "activo") {
                let fila = tabla.insertRow();
                fila.insertCell(0).innerText = v.placa;
                fila.insertCell(1).innerText = v.tipo;
                fila.insertCell(2).innerText = v.horaEntrada;
                fila.insertCell(3).innerText = v.espacio; 
            }
        });
    } catch (e) { console.log(e); }
}

function seleccionar(event, espacio) {
    if (event.target.classList.contains("ocupado")) return;
    localStorage.setItem("espacioSeleccionado", espacio);
    
    document.querySelectorAll('.space').forEach(e => e.classList.remove('seleccionado'));
    event.target.classList.add('seleccionado');
    
    document.getElementById("espacioSeleccionado").innerHTML = `
        Espacio seleccionado: <b>${espacio}</b> <br>
        <button class="btnVehiculo" onclick="volverYRegistrar()">Confirmar y Registrar</button>
    `;
}

// Desde el mapa, confirmamos y ejecutamos el guardado - VERSIÓN CORREGIDA
function volverYRegistrar() {
    const placa = localStorage.getItem("placaTemporal");
    if(placa) {
        procesarRegistro(placa);
    } else {
        alert("No hay datos de placa guardados.");
        window.location.href = "registro.html";
    }
}

// ==========================================
// SALIDA Y PAGO
// ==========================================
async function buscarVehiculo() {
    let placaInput = document.getElementById("placaSalida").value.trim().toUpperCase();
    if (placaInput === "") return alert("Ingrese la placa a buscar.");

    const q = query(collection(db, "vehiculos"), where("placa", "==", placaInput), where("estado", "==", "activo"));
    try {
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
            querySnapshot.forEach((doc) => {
                let vehiculo = doc.data();
                vehiculo.idFirebase = doc.id;
                localStorage.setItem("vehiculoPago", JSON.stringify(vehiculo));
                window.location.href = "pago.html";
            });
        } else {
            document.getElementById("mensaje").innerHTML = "<p style='color:red'>Vehículo no encontrado.</p>";
        }
    } catch (e) { console.log(e); }
}

function cargarDatosPago() {
    let vehiculo = JSON.parse(localStorage.getItem("vehiculoPago"));
    let contenedorPago = document.getElementById("contenedorPago");
    if (!vehiculo) return;

    let total = calcularTarifa(vehiculo.horaEntrada, vehiculo.tipo);
    contenedorPago.innerHTML = `
        <h2>Recibo de Pago</h2>
        <p>Placa: ${vehiculo.placa}</p>
        <p>Espacio: ${vehiculo.espacio}</p>
        <p>Entrada: ${vehiculo.horaEntrada}</p>
        <p><strong>Total a cobrar: $${total}</strong></p>
        <button class="btnVehiculo" onclick="confirmarPago()">Finalizar y Liberar Espacio</button>
    `;
}

function calcularTarifa(horaEntrada, tipo) {
    let entrada = new Date();
    let [h, m] = horaEntrada.split(":");
    entrada.setHours(h, m);
    let diff = (new Date() - entrada) / (1000 * 60 * 60);
    let tarifas = JSON.parse(localStorage.getItem("tarifas")) || { carro: 4000, moto: 3000, bici: 2000 };
    return Math.max(1, Math.ceil(diff)) * (tarifas[tipo] || 4000);
}

async function confirmarPago() {
    let vehiculo = JSON.parse(localStorage.getItem("vehiculoPago"));
    if (!vehiculo) return;

    try {
        const vehiculoRef = doc(db, "vehiculos", vehiculo.idFirebase);
        await updateDoc(vehiculoRef, {
            estado: "finalizado",
            horaSalida: new Date().toLocaleTimeString()
        });

        alert(`Pago exitoso. El espacio ${vehiculo.espacio} ha sido liberado.`);
        localStorage.removeItem("vehiculoPago");
        window.location.href = "admin.html"; // Mandamos al admin de vuelta a su panel
    } catch (e) { console.error(e); }
}

function guardarTarifas() {
    let tarifas = {
        carro: parseInt(document.getElementById("carro").value) || 4000,
        moto: parseInt(document.getElementById("moto").value) || 3000,
        bici: parseInt(document.getElementById("bici").value) || 2000
    };
    localStorage.setItem("tarifas", JSON.stringify(tarifas));
    alert("Tarifas guardadas correctamente");
}

// ==========================================
// HACER GLOBALES LAS FUNCIONES
// ==========================================
window.seleccionarTipo = seleccionarTipo;
window.registroAutomatico = registroAutomatico;
window.prepararRegistroManual = prepararRegistroManual;
window.procesarRegistro = procesarRegistro;
window.seleccionar = seleccionar;
window.volverYRegistrar = volverYRegistrar;
window.buscarVehiculo = buscarVehiculo;
window.confirmarPago = confirmarPago;
window.guardarTarifas = guardarTarifas;