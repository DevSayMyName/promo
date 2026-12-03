const videoRecibido = document.getElementById('videoRecibido');
const estado = document.getElementById('estado');

function obtenerIdSala() {
    const hashParams = new URLSearchParams(window.location.hash.replace('#', ''));
    if (hashParams.get('sala')) return hashParams.get('sala');

    const queryParams = new URLSearchParams(window.location.search);
    if (queryParams.get('sala')) return queryParams.get('sala');

    return null;
}

const idSalaEmisor = obtenerIdSala();

if (!idSalaEmisor) {
    estado.innerHTML = `
        ⚠️ Falta el código de sala. Abre el enlace completo generado en <b>index.html</b> 
        (debe terminar en <code>#sala=sala-xxxxxxx</code>).
    `;
    estado.style.color = '#f87171';
} else {
    conectarASala(idSalaEmisor);
}

function conectarASala(idSala) {
    const peer = new Peer();

    peer.on('open', () => {
        estado.textContent = `Conectando con ${idSala}...`;
        const conn = peer.connect(idSala);

        conn.on('error', () => {
            estado.textContent = 'No se pudo conectar. Verifica que la transmisión siga activa en el otro dispositivo.';
            estado.style.color = '#f87171';
        });
    });

    peer.on('call', (call) => {
        call.answer();
        call.on('stream', async (remoteStream) => {
            videoRecibido.srcObject = remoteStream;
            try {
                await videoRecibido.play();
            } catch (e) {
                estado.textContent = '👆 Toca la pantalla para activar el video';
                document.body.addEventListener('click', () => videoRecibido.play(), { once: true });
            }
            estado.textContent = '🔴 En vivo';
            estado.style.color = '#4ade80';
        });

        call.on('close', () => {
            videoRecibido.srcObject = null;
            estado.textContent = 'La transmisión ha finalizado';
            estado.style.color = '#a1a1aa';
        });
    });

    peer.on('error', () => {
        estado.textContent = 'Error de conexión: verifica que el enlace sea el más reciente.';
        estado.style.color = '#f87171';
    });
}