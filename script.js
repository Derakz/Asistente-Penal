// ==========================================
// 1. CONFIGURACIÓN Y SEGURIDAD
// ==========================================
let API_KEY = localStorage.getItem('gemini_key');
let bibliotecaActual = []; 
let libroActivo = 'penal'; 

if (!API_KEY) {
    API_KEY = prompt("🔐 LexAI: Ingresa tu API Key de Gemini:");
    if (API_KEY) localStorage.setItem('gemini_key', API_KEY.trim());
}

// ==========================================
// 2. MOTOR DE CARGA DE ARCHIVOS
// ==========================================

async function cargarLibro(tipo) {
    const viewer = document.getElementById('law-viewer');
    viewer.innerHTML = `<div style="padding:20px; color:#666;">Cargando base de datos de ${tipo.toUpperCase()}...</div>`;
    
    // Aquí registramos la nueva Ley 30096
    const archivos = {
        'penal': './codigo_penal_full.json',
        'ncpp': './codigo_procesal_penal.json',
        'ley30096': './Ley_30096_Delitos_Informaticos.json' 
    };

    try {
        const response = await fetch(archivos[tipo]);
        if (!response.ok) throw new Error(`No se pudo cargar el archivo: ${tipo}`);
        
        bibliotecaActual = await response.json();
        libroActivo = tipo;
        
        // UI: Actualizar botones activos
        document.querySelectorAll('.btn-law').forEach(b => b.classList.remove('active'));
        
        // Mapeo dinámico para resaltar el botón correcto
        const mapBotones = { 
            'penal': 'btn-penal', 
            'ncpp': 'btn-ncpp', 
            'ley30096': 'btn-30096' 
        };
        
        const btnElement = document.getElementById(mapBotones[tipo]);
        if(btnElement) btnElement.classList.add('active');
        
        renderArticulos(bibliotecaActual.slice(0, 50));
        document.getElementById('status-ia').innerText = `Consultando: ${tipo.toUpperCase()}`;
    } catch (e) {
        viewer.innerHTML = `<p style="padding:20px; color:red">⚠️ Error: El archivo JSON no existe o tiene errores.</p>`;
    }
}

function renderArticulos(lista) {
    const viewer = document.getElementById('law-viewer');
    viewer.innerHTML = lista.map(art => `
        <div class="art-block">
            <strong>Art. ${art.id} - ${art.titulo || ''}</strong>
            <p>${art.contenido}</p>
        </div>
    `).join('');
}

function filtrarBiblioteca() {
    const term = document.getElementById('art-search').value.toLowerCase();
    const filtrados = bibliotecaActual.filter(a => 
        a.id.toString().includes(term) || 
        (a.titulo && a.titulo.toLowerCase().includes(term)) ||
        a.contenido.toLowerCase().includes(term)
    );
    renderArticulos(filtrados.slice(0, 50));
}

// ==========================================
// 3. ASISTENTE IA (MOTOR DE BÚSQUEDA UNIVERSAL)
// ==========================================

async function askAI() {
    const input = document.getElementById('user-query');
    const query = input.value.trim();
    if (!query || !API_KEY) return;

    const chat = document.getElementById('chat-window');
    chat.innerHTML += `<div class="msg user">${query}</div>`;
    
    const typingId = "typing-" + Date.now();
    chat.innerHTML += `<div id="${typingId}" class="msg system"><em>LexAI consultando ${libroActivo.toUpperCase()}...</em></div>`;
    input.value = '';
    chat.scrollTop = chat.scrollHeight;

    // --- LÓGICA DE BÚSQUEDA UNIVERSAL ---
    const queryMin = query.toLowerCase();
    // Filtramos palabras vacías y nos quedamos con conceptos clave
    const palabrasClave = queryMin.split(' ').filter(p => p.length > 3);
    
    let resultados = bibliotecaActual.filter(a => {
        const idArt = a.id.toString().toLowerCase();
        const tituloArt = (a.titulo || "").toLowerCase();
        const contenidoArt = a.contenido.toLowerCase();

        // 1. Prioridad: Coincidencia por ID (ej: "Art. 2")
        if (idArt === queryMin || queryMin.includes(`artículo ${idArt}`)) return true;

        // 2. Prioridad: Palabras clave en el TÍTULO (ej: "Fraude", "Hacking")
        const tituloMatch = palabrasClave.some(p => tituloArt.includes(p));
        if (tituloMatch) return true;

        // 3. Prioridad: Presencia de palabras en el CONTENIDO
        return palabrasClave.every(p => contenidoArt.includes(p));
    });

    // Ordenamos: Lo que coincida en el título siempre va arriba
    resultados.sort((a, b) => {
        const aEnTitulo = palabrasClave.some(p => (a.titulo || "").toLowerCase().includes(p));
        const bEnTitulo = palabrasClave.some(p => (b.titulo || "").toLowerCase().includes(p));
        return bEnTitulo - aEnTitulo;
    });

    const contexto = resultados.slice(0, 10)
        .map(a => `[ARTÍCULO ${a.id}]: ${a.titulo}\n${a.contenido}`)
        .join("\n\n---\n\n");

    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${API_KEY}`;
        const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: `Eres un experto legal en el ${libroActivo.toUpperCase()} de Perú.
                        INSTRUCCIONES:
                        - Usa EXCLUSIVAMENTE el CONTEXTO proporcionado abajo.
                        - Cita siempre el número de artículo.
                        - Si el contexto tiene la respuesta, no digas que falta información.
                        - Formatea la respuesta para que sea fácil de leer.

                        CONTEXTO LEGAL:
                        ${contexto || "No se encontraron artículos que coincidan exactamente."}

                        PREGUNTA: ${query}`
                    }]
                }]
            })
        });

        const data = await resp.json();
        if (data.error) throw new Error(data.error.message);

        let textoIA = data.candidates[0].content.parts[0].text;
        
        // Formateo de texto
        textoIA = textoIA.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        textoIA = textoIA.replace(/\n/g, '<br>');
        textoIA = textoIA.replace(/^- (.*)/gm, '• $1');

        document.getElementById(typingId).innerHTML = textoIA;
        chat.scrollTop = chat.scrollHeight;

    } catch (err) {
        document.getElementById(typingId).innerHTML = `<span style="color:red">⚠️ Error: ${err.message}</span>`;
    }
}

// ==========================================
// 4. INICIALIZACIÓN Y EVENTOS
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    const queryInput = document.getElementById('user-query');
    if (queryInput) {
        queryInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') askAI();
        });
    }
    // Carga por defecto
    cargarLibro('penal');
});

function showTab(tabId, el) {
    document.querySelectorAll('.tab-content').forEach(s => s.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    el.classList.add('active');
}