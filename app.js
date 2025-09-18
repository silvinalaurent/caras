const videoElement = document.getElementById('webcam');
const statusElement = document.getElementById('status');
const legajoInput = document.getElementById('legajo');
const claveInput = document.getElementById('clave');
const confirmButton = document.getElementById('confirmBtn');
const canvasElement = document.getElementById('canvas');
const canvasCtx = canvasElement.getContext('2d');
const formContainer = document.getElementById('formContainer');
const videoContainer = document.getElementById('videoContainer');
const messageElement = document.getElementById('message');

let faceDetector;
let runningMode = 'VIDEO';
let lastVideoTime = -1;
let cameraStream = null; // Para guardar el stream de la cámara
let faceDetected = false; // Bandera para controlar si ya se detectó una cara
let capturingPhoto = false; // Bandera para evitar múltiples capturas

// 1. Inicializa el detector de caras de MediaPipe
async function createFaceDetector() {
  statusElement.textContent = "Cargando modelo de detección de caras...";
  try {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
    );
    
    faceDetector = await FaceDetector.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`,
        delegate: "GPU"
      },
      runningMode: runningMode
    });
    console.log("Detector de caras cargado.");
    statusElement.textContent = "Modelo de detección cargado. Ingresa tus datos.";
    confirmButton.disabled = false; // Habilita el botón una vez que el detector está listo
  } catch (error) {
    statusElement.textContent = "Error al cargar el modelo de detección. Intenta de nuevo más tarde.";
    console.error("Error al cargar el detector de caras:", error);
  }
}

// 2. Inicia la cámara y la muestra en el elemento de video.
async function startCamera() {
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: true });
      videoElement.srcObject = cameraStream;
      // Espera a que el video se cargue para asegurar que tiene dimensiones.
      await new Promise((resolve) => {
        videoElement.onloadedmetadata = () => {
          canvasElement.width = videoElement.videoWidth;
          canvasElement.height = videoElement.videoHeight;
          resolve();
        };
      });
      videoElement.play();
      // Solo empezamos a predecir si la cámara está activa y el detector listo.
      if (faceDetector) {
        predictWebcam();
      }
      statusElement.textContent = "Cámara activa. Por favor, mira a la cámara.";
    } catch (error) {
      statusElement.textContent = "No se pudo acceder a la cámara. Asegúrate de dar permiso.";
      console.error("Error al acceder a la cámara:", error);
      stopCamera(); // Detener la cámara si hay un error
    }
  } else {
    statusElement.textContent = "Tu navegador no soporta el acceso a la cámara.";
    console.error("getUserMedia() no es soportado por este navegador.");
  }
}

// Detiene el stream de la cámara
function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    videoElement.srcObject = null;
    cameraStream = null;
  }
  window.cancelAnimationFrame(predictWebcam); // Asegúrate de detener el bucle de predicción
}

// 3. Bucle de predicción
function predictWebcam() {
  if (!faceDetector || !videoElement.srcObject) {
    // Si el detector no está listo o la cámara no está activa, no hacemos nada.
    return; 
  }

  let nowInMs = performance.now();
  if (lastVideoTime !== videoElement.currentTime) {
    lastVideoTime = videoElement.currentTime;
    
    const detections = faceDetector.detectForVideo(videoElement, nowInMs);
    
    if (!faceDetected && detections.detections.length > 0) {
      // Cara detectada por primera vez
      faceDetected = true;
      statusElement.textContent = "¡Cara detectada! Tomando foto...";
      messageElement.textContent = "¡Cara detectada! Tomando foto...";
      console.log("Cara detectada!");
      if (!capturingPhoto) {
          capturePhoto(); // Captura la foto solo si no se está capturando ya
      }
    } else if (faceDetected && detections.detections.length === 0) {
        // La cara se fue después de haber sido detectada
        faceDetected = false; // Resetea la bandera
        statusElement.textContent = "No hay caras detectadas. Por favor, mira a la cámara.";
        messageElement.textContent = "No hay caras detectadas. Por favor, mira a la cámara.";
    } else if (!faceDetected && detections.detections.length === 0) {
        // No hay caras y nunca se ha detectado una
        statusElement.textContent = "No hay caras detectadas. Por favor, mira a la cámara.";
        messageElement.textContent = "No hay caras detectadas. Por favor, mira a la cámara.";
    }
  }
  // Dibuja las detecciones para visualización (opcional)
  drawDetections(detections);

  // Sigue llamando a la función para procesar el siguiente fotograma
  // Solo si la cámara aún está activa.
  if (videoElement.srcObject) { 
    window.requestAnimationFrame(predictWebcam);
  }
}

// Función para dibujar las detecciones (útil para depuración o UI)
function drawDetections(detections) {
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    // Dibuja el frame de video en el canvas
    canvasCtx.drawImage(videoElement, 0, 0, canvasElement.width, canvasElement.height);

    if (detections && detections.detections.length > 0) {
        detections.detections.forEach(detection => {
            // Dibuja el bounding box de la cara
            const bbox = detection.boundingBox;
            canvasCtx.strokeStyle = 'red';
            canvasCtx.lineWidth = 2;
            canvasCtx.strokeRect(bbox.originX, bbox.originY, bbox.width, bbox.height);

            // Opcional: dibujar los puntos clave de la cara
            if (detection.keypoints) {
                detection.keypoints.forEach(kp => {
                    canvasCtx.beginPath();
                    canvasCtx.arc(kp.x, kp.y, 3, 0, 2 * Math.PI);
                    canvasCtx.fillStyle = 'blue';
                    canvasCtx.fill();
                });
            }
        });
    }
}


// Función para capturar la foto
function capturePhoto() {
  if (capturingPhoto || !videoElement.srcObject || !faceDetected) {
    return; // Evita capturas múltiples o si no hay cara
  }
  capturingPhoto = true;

  // Dibujar el fotograma actual del video en el canvas
  canvasCtx.drawImage(videoElement, 0, 0, canvasElement.width, canvasElement.height);
  
  // Obtener la imagen como un Data URL (base64)
  const imageDataURL = canvasElement.toDataURL('image/jpeg'); 
  
  // Aquí es donde enviarías la imagen y los datos al servidor
  sendDataToServer(imageDataURL, legajoInput.value, claveInput.value);

  stopCamera(); // Detiene la cámara después de tomar la foto
  capturingPhoto = false; // Restablecer la bandera
}

// Función para enviar los datos al servidor (SIMULADO)
function sendDataToServer(imageData, legajo, clave) {
  messageElement.textContent = "Enviando datos al servidor...";
  console.log("Simulando envío de datos:", { legajo, clave, imageData: imageData.substring(0, 50) + "..." });

  // Aquí iría tu llamada AJAX (fetch o XMLHttpRequest) a tu backend
  // Ejemplo:
  /*
  fetch('/api/registro-asistencia', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      legajo: legajo,
      clave: clave,
      foto: imageData, // Imagen en base64
    }),
  })
  .then(response => response.json())
  .then(data => {
    console.log('Respuesta del servidor:', data);
    messageElement.textContent = "Registro exitoso. ¡Bienvenido!"; // O mensaje de error
    // Puedes redirigir o limpiar el formulario aquí
  })
  .catch((error) => {
    console.error('Error al enviar datos:', error);
    messageElement.textContent = "Error en el registro. Intenta de nuevo.";
  });
  */

  // SIMULACIÓN DE RESPUESTA DEL SERVIDOR
  setTimeout(() => {
    messageElement.textContent = `¡Registro exitoso para legajo ${legajo}! La foto ha sido enviada.`;
    console.log("Registro simulado exitoso.");
    // Opcional: limpiar campos y ocultar video, mostrar formulario de nuevo
    legajoInput.value = '';
    claveInput.value = '';
    formContainer.style.display = 'block';
    videoContainer.style.display = 'none';
    messageElement.style.color = 'green';
    statusElement.textContent = "Modelo de detección cargado. Ingresa tus datos.";
  }, 3000);
}

// Event listener para el botón de confirmar
confirmButton.addEventListener('click', () => {
  const legajo = legajoInput.value;
  const clave = claveInput.value;

  if (!legajo || !clave) {
    messageElement.textContent = "Por favor, ingresa tu legajo y clave.";
    messageElement.style.color = 'red';
    return;
  }
  messageElement.style.color = 'black'; // Restablecer color del mensaje

  // Oculta el formulario y muestra la sección de la cámara
  formContainer.style.display = 'none';
  videoContainer.style.display = 'block';
  messageElement.textContent = "Activando cámara...";
  
  faceDetected = false; // Resetear bandera de detección
  capturingPhoto = false; // Resetear bandera de captura

  startCamera(); // Inicia la cámara y el bucle de detección
});


// Llama a la función principal al cargar la página para inicializar el detector
document.addEventListener('DOMContentLoaded', createFaceDetector);