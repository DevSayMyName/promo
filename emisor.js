const btnCapturar = document.getElementById('btnCapturar');
const btnMostrar = document.getElementById('btnMostrar');
const btnDetener = document.getElementById('btnDetener');
const estadoPaso = document.getElementById('estadoPaso');

const workspace = document.getElementById('workspace');
const videoFuente = document.getElementById('videoFuente');
const capaDibujo = document.getElementById('capaDibujo');
const guiaTexto = document.getElementById('guiaTexto');
const selectorBox = document.getElementById('selectorBox');
const canvas = document.getElementById('canvasRecorte');
const ctx = canvas.getContext('2d');

const canal = new BroadcastChannel('transmision_pantalla');
let peerConnection = null;
let streamPantalla = null;
let timerId = null;
let transmitiendo = false;
let ventanaPersonal = null;

let seleccion = null;
let dibujando = false;
let inicioX = 0, inicioY = 0;

// 1. Elegir pestaña o pantalla
btnCapturar.addEventListener('click', async () => {
    try {
        streamPantalla = await navigator.mediaDevices.getDisplayMedia({
            video: { cursor: "always", frameRate: 30 },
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

        estadoPaso.innerHTML = 'Paso 2: <b>Arrastra el mouse sobre el video</b> para encerrar lo que quieres mostrar. Luego haz clic en el botón verde <b>"2. Mostrar en personal.html"</b>.';
        estadoPaso.style.borderLeftColor = '#eab308';

        streamPantalla.getVideoTracks()[0].onended = detenerTodo;
    } catch (err) {
        console.error(err);
    }
});

// 2. Seleccionar área con el mouse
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
        btnMostrar.disabled = false; // Se activa el botón verde en cuanto dibujas un área
    }
});

window.addEventListener('mouseup', () => {
    dibujando = false;
});

// 3. Al darle a "Mostrar", abre personal.html (si no está abierto) y transmite de una vez
btnMostrar.addEventListener('click', () => {
    if (!seleccion || !streamPantalla) return;

    transmitiendo = true;
    estadoPaso.innerHTML = '🔴 <b>Transmitiendo en vivo</b> el recuadro seleccionado hacia <i>personal.html</i>.';
    estadoPaso.style.borderLeftColor = '#22c55e';

    iniciarBucleVideo();

    // Abre personal.html automáticamente si no está abierto o lo enfoca
    if (!ventanaPersonal || ventanaPersonal.closed) {
        ventanaPersonal = window.open('personal.html', 'PersonalView');
    } else {
        ventanaPersonal.focus();
        iniciarWebRTC();
    }
});

function iniciarBucleVideo() {
    if (timerId) clearInterval(timerId);

    const dibujarFrame = () => {
        if (!streamPantalla || !seleccion) return;
        if (videoFuente.readyState >= 2) {
            const escalaX = videoFuente.videoWidth / videoFuente.clientWidth;
            const escalaY = videoFuente.videoHeight / videoFuente.clientHeight;

            const sx = Math.floor(seleccion.x * escalaX);
            const sy = Math.floor(seleccion.y * escalaY);
            const sw = Math.floor(seleccion.w * escalaX);
            const sh = Math.floor(seleccion.h * escalaY);

            if (sw > 0 && sh > 0) {
                if (canvas.width !== sw || canvas.height !== sh) {
                    canvas.width = sw;
                    canvas.height = sh;
                }
                ctx.drawImage(videoFuente, sx, sy, sw, sh, 0, 0, sw, sh);
            }
        }
    };

    dibujarFrame();
    timerId = setInterval(dibujarFrame, 33);
}

async function iniciarWebRTC() {
    if (peerConnection) peerConnection.close();
    peerConnection = new RTCPeerConnection();

    const streamCanvas = canvas.captureStream(30);
    streamCanvas.getTracks().forEach(track => {
        peerConnection.addTrack(track, streamCanvas);
    });

    peerConnection.onicecandidate = (e) => {
        if (e.candidate) {
            canal.postMessage({ tipo: 'ice-emisor', candidate: e.candidate.toJSON() });
        }
    };

    const oferta = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(oferta);
    canal.postMessage({ tipo: 'oferta', sdp: oferta });
}

canal.onmessage = async (event) => {
    const data = event.data;
    if (data.tipo === 'receptor-listo' && transmitiendo) {
        iniciarWebRTC();
    } else if (data.tipo === 'respuesta' && peerConnection) {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(data.sdp));
    } else if (data.tipo === 'ice-receptor' && peerConnection) {
        await peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
    }
};

btnDetener.addEventListener('click', detenerTodo);

function detenerTodo() {
    transmitiendo = false;
    if (streamPantalla) streamPantalla.getTracks().forEach(t => t.stop());
    if (timerId) clearInterval(timerId);
    if (peerConnection) peerConnection.close();

    streamPantalla = null;
    seleccion = null;
    videoFuente.srcObject = null;
    workspace.style.display = 'none';
    selectorBox.style.display = 'none';

    btnCapturar.disabled = false;
    btnMostrar.disabled = true;
    btnDetener.disabled = true;

    estadoPaso.innerHTML = 'Paso 1: Haz clic en <b>"1. Elegir Pestaña/Pantalla"</b> para cargar la vista previa aquí abajo.';
    estadoPaso.style.borderLeftColor = '#3b82f6';

    canal.postMessage({ tipo: 'detenido' });
}