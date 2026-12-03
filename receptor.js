const videoRecibido = document.getElementById('videoRecibido');
const estado = document.getElementById('estado');
const canal = new BroadcastChannel('transmision_pantalla');

let peerConnection = null;

canal.postMessage({ tipo: 'receptor-listo' });

canal.onmessage = async (event) => {
    const data = event.data;

    if (data.tipo === 'oferta') {
        if (peerConnection) peerConnection.close();
        peerConnection = new RTCPeerConnection();

        peerConnection.ontrack = async (e) => {
            videoRecibido.srcObject = e.streams[0];
            try {
                await videoRecibido.play();
            } catch (err) {
                console.warn("Reproducción automática pendiente de interacción:", err);
            }
            estado.textContent = '🔴 En vivo';
            estado.style.color = '#4ade80';
        };

        peerConnection.onicecandidate = (e) => {
            if (e.candidate) {
                canal.postMessage({ tipo: 'ice-receptor', candidate: e.candidate.toJSON() });
            }
        };

        await peerConnection.setRemoteDescription(new RTCSessionDescription(data.sdp));
        const respuesta = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(respuesta);

        canal.postMessage({ tipo: 'respuesta', sdp: respuesta });

    } else if (data.tipo === 'ice-emisor' && peerConnection) {
        await peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));

    } else if (data.tipo === 'detenido') {
        videoRecibido.srcObject = null;
        estado.textContent = 'Transmisión detenida';
        estado.style.color = '#a1a1aa';
    }
};