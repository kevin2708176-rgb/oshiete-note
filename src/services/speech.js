// Reliable iPad Safari Audio Recorder (MediaRecorder) + Web Speech fallback + Japanese TTS

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/mp4', // iPadOS Safari preferred
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus'
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // ignore
    }
  }
  return '';
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function startAudioRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('NO_RECORDER');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickSupportedAudioMime();
  const options = mimeType ? { mimeType } : undefined;
  const recorder = new MediaRecorder(stream, options);
  const chunks = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  recorder.start(250);

  return {
    stop() {
      return new Promise((resolve) => {
        let settled = false;
        const finish = async () => {
          if (settled) return;
          settled = true;
          stream.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {
              // ignore
            }
          });
          if (chunks.length === 0) {
            resolve({ dataUrl: null, objectUrl: null, mimeType: mimeType || 'audio/mp4' });
            return;
          }
          const finalType = recorder.mimeType || mimeType || 'audio/mp4';
          const blob = new Blob(chunks, { type: finalType });
          const objectUrl = URL.createObjectURL(blob);
          try {
            const dataUrl = await blobToDataUrl(blob);
            resolve({ dataUrl, objectUrl, mimeType: finalType });
          } catch {
            resolve({ dataUrl: null, objectUrl, mimeType: finalType });
          }
        };

        recorder.onstop = finish;
        // Safety timeout so stop() NEVER hangs on iPad Safari
        setTimeout(finish, 900);

        try {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          } else {
            finish();
          }
        } catch {
          finish();
        }
      });
    }
  };
}

export function isSpeechRecognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createJapaneseRecognizer({ onInterim }) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return null;

  const rec = new SpeechRec();
  rec.lang = 'ja-JP';
  rec.interimResults = true;
  rec.continuous = true;

  let latestText = '';

  rec.onresult = (event) => {
    let combined = '';
    for (let i = 0; i < event.results.length; i++) {
      combined += event.results[i][0].transcript;
    }
    latestText = combined.trim();
    if (onInterim) onInterim(latestText);
  };

  rec.onerror = () => {};

  return {
    start() {
      latestText = '';
      try {
        rec.start();
      } catch {
        // ignore
      }
    },
    stop() {
      try {
        rec.stop();
      } catch {
        // ignore
      }
      return latestText;
    },
    getTranscript() {
      return latestText;
    }
  };
}

export function speakJapanese(text, enabled = true) {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ja-JP';
    utter.rate = 1.05;
    utter.pitch = 1.12;
    const voices = window.speechSynthesis.getVoices();
    const jaVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
    if (jaVoice) utter.voice = jaVoice;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore
  }
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
