const videoRecibido = document.getElementById('videoRecibido');
const estado = document.getElementById('estado');

// Obtener el ID de sala desde la URL (?sala=xxxx)
const params = new URLSearchParams(window.location.search);
const idSalaEmisor = params.get('sala');

if (!idSalaEmisor) {
    estado.textContent = '⚠️ Falta el código de sala en el enlace.';
    estado.style.color = '#f87171';
} else {
    const peer = new Peer();

    peer.on('open', () => {
        estado.textContent = 'Conectando con la pantalla...';
        // Avisar al emisor que ya entramos a la sala
        const conn = peer.connect(idSalaEmisor);
        conn.on('error', () => {
            estado.textContent = 'No se pudo conectar. Verifica que la transmisión siga activa.';
        });
    });

    // Recibir la llamada de video con el recorte
    peer.on('call', (call) => {
        call.answer(); // Responder sin enviar cámara/micrófono propio
        call.on('stream', async (remoteStream) => {
            videoRecibido.srcObject = remoteStream;
            try {
                await videoRecibido.play();
            } catch (e) {
                // En móviles, si bloquea autoplay, agregar botón de play
                estado.textContent = 'Toca la pantalla para ver el video';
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
}