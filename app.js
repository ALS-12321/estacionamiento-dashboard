// Configuración de accesos a tu Supabase
const SUPABASE_URL = "https://wfmhimlnftkgeyiktqbs.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndmbmhpbWxuZnRrZ2V5aWtxdGJzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE0Njk3NjgsImV4cCI6MjA5NzA0NTc2OH0.ZN2GdMqkr3lEfm8c22PrUweHV2aYfyU0bxn09_8Su0g";

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Inicializar datos al cargar la interfaz
async function inicializar() {
    actualizarMetricas();
    actualizarTabla();
    actualizarIncidencias();
}

// 1. CALCULAR MÉTRICAS GENERALES
async function actualizarMetricas() {
    // Vehículos actualmente dentro
    const { count: internos } = await supabase
        .from('vehiculos')
        .select('*', { count: 'exact', head: true })
        .eq('estado', 'Dentro');
    document.getElementById('count-internos').innerText = internos || 0;

    // Suma de caja (Ingresos económicos reales)
    const { data: movimientos } = await supabase
        .from('movimientos')
        .select('monto_generado')
        .eq('estado_pago', 'Pagado');
    let cajaTotal = movimientos ? movimientos.reduce((sum, m) => sum + Number(m.monto_generado), 0) : 0;
    document.getElementById('total-ingresos').innerText = `S/. ${cajaTotal.toFixed(2)}`;

    // Total de incidencias registradas
    const { count: incidencias } = await supabase
        .from('incidencias')
        .select('*', { count: 'exact', head: true });
    document.getElementById('count-incidencias').innerText = incidencias || 0;
}

// 2. RENDERIZAR TABLA DE MONITOREO
async function actualizarTabla() {
    // Consultamos los últimos 10 movimientos uniendo datos del vehículo (Placa)
    const { data: movimientos, error } = await supabase
        .from('movimientos')
        .select(`
            id_movimiento, uid_rfid, hora_ingreso, monto_generado, estado_pago, fecha_salida,
            vehiculos ( placa )
        `)
        .order('id_movimiento', { ascending: false })
        .limit(10);

    const tbody = document.getElementById('tabla-movimientos');
    tbody.innerHTML = "";

    if (movimientos) {
        movimientos.forEach(m => {
            const tr = document.createElement('tr');
            const placa = m.vehiculos ? m.vehiculos.placa : "S/P";
            
            // Si el carro ya salió o ya pagó, no mostramos el botón de pagar
            const botonAccion = (m.estado_pago === 'Pendiente' && !m.fecha_salida)
                ? `<button class="btn-pagar" onclick="registrarPago(${m.id_movimiento})">Registrar Pago</button>`
                : `<span style="color: #64748b;">N/A</span>`;

            tr.innerHTML = `
                <td><strong>${m.uid_rfid}</strong></td>
                <td>${placa}</td>
                <td>${m.hora_ingreso}</td>
                <td>S/. ${Number(m.monto_generado).toFixed(2)}</td>
                <td><span class="badge ${m.estado_pago === 'Pagado' ? 'paid' : 'pending'}">${m.estado_pago}</span></td>
                <td>${botonAccion}</td>
            `;
            tbody.appendChild(tr);
        });
    }
}

// 3. REGISTRAR EL PAGO DESDE LA INTERFAZ
async function registrarPago(idMovimiento) {
    // Cambia el estado a 'Pagado' en Supabase
    const { error } = await supabase
        .from('movimientos')
        .update({ estado_pago: 'Pagado' })
        .eq('id_movimiento', idMovimiento);

    if (!error) {
        alert("Pago registrado con éxito. El vehículo ahora tiene permitido salir.");
        actualizarMetricas();
        actualizarTabla();
    } else {
        alert("Error al procesar el pago administrativo.");
    }
}

// 4. MOSTRAR ALERTAS DE SEGURIDAD
async function actualizarIncidencias() {
    const { data: incidencias } = await supabase
        .from('incidencias')
        .select('*')
        .order('id_incidencia', { ascending: false })
        .limit(6);

    const contenedor = document.getElementById('lista-incidencias');
    contenedor.innerHTML = "";

    if (incidencias) {
        incidencias.forEach(i => {
            const div = document.createElement('div');
            div.className = "alert-item";
            div.innerHTML = `🚨 <strong>${i.tipo_incidencia}:</strong> ${i.descripcion}`;
            contenedor.appendChild(div);
        });
    }
}

// ===================================================
// CANALES EN TIEMPO REAL (ESCUCHAR CAMBIOS DE LA MAQUETA)
// ===================================================
supabase
    .channel('cambios-estacionamiento')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'movimientos' }, () => {
        console.log("Cambio en movimientos detectado vía WebSocket.");
        actualizarMetricas();
        actualizarTabla();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'incidencias' }, () => {
        console.log("Nueva alerta generada.");
        actualizarMetricas();
        actualizarIncidencias();
    })
    .subscribe();

window.onload = inicializar;