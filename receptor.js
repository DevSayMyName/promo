const videoRecibido = document.getElementById('videoRecibido');
const estado = document.getElementById('estado');
const videoFrame = document.getElementById('videoFrame');
const receptorMain = document.getElementById('receptorMain');
const btnZoomIn = document.getElementById('btnZoomIn');
const btnZoomOut = document.getElementById('btnZoomOut');
const btnFullscreen = document.getElementById('btnFullscreen');

let nivelZoom = 1;

btnZoomIn.addEventListener('click', () => {
    nivelZoom = Math.min(2.5, nivelZoom + 0.2);
    videoFrame.style.transform = `scale(${nivelZoom})`;
});

btnZoomOut.addEventListener('click', () => {
    nivelZoom = Math.max(0.8, nivelZoom - 0.2);
    videoFrame.style.transform = `scale(${nivelZoom})`;
});

btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
        receptorMain.requestFullscreen().catch(() => {});
    } else {
        document.exitFullscreen();
    }
});

function obtenerIdSala() {
    const hashParams = new URLSearchParams(window.location.hash.replace('#', ''));
    if (hashParams.get('sala')) return hashParams.get('sala');

    const queryParams = new URLSearchParams(window.location.search);
    if (queryParams.get('sala')) return queryParams.get('sala');

    return null;
}

const idSalaEmisor = obtenerIdSala();

if (!idSalaEmisor) {
    estado.textContent = '⚠️ Falta código de sala';
    estado.style.background = '#fee2e2';
    estado.style.color = '#991b1b';
} else {
    conectarASala(idSalaEmisor);
}

function conectarASala(idSala) {
    const peer = new Peer();

    peer.on('open', () => {
        estado.textContent = 'Conectando...';
        const conn = peer.connect(idSala);

        conn.on('error', () => {
            estado.textContent = 'Sin conexión con emisor';
            estado.style.background = '#fee2e2';
            estado.style.color = '#991b1b';
        });
    });

    peer.on('call', (call) => {
        call.answer();
        call.on('stream', async (remoteStream) => {
            videoRecibido.srcObject = remoteStream;
            try {
                await videoRecibido.play();
            } catch (e) {
                estado.textContent = '👆 Toca para ver';
                document.body.addEventListener('click', () => videoRecibido.play(), { once: true });
            }
            estado.textContent = '🟢 En vivo (HD)';
            estado.style.background = '#dcfce7';
            estado.style.color = '#166534';
        });

        call.on('close', () => {
            videoRecibido.srcObject = null;
            estado.textContent = 'Transmisión finalizada';
            estado.style.background = '#f1f5f9';
            estado.style.color = '#475569';
        });
    });

    peer.on('error', () => {
        estado.textContent = 'Enlace expirado o inválido';
        estado.style.background = '#fee2e2';
        estado.style.color = '#991b1b';
    });
}