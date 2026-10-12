
export {};

declare global {
  interface VoiceRecognitionAlternative {
    readonly transcript: string;
    readonly confidence: number;
  }

  interface VoiceRecognitionResult {
    readonly isFinal: boolean;
    readonly length: number;
    [index: number]: VoiceRecognitionAlternative;
  }

  interface VoiceRecognitionResultList {
    readonly length: number;
    [index: number]: VoiceRecognitionResult;
  }

  interface VoiceRecognitionEvent extends Event {
    readonly results: VoiceRecognitionResultList;
  }

  interface VoiceRecognitionErrorEvent extends Event {
    readonly error: string;
  }

  interface VoiceRecognitionInstance {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((event: VoiceRecognitionEvent) => void) | null;
    onerror: ((event: VoiceRecognitionErrorEvent) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
  }

  interface Window {
    SpeechRecognition?: new () => VoiceRecognitionInstance;
    webkitSpeechRecognition?: new () => VoiceRecognitionInstance;
  }
}
