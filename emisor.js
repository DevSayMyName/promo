const btnCapturar = document.getElementById('btnCapturar');
const btnMostrar = document.getElementById('btnMostrar');
const btnDetener = document.getElementById('btnDetener');
const btnCopiar = document.getElementById('btnCopiar');
const panelCompartir = document.getElementById('panelCompartir');
const linkCompartir = document.getElementById('linkCompartir');
const estadoPaso = document.getElementById('estadoPaso');

const workspace = document.getElementById('workspace');
const videoFuente = document.getElementById('videoFuente');
const capaDibujo = document.getElementById('capaDibujo');
const guiaTexto = document.getElementById('guiaTexto');
const selectorBox = document.getElementById('selectorBox');
const canvas = document.getElementById('canvasRecorte');
const ctx = canvas.getContext('2d', { alpha: false });

let peer = null;
let miIdSala = null;
let streamPantalla = null;
let streamCanvas = null;
let timerId = null;
let conexionesActivas = [];

let seleccion = null;
let dibujando = false;
let inicioX = 0, inicioY = 0;

const idGenerado = 'sala-' + Math.random().toString(36).substring(2, 9);

function iniciarPeer() {
    peer = new Peer(idGenerado);

    peer.on('open', (id) => {
        miIdSala = id;
        actualizarUrlCompartir();
    });

    peer.on('connection', (conn) => {
        conn.on('open', () => {
            if (streamCanvas) {
                const llamada = peer.call(conn.peer, streamCanvas);
                conexionesActivas.push(llamada);

                // Forzar alto bitrate (6 Mbps) en WebRTC para evitar pixelado
                subirCalidadWebRTC(llamada);

                estadoPaso.innerHTML = '🟢 <b>¡Dispositivo conectado!</b> Transmitiendo recorte en alta definición.';
            }
        });
    });

    peer.on('error', (err) => {
        console.error('Error PeerJS:', err);
    });
}

// Aumenta el límite de ancho de banda de WebRTC para que los textos se lean nítidos
function subirCalidadWebRTC(llamada) {
    const pc = llamada.peerConnection;
    if (!pc) return;

    const aplicarBitrate = () => {
        pc.getSenders().forEach(async (sender) => {
            if (sender.track && sender.track.kind === 'video') {
                const params = sender.getParameters();
                if (!params.encodings) params.encodings = [{}];
                params.encodings[0].maxBitrate = 6_000_000; // 6 Mbps
                params.encodings[0].scaleResolutionDownBy = 1.0; // No reducir resolución
                params.degradationPreference = 'maintain-resolution'; // Priorizar nitidez sobre FPS
                try {
                    await sender.setParameters(params);
                } catch (e) {
                    console.warn('No se pudo ajustar bitrate:', e);
                }
            }
        });
    };

    pc.addEventListener('iceconnectionstatechange', () => {
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
            aplicarBitrate();
        }
    });
    setTimeout(aplicarBitrate, 1000);
}

function actualizarUrlCompartir() {
    const url = new URL('personal.html', window.location.href);
    url.hash = `sala=${miIdSala || idGenerado}`;
    linkCompartir.value = url.href;
}

iniciarPeer();
actualizarUrlCompartir();

btnCopiar.addEventListener('click', () => {
    actualizarUrlCompartir();
    linkCompartir.select();
    navigator.clipboard.writeText(linkCompartir.value);
    btnCopiar.textContent = '¡Copiado!';
    setTimeout(() => btnCopiar.textContent = 'Copiar enlace', 2000);
});

btnCapturar.addEventListener('click', async () => {
    try {
        streamPantalla = await navigator.mediaDevices.getDisplayMedia({
            video: {
                cursor: "always",
                width: { ideal: 1920, max: 3840 },
                height: { ideal: 1080, max: 2160 },
                frameRate: { ideal: 30, max: 60 }
            },
            audio: false
        });

        videoFuente.srcObject = streamPantalla;
        workspace.style.display = 'inline-block';
        guiaTexto.style.display = 'block';
        selectorBox.style.display = 'none';
        seleccion = null;

        btnCapturar.disabled = true;
        btnMostrar.disabled = true;
        btnDetener.disabled = false;

        estadoPaso.innerHTML = 'Paso 2: <b>Arrastra el mouse sobre el video</b> para encerrar lo que quieres mostrar. Luego haz clic en <b>"2. Iniciar Transmisión"</b>.';
        estadoPaso.style.borderLeftColor = '#eab308';

        streamPantalla.getVideoTracks()[0].onended = detenerTodo;
    } catch (err) {
        console.error(err);
    }
});

capaDibujo.addEventListener('mousedown', (e) => {
    if (!streamPantalla) return;
    const rect = capaDibujo.getBoundingClientRect();
    inicioX = e.clientX - rect.left;
    inicioY = e.clientY - rect.top;
    dibujando = true;

    guiaTexto.style.display = 'none';
    selectorBox.style.left = `${inicioX}px`;
    selectorBox.style.top = `${inicioY}px`;
    selectorBox.style.width = '0px';
    selectorBox.style.height = '0px';
    selectorBox.style.display = 'block';
});

capaDibujo.addEventListener('mousemove', (e) => {
    if (!dibujando) return;
    const rect = capaDibujo.getBoundingClientRect();
    const actualX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const actualY = Math.max(0, Math.min(e.clientY - rect.top, rect.height));

    const x = Math.min(inicioX, actualX);
    const y = Math.min(inicioY, actualY);
    const w = Math.abs(actualX - inicioX);
    const h = Math.abs(actualY - inicioY);

    selectorBox.style.left = `${x}px`;
    selectorBox.style.top = `${y}px`;
    selectorBox.style.width = `${w}px`;
    selectorBox.style.height = `${h}px`;

    if (w > 15 && h > 15) {
        seleccion = { x, y, w, h };
        btnMostrar.disabled = false;
    }
});

window.addEventListener('mouseup', () => {
    dibujando = false;
});

btnMostrar.addEventListener('click', () => {
    if (!seleccion || !streamPantalla) return;

    iniciarBucleVideo();
    streamCanvas = canvas.captureStream(30);

    // Indicar al codificador de video que el contenido tiene texto/detalles finos
    const videoTrack = streamCanvas.getVideoTracks()[0];
    if (videoTrack && 'contentHint' in videoTrack) {
        videoTrack.contentHint = 'detail';
    }

    actualizarUrlCompartir();

    panelCompartir.style.display = 'flex';
    btnMostrar.disabled = true;
    estadoPaso.innerHTML = '📡 <b>Listo para transmitir en HD.</b> Copia el enlace azul de arriba y ábrelo en el otro dispositivo.';
    estadoPaso.style.borderLeftColor = '#22c55e';
});

function iniciarBucleVideo() {
    if (timerId) clearInterval(timerId);

    const dibujarFrame = () => {
        if (!streamPantalla || !seleccion) return;
        if (videoFuente.readyState >= 2) {
            const escalaX = videoFuente.videoWidth / videoFuente.clientWidth;
            const escalaY = videoFuente.videoHeight / videoFuente.clientHeight;

            const sx = Math.round(seleccion.x * escalaX);
            const sy = Math.round(seleccion.y * escalaY);
            // Asegurar dimensiones pares para que los códecs H.264/VP8 no difuminen bordes
            const sw = Math.floor((seleccion.w * escalaX) / 2) * 2;
            const sh = Math.floor((seleccion.h * escalaY) / 2) * 2;

            if (sw > 0 && sh > 0) {
                if (canvas.width !== sw || canvas.height !== sh) {
                    canvas.width = sw;
                    canvas.height = sh;
                }
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(videoFuente, sx, sy, sw, sh, 0, 0, sw, sh);
            }
        }
    };

    dibujarFrame();
    timerId = setInterval(dibujarFrame, 33);
}

btnDetener.addEventListener('click', detenerTodo);

function detenerTodo() {
    if (streamPantalla) streamPantalla.getTracks().forEach(t => t.stop());
    if (timerId) clearInterval(timerId);
    conexionesActivas.forEach(call => call.close());
    conexionesActivas = [];

    streamPantalla = null;
    streamCanvas = null;
    seleccion = null;
    videoFuente.srcObject = null;
    workspace.style.display = 'none';
    selectorBox.style.display = 'none';
    panelCompartir.style.display = 'none';

    btnCapturar.disabled = false;
    btnMostrar.disabled = true;
    btnDetener.disabled = true;

    estadoPaso.innerHTML = 'Paso 1: Haz clic en <b>"1. Elegir Pestaña/Pantalla"</b> para cargar la vista previa aquí abajo.';
    estadoPaso.style.borderLeftColor = '#3b82f6';
}