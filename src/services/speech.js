export function isSpeechRecognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createJapaneseRecognizer({ onInterim, onFinal, onError, onEnd }) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return null;

  const rec = new SpeechRec();
  rec.lang = 'ja-JP';
  rec.interimResults = true;
  rec.continuous = true;

  let finalTranscript = '';

  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const piece = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += piece;
      } else {
        interim += piece;
      }
    }
    if (onInterim) onInterim(finalTranscript + interim);
  };

  rec.onerror = (event) => {
    if (onError) onError(event.error);
  };

  rec.onend = () => {
    if (onFinal && finalTranscript.trim()) {
      onFinal(finalTranscript.trim());
    }
    if (onEnd) onEnd();
  };

  return {
    start() {
      finalTranscript = '';
      rec.start();
    },
    stop() {
      rec.stop();
    },
    getTranscript() {
      return finalTranscript.trim();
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
    // Ignore TTS failures on restricted browsers
  }
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
