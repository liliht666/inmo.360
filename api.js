// ================= CONFIGURACIÓN API =================
const API_BASE = 'http://127.0.0.1:8000/api';

// ================= LÓGICA DE INTERFAZ (UI) =================
function cambiarPantalla(pantallaId) {
    const target = document.getElementById(pantallaId);
    if (!target) return;
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    target.classList.add('active');
}

function mostrarNotificacion(mensaje, tipo = 'success') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = mensaje;
    toast.className = `show ${tipo}`;
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function actualizarMenu() {
    const token = localStorage.getItem('token_inmo360');
    const perfilStr = localStorage.getItem('perfil_inmo360');
    
    const menuPublico = document.getElementById('menu-publico');
    const menuPrivado = document.getElementById('menu-privado');

    if (!token) {
        if (menuPublico) menuPublico.style.display = 'flex';
        if (menuPrivado) menuPrivado.style.display = 'none';
        return;
    }

    if (menuPublico) menuPublico.style.display = 'none';
    if (menuPrivado) menuPrivado.style.display = 'flex';

    if (perfilStr && menuPrivado) {
        const perfil = JSON.parse(perfilStr);
        let menuHTML = `
            <li><a onclick="cambiarPantalla('screen-home')">Catálogo</a></li>
            <li><a onclick="cambiarPantalla('screen-buscar')">Filtros Avanzados</a></li>
        `;

        if (perfil.Id_Rol == 1 || perfil.Id_Rol == 2) {
            menuHTML += `<li><a onclick="mostrarNotificacion('Redirigiendo al Panel de Administración...')" style="color: var(--g5); font-weight: 800;"><i class="ti ti-dashboard"></i> Modo Admin</a></li>`;
        } else {
            menuHTML += `<li><a onclick="mostrarNotificacion('Módulo de Visitas activo. Cargando historial...')" style="color: var(--g5); font-weight: 800;"><i class="ti ti-calendar"></i> Mis Visitas</a></li>`;
        }

        menuHTML += `<li><button class="btn btn-outline" onclick="cerrarSesion()"><i class="ti ti-logout"></i> Cerrar Sesión</button></li>`;
        menuPrivado.innerHTML = menuHTML;
    }
}

// ================= LÓGICA DE AUTENTICACIÓN =================
async function iniciarSesion(e) {
    e.preventDefault();
    const correo = document.getElementById('login-correo').value;
    const pass = document.getElementById('login-pass').value;

    try {
        const response = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ Correo: correo, Contrasena: pass })
        });

        const data = await response.json();

        if (!response.ok) {
            mostrarNotificacion(data.error || 'Credenciales incorrectas.', 'error');
            return;
        }

        localStorage.setItem('token_inmo360', data.access_token);
        if (data.usuario) {
            localStorage.setItem('perfil_inmo360', JSON.stringify(data.usuario));
        }
        
        document.getElementById('form-login').reset();
        
        mostrarNotificacion(`¡Bienvenido, ${data.usuario.Nombre || 'Usuario'}!`);
        actualizarMenu();
        cambiarPantalla('screen-home');
        
        obtenerPropiedadesBD();

    } catch (error) {
        console.error("Fallo de red:", error);
        mostrarNotificacion('Error de conexión con Laravel.', 'error');
    }
}

function cerrarSesion() {
    localStorage.removeItem('token_inmo360');
    localStorage.removeItem('perfil_inmo360');
    actualizarMenu();
    cambiarPantalla('screen-home');
    const contProp = document.getElementById('contenedor-propiedades');
    if (contProp) {
        contProp.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; background: var(--white); border-radius: var(--radius); border: 1px dashed var(--border);">
                <i class="ti ti-lock" style="font-size: 3rem; color: var(--g3); margin-bottom: 1rem;"></i>
                <p style="color: var(--text2); font-weight: 600; font-size: 1.1rem;">Debes validar tu acceso para ver el portafolio inmobiliario.</p>
                <button class="btn" style="margin-top: 1rem;" onclick="cambiarPantalla('screen-login')">Ingresar ahora</button>
            </div>
        `;
    }
    mostrarNotificacion('Sesión cerrada correctamente.');
}

// ================= LÓGICA DE BASE DE DATOS (API GET) =================
async function obtenerPropiedadesBD(filtros = {}) {
    const token = localStorage.getItem('token_inmo360');
    if (!token) return;

    try {
        const parametros = new URLSearchParams();
        if (filtros.Id_Ciudad) parametros.append('Id_Ciudad', filtros.Id_Ciudad);
        if (filtros.Id_Categoria) parametros.append('Id_Categoria', filtros.Id_Categoria);

        const queryStr = parametros.toString();
        const url = `${API_BASE}/propiedades${queryStr ? '?' + queryStr : ''}`;

        const response = await fetch(url, {
            method: 'GET',
            headers: { 
                'Accept': 'application/json', 
                'Authorization': `Bearer ${token}` 
            }
        });

        if (response.status === 401 || response.status === 403) {
            cerrarSesion();
            mostrarNotificacion('Tu sesión expiró.', 'error');
            return;
        }

        const datosCrudos = await response.json();
        
        let listaFinal = [];
        if (Array.isArray(datosCrudos)) {
            listaFinal = datosCrudos;
        } else if (datosCrudos && Array.isArray(datosCrudos.data)) {
            listaFinal = datosCrudos.data;
        }

        renderizarTarjetas(listaFinal);

    } catch (error) {
        console.error("Fallo al obtener datos:", error);
    }
}

// ================= ACCIONES DE ROLES (VISITAS) =================
async function agendarVisita(idPropiedad) {
    const token = localStorage.getItem('token_inmo360');
    const mañana = new Date();
    mañana.setDate(mañana.getDate() + 1);
    const fechaStr = mañana.toISOString().split('T')[0];

    try {
        const response = await fetch(`${API_BASE}/visitas`, {
            method: 'POST',
            headers: { 
                'Accept': 'application/json', 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}` 
            },
            body: JSON.stringify({
                Id_Propiedad: idPropiedad,
                Fecha_Visita: fechaStr,
                Hora_Visita: "10:00:00",
                Estado: "Pendiente"
            })
        });

        if (response.ok) {
            mostrarNotificacion('¡Visita agendada correctamente!', 'success');
        } else {
            const errorData = await response.json();
            mostrarNotificacion(errorData.message || 'No se pudo agendar la visita.', 'error');
        }
    } catch (error) {
        console.error("Error al agendar:", error);
        mostrarNotificacion('Fallo de conexión al agendar.', 'error');
    }
}

// ================= LÓGICA DE DIBUJADO DE TARJETAS =================
function renderizarTarjetas(lista) {
    const contInicio = document.getElementById('contenedor-propiedades');
    const contBuscar = document.getElementById('contenedor-busqueda');
    const perfilStr = localStorage.getItem('perfil_inmo360');
    let idRol = 0;
    
    if (perfilStr) {
        idRol = JSON.parse(perfilStr).Id_Rol || 0;
    }
    
    const countEl = document.getElementById('contador-resultados');
    if (countEl) countEl.textContent = lista.length;

    if (lista.length === 0) {
        const mensajeVacio = `<div style="grid-column: 1/-1; text-align: center; padding: 2rem; color: var(--text2);">No hay propiedades que coincidan con estos criterios.</div>`;
        if (contInicio) contInicio.innerHTML = mensajeVacio;
        if (contBuscar) contBuscar.innerHTML = mensajeVacio;
        return;
    }

    const tarjetasHTML = lista.map(p => {
        const precio = p.Precio ? Number(p.Precio).toLocaleString() : 'A consultar';
        const img = p.Ruta_Archivo || 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?ixlib=rb-4.0.3&auto=format&fit=crop&w=600&q=80';
        
        const nombreCiudad = (p.ciudad && p.ciudad.Nombre) ? p.ciudad.Nombre : `Ciudad ID: ${p.Id_Ciudad || 'N/A'}`;
        const nombreCat = (p.categoria && p.categoria.Categoria) ? p.categoria.Categoria : `Categoría ID: ${p.Id_Categoria || 'Inmueble'}`;

        let botonesExtra = '';
        if (idRol == 1 || idRol == 2) {
            botonesExtra = `<button class="btn btn-outline" style="width: 100%; margin-top: 1rem; justify-content: center;" onclick="mostrarNotificacion('Abriendo editor...')"><i class="ti ti-edit"></i> Gestionar Propiedad</button>`;
        } else if (idRol == 3) {
            botonesExtra = `<button class="btn btn-outline" style="width: 100%; margin-top: 1rem; justify-content: center; background-color: var(--bg2);" onclick="agendarVisita(${p.Id_Propiedad || p.id})"><i class="ti ti-calendar-plus"></i> Agendar Visita</button>`;
        }

        return `
        <div class="prop-card">
            <div class="prop-img-container">
                <img src="${img}" class="prop-img" alt="Foto Propiedad">
                <div class="prop-badge">${nombreCat}</div>
            </div>
            <div class="prop-content">
                <div class="prop-price">$${precio}</div>
                <div class="prop-location"><i class="ti ti-map-pin"></i> ${nombreCiudad}</div>
                <div class="prop-features">
                    <span><i class="ti ti-bed"></i> ${p.Dormitorios || 0} Dor</span>
                    <span><i class="ti ti-bath"></i> ${p.Banos || 0} Bañ</span>
                    <span><i class="ti ti-ruler-2"></i> ${p.Superficie_M2 || 0} m²</span>
                </div>
                ${botonesExtra}
            </div>
        </div>`;
    }).join('');

    if (contInicio) contInicio.innerHTML = tarjetasHTML;
    if (contBuscar) contBuscar.innerHTML = tarjetasHTML;
}

function aplicarFiltros() {
    const filtros = {
        Id_Ciudad: document.getElementById('filtro-ciudad').value,
        Id_Categoria: document.getElementById('filtro-categoria').value
    };
    obtenerPropiedadesBD(filtros);
}

// ================= INICIALIZADOR AL CARGAR LA PÁGINA =================
window.addEventListener('DOMContentLoaded', () => {
    const formLogin = document.getElementById('form-login');
    if (formLogin) {
        formLogin.addEventListener('submit', iniciarSesion);
    }

    actualizarMenu();
    if (localStorage.getItem('token_inmo360')) {
        obtenerPropiedadesBD();
    }
});