import { useState, useRef, useEffect } from 'react';
import { 
  Mic, 
  Check, 
  X, 
  MicOff,
  Globe,
  ChevronDown
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

// Supported speech input options (English only)
const SUPPORTED_LANGUAGES = [
  { code: 'en-US', label: 'English (US / Global)', short: 'English (US)', speechLang: 'en-US' },
  { code: 'en-IN', label: 'English (India)', short: 'English (India)', speechLang: 'en-IN' },
  { code: 'en-GB', label: 'English (UK)', short: 'English (UK)', speechLang: 'en-GB' },
];

export default function VoiceInputButton({ 
  input = '', 
  setInput, 
  isListening: controlledIsListening, 
  onListeningChange, 
  inputRef,
  onTranscript, 
  disabled = false 
}) {
  const [internalIsListening, setInternalIsListening] = useState(false);
  const isListening = controlledIsListening !== undefined ? controlledIsListening : internalIsListening;

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [permissionError, setPermissionError] = useState(null);

  // English dialect selection
  const [selectedLang, setSelectedLang] = useState(() => {
    try {
      const saved = localStorage.getItem('kodi_voice_input_lang');
      if (saved && (saved === 'en-US' || saved === 'en-IN' || saved === 'en-GB')) {
        return saved;
      }
      return 'en-US';
    } catch {
      return 'en-US';
    }
  });
  const [showLangMenu, setShowLangMenu] = useState(false);
  const langMenuRef = useRef(null);

  // Recognition and session references
  const recognitionRef = useRef(null);
  const restartTimerRef = useRef(null);
  const speakingTimeoutRef = useRef(null);
  const isListeningRef = useRef(false);

  // Speech tracking references:
  // - previousInputRef: saves text before mic was clicked (restored on Cancel X)
  // - accumulatedSpeechRef: finalized phrases preserved across auto-restarts (enables UNLIMITED dictation)
  // - currentSessionFinalRef: finalized phrases in active recognition session
  // - currentInterimRef: in-progress words currently being spoken
  const previousInputRef = useRef('');
  const accumulatedSpeechRef = useRef('');
  const currentSessionFinalRef = useRef('');
  const currentInterimRef = useRef('');
  const liveTranscriptRef = useRef('');

  const updateListeningState = (val) => {
    isListeningRef.current = val;
    setInternalIsListening(val);
    if (onListeningChange) {
      onListeningChange(val);
    }
  };

  // Close language dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target)) {
        setShowLangMenu(false);
      }
    };
    if (showLangMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showLangMenu]);

  // Teardown helper for recognition instance
  const cleanRecognition = () => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (speakingTimeoutRef.current) {
      clearTimeout(speakingTimeoutRef.current);
      speakingTimeoutRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onstart = null;
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }
    setIsSpeaking(false);
  };

  // Completely cancel voice listening and revert to previous input
  const handleCancelListening = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    updateListeningState(false);
    cleanRecognition();

    // Revert to original input before voice session started
    if (inputRef?.current) {
      inputRef.current.value = previousInputRef.current;
    }
    if (setInput) {
      setInput(previousInputRef.current);
    }

    accumulatedSpeechRef.current = '';
    currentSessionFinalRef.current = '';
    currentInterimRef.current = '';
    liveTranscriptRef.current = '';
    setShowLangMenu(false);

    setTimeout(() => {
      if (inputRef?.current) {
        inputRef.current.focus();
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange?.(len, len);
      }
    }, 50);
  };

  // Cleanup on unmount only
  useEffect(() => {
    return () => {
      isListeningRef.current = false;
      cleanRecognition();
    };
  }, []);

  // Self-healing, continuous SpeechRecognition loop for UNLIMITED dictation
  const createAndStartRecognition = () => {
    if (!isListeningRef.current) return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    // Detach and clean up old instance cleanly
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }

    const langConfig = SUPPORTED_LANGUAGES.find(l => l.code === selectedLang) || SUPPORTED_LANGUAGES[0];
    const recognition = new SpeechRecognition();
    recognition.lang = langConfig.speechLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      updateListeningState(true);
    };

    recognition.onresult = (event) => {
      setIsSpeaking(true);
      if (speakingTimeoutRef.current) clearTimeout(speakingTimeoutRef.current);
      speakingTimeoutRef.current = setTimeout(() => setIsSpeaking(false), 900);

      let sessionFinal = '';
      let sessionInterim = '';

      // Iterating all results in the current session avoids word duplication
      for (let i = 0; i < event.results.length; ++i) {
        const res = event.results[i];
        if (res && res[0]) {
          const phrase = res[0].transcript.trim();
          if (res.isFinal) {
            sessionFinal += (sessionFinal ? ' ' : '') + phrase;
          } else {
            sessionInterim += (sessionInterim ? ' ' : '') + phrase;
          }
        }
      }

      currentSessionFinalRef.current = sessionFinal;
      currentInterimRef.current = sessionInterim;

      // Full live speech across all previous sessions + current session final + interim
      const fullSpeech = [
        accumulatedSpeechRef.current,
        sessionFinal,
        sessionInterim
      ].filter(Boolean).join(' ').trim();

      liveTranscriptRef.current = fullSpeech;

      // 0ms instant DOM update to textarea for lightning-fast visual feedback
      if (inputRef?.current) {
        inputRef.current.value = fullSpeech;
        inputRef.current.scrollTop = inputRef.current.scrollHeight;
      }

      // Sync React state
      if (setInput) {
        setInput(fullSpeech);
      }
    };

    recognition.onerror = (event) => {
      // Permission issues must stop and alert user
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setPermissionError({
          title: 'Microphone Permission Blocked',
          message: 'Please allow microphone access in your browser address bar settings to use Kodi voice input.'
        });
        handleCancelListening();
        return;
      }
      // For benign errors ('no-speech', 'aborted', 'network', 'audio-capture'):
      // Never abort the user session! onend will cleanly restart recognition.
      console.warn('SpeechRecognition error event:', event.error);
    };

    recognition.onend = () => {
      // If user is still in voice recording mode, roll spoken text into accumulatedSpeechRef and restart immediately!
      if (isListeningRef.current) {
        const sessionSpoken = [currentSessionFinalRef.current, currentInterimRef.current]
          .filter(Boolean)
          .join(' ')
          .trim();
        if (sessionSpoken) {
          accumulatedSpeechRef.current = [accumulatedSpeechRef.current, sessionSpoken]
            .filter(Boolean)
            .join(' ')
            .trim();
          currentSessionFinalRef.current = '';
          currentInterimRef.current = '';
        }

        // Restart cleanly after 120ms to allow Chrome to reset its audio capture handle
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          if (isListeningRef.current) {
            createAndStartRecognition();
          }
        }, 120);
      }
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (err) {
      console.warn('Recognition start exception, retrying in 200ms:', err);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      restartTimerRef.current = setTimeout(() => {
        if (isListeningRef.current) {
          createAndStartRecognition();
        }
      }, 200);
    }
  };

  // Switch English dialect seamlessly without losing accumulated text
  const handleLangChange = (langCode) => {
    setSelectedLang(langCode);
    setShowLangMenu(false);
    try {
      localStorage.setItem('kodi_voice_input_lang', langCode);
    } catch {}

    if (isListeningRef.current) {
      const sessionSpoken = [currentSessionFinalRef.current, currentInterimRef.current]
        .filter(Boolean)
        .join(' ')
        .trim();
      if (sessionSpoken) {
        accumulatedSpeechRef.current = [accumulatedSpeechRef.current, sessionSpoken]
          .filter(Boolean)
          .join(' ')
          .trim();
        currentSessionFinalRef.current = '';
        currentInterimRef.current = '';
      }

      cleanRecognition();
      setTimeout(() => {
        if (isListeningRef.current) {
          createAndStartRecognition();
        }
      }, 100);
    }
  };

  // Start Voice Capture inline immediately on click
  const startListening = () => {
    setPermissionError(null);

    // Save previous input in case user clicks X (Cancel)
    previousInputRef.current = input || '';

    // Clear previous sessions for a completely clean recording slate:
    // ONLY the new spoken words will appear in the input box!
    accumulatedSpeechRef.current = '';
    currentSessionFinalRef.current = '';
    currentInterimRef.current = '';
    liveTranscriptRef.current = '';

    cleanRecognition();

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setPermissionError({
        title: 'Speech Recognition Not Supported',
        message: 'Your current browser does not support voice input. For the best experience, please use Google Chrome or Microsoft Edge.'
      });
      return;
    }

    // Immediately clear input for 0-latency feedback
    if (inputRef?.current) {
      inputRef.current.value = '';
    }
    if (setInput) {
      setInput('');
    }

    // 1. Immediately switch UI state
    updateListeningState(true);

    // 2. Start SpeechRecognition
    createAndStartRecognition();
  };

  // Stop recording manually when user clicks Done (✓)
  const stopListening = () => {
    updateListeningState(false);
    cleanRecognition();

    // Final full spoken text across all sessions
    const totalSpeech = [
      accumulatedSpeechRef.current,
      currentSessionFinalRef.current,
      currentInterimRef.current
    ].filter(Boolean).join(' ').trim();

    if (totalSpeech) {
      if (inputRef?.current) {
        inputRef.current.value = totalSpeech;
      }
      if (setInput) {
        setInput(totalSpeech);
      }
      if (onTranscript) {
        onTranscript(totalSpeech);
      }
    } else {
      // If nothing was spoken, restore previous text
      if (inputRef?.current) {
        inputRef.current.value = previousInputRef.current;
      }
      if (setInput) {
        setInput(previousInputRef.current);
      }
    }

    // Unlock and focus textarea so the user can immediately edit the text
    setTimeout(() => {
      if (inputRef?.current) {
        inputRef.current.focus();
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange?.(len, len);
      }
    }, 50);
  };

  const currentLangObj = SUPPORTED_LANGUAGES.find(l => l.code === selectedLang) || SUPPORTED_LANGUAGES[0];

  // 14 Soundwave bars with staggered heights and fluid CSS animation
  const WAVE_BARS = [
    { baseH: 8, activeH: 16, dur: '0.65s', delay: '0.00s' },
    { baseH: 10, activeH: 22, dur: '0.55s', delay: '0.12s' },
    { baseH: 12, activeH: 26, dur: '0.70s', delay: '0.24s' },
    { baseH: 14, activeH: 28, dur: '0.50s', delay: '0.08s' },
    { baseH: 16, activeH: 30, dur: '0.60s', delay: '0.18s' },
    { baseH: 14, activeH: 28, dur: '0.75s', delay: '0.04s' },
    { baseH: 16, activeH: 30, dur: '0.52s', delay: '0.22s' },
    { baseH: 14, activeH: 28, dur: '0.68s', delay: '0.30s' },
    { baseH: 14, activeH: 26, dur: '0.58s', delay: '0.14s' },
    { baseH: 12, activeH: 24, dur: '0.72s', delay: '0.26s' },
    { baseH: 10, activeH: 20, dur: '0.54s', delay: '0.16s' },
    { baseH: 8, activeH: 18, dur: '0.66s', delay: '0.28s' },
    { baseH: 7, activeH: 14, dur: '0.60s', delay: '0.10s' },
    { baseH: 6, activeH: 12, dur: '0.70s', delay: '0.20s' },
  ];

  return (
    <div className="relative flex items-center">
      <style>{`
        @keyframes kodiWaveActive {
          0% { transform: scaleY(0.3); opacity: 0.7; }
          100% { transform: scaleY(1.15); opacity: 1; }
        }
        @keyframes kodiWaveResting {
          0% { transform: scaleY(0.35); opacity: 0.45; }
          100% { transform: scaleY(0.7); opacity: 0.75; }
        }
      `}</style>

      {isListening ? (
        /* ── Inline Voice Controls: Language Selector + Animated Soundwaves + Cancel (X) + Done (✓) ── */
        <div className="flex items-center gap-2 sm:gap-3">
          
          {/* English Dialect Selector */}
          <div className="relative group" ref={langMenuRef}>
            <button
              type="button"
              onClick={() => setShowLangMenu(prev => !prev)}
              aria-label="Select English dialect"
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 transition-colors shadow-sm"
            >
              <Globe size={13} className="text-blue-500" />
              <span className="truncate max-w-[90px] sm:max-w-none">{currentLangObj.short}</span>
              <ChevronDown size={11} className="text-slate-400" />
            </button>

            {/* Custom Notched Tooltip for Dialect Selector */}
            {!showLangMenu && (
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded shadow-xl whitespace-nowrap border border-slate-700 z-[300]">
                Select English Dialect
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-800 border-r border-b border-slate-700 rotate-45"></div>
              </div>
            )}

            {/* Dropdown Menu (English dialects only) */}
            {showLangMenu && (
              <div className="absolute right-0 bottom-full mb-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50">
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  English Dialect
                </div>
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleLangChange(lang.code)}
                    className={`w-full px-3 py-1.5 text-left text-xs font-medium flex items-center justify-between hover:bg-blue-50 hover:text-blue-600 transition-colors ${
                      selectedLang === lang.code ? 'text-blue-600 font-bold bg-blue-50/50' : 'text-slate-700'
                    }`}
                  >
                    <span>{lang.label}</span>
                    {selectedLang === lang.code && <Check size={12} className="text-blue-600" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* GPU-Accelerated Fluid Sound Wave Visualizer */}
          <div className="flex items-center gap-[3px] px-1 h-7">
            {WAVE_BARS.map((bar, i) => (
              <span
                key={i}
                className={`w-[3px] rounded-full transition-colors duration-150 ${
                  isSpeaking ? 'bg-blue-600' : 'bg-blue-400/70'
                }`}
                style={{
                  height: `${isSpeaking ? bar.activeH : bar.baseH}px`,
                  transformOrigin: 'center',
                  animation: isSpeaking 
                    ? `kodiWaveActive ${bar.dur} ease-in-out infinite alternate` 
                    : `kodiWaveResting ${bar.dur} ease-in-out infinite alternate`,
                  animationDelay: bar.delay,
                }}
              />
            ))}
          </div>

          {/* Cancel Button (X) - Closes voice session and reverts text */}
          <div className="relative group flex items-center justify-center">
            <button
              type="button"
              id="kodi-voice-cancel-btn"
              onClick={handleCancelListening}
              aria-label="Cancel voice input (Revert)"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 flex items-center justify-center transition-all active:scale-95 shadow-sm"
            >
              <X size={16} />
            </button>

            {/* Custom Notched Tooltip matching 2nd image */}
            <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded shadow-xl whitespace-nowrap border border-slate-700 z-[300]">
              Cancel voice input (Revert)
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-800 border-r border-b border-slate-700 rotate-45"></div>
            </div>
          </div>

          {/* Confirm / Done Button (✓) - Finalizes text */}
          <div className="relative group flex items-center justify-center">
            <button
              type="button"
              id="kodi-voice-done-btn"
              onClick={stopListening}
              aria-label="Done speaking (Confirm text)"
              className="w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md hover:shadow-lg transition-all active:scale-95"
            >
              <Check size={16} />
            </button>

            {/* Custom Notched Tooltip matching 2nd image */}
            <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded shadow-xl whitespace-nowrap border border-slate-700 z-[300]">
              Done speaking (Confirm text)
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-800 border-r border-b border-slate-700 rotate-45"></div>
            </div>
          </div>
        </div>
      ) : (
        /* ── Standard Microphone Button with custom styled tooltip matching Sidebar AI Assistant ── */
        <div className="relative group flex items-center justify-center">
          <button
            type="button"
            id="kodi-voice-mic-btn"
            onClick={startListening}
            disabled={disabled}
            aria-label="Dictate"
            className="flex-shrink-0 w-10 h-10 rounded-full text-slate-500 hover:text-blue-600 hover:bg-slate-100 hover:scale-105 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50 disabled:scale-100"
          >
            <Mic size={19} />
          </button>

          {/* Custom Notched Hover Tooltip (Matching 2nd image) */}
          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded shadow-xl whitespace-nowrap border border-slate-700 z-[300]">
            Dictate
            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-800 border-r border-b border-slate-700 rotate-45"></div>
          </div>
        </div>
      )}

      {/* ── Microphone Permission Denied Modal ── */}
      <AnimatePresence>
        {permissionError && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 text-center"
            >
              <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto mb-3 text-rose-500">
                <MicOff size={24} />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-1.5">{permissionError.title}</h3>
              <p className="text-xs text-slate-500 leading-relaxed mb-5">
                {permissionError.message}
              </p>
              <button
                type="button"
                onClick={() => setPermissionError(null)}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow transition-all"
              >
                Got It
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
