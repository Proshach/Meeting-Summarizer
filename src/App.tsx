/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { GoogleGenAI, Modality, Type } from "@google/genai";
import ReactMarkdown from 'react-markdown';
import { 
  Languages, 
  FileText, 
  Sparkles, 
  Copy, 
  Check, 
  RotateCcw, 
  Loader2,
  History,
  Info,
  Mic,
  MicOff,
  Search,
  Pause,
  Play,
  Square,
  Download,
  FileDown,
  FileUp,
  Volume2,
  VolumeX,
  Zap,
  FileAudio,
  ThumbsUp,
  ThumbsDown,
  Send,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
  Share2,
  CloudOff,
  Cloud,
  Wifi,
  WifiOff,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { auth, db } from './firebase';
import { TRANSLATIONS, UI_LANGUAGES, UiLanguage } from './translations';
import { 
  signInAnonymously, 
  onAuthStateChanged, 
  User, 
  GoogleAuthProvider, 
  signInWithPopup 
} from 'firebase/auth';
import { 
  collection, 
  addDoc, 
  serverTimestamp, 
  doc, 
  setDoc, 
  updateDoc, 
  increment, 
  onSnapshot,
  getDoc
} from 'firebase/firestore';

const LANGUAGES = [
  { code: 'auto', name: 'Auto Detect ✨' },
  { code: 'en', name: 'English' },
  { code: 'ja', name: 'Japanese (日本語)' },
  { code: 'es', name: 'Spanish (Español)' },
  { code: 'fr', name: 'French (Français)' },
  { code: 'de', name: 'German (Deutsch)' },
  { code: 'zh', name: 'Chinese (中文)' },
  { code: 'ko', name: 'Korean (한국어)' },
  { code: 'vi', name: 'Vietnamese (Tiếng Việt)' },
  { code: 'sw', name: 'Kiswahili (Swahili)' },
  { code: 'ar', name: 'Arabic (العربية)' },
  { code: 'ki', name: 'Kikuyu (Gĩkũyũ)' },
  { code: 'luo', name: 'Luo (Dholuo)' },
];

const SAMPLE_NOTES = `顔を拭きましょう。赤お湯で顔を洗って、顔を拭いてください。

- That is a bit of a tough question.
- However, the temple is built on a hill.
- It is like a temple, the building.
- But, you know, since the surrounding area is not that high, the temple is still manageable.
- It is not as high as the temple, it is about half of it.`;

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

const handleFirestoreError = (error: unknown, operationType: OperationType, path: string | null) => {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
};

export default function App() {
  const [notes, setNotes] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('meeting_notes') || '';
    }
    return '';
  });
  const [targetLang, setTargetLang] = useState('auto');
  const [detectedLang, setDetectedLang] = useState<string | null>(null);
  const [summary, setSummary] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('meeting_summary') || '';
    }
    return '';
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const isDetectingRef = useRef(false);

  const callGeminiWithRetry = async <T extends unknown>(
    operation: () => Promise<T>,
    maxRetries: number = 3,
    initialDelay: number = 1000
  ): Promise<T> => {
    let attempt = 0;
    while (attempt < maxRetries) {
      try {
        return await operation();
      } catch (err: any) {
        attempt++;
        if (attempt >= maxRetries) throw err;
        
        const errorMessage = err?.message || String(err);
        const isRetryable = 
          errorMessage.includes('Rpc failed') || 
          errorMessage.includes('xhr error') || 
          errorMessage.includes('500') ||
          errorMessage.includes('fetch') ||
          errorMessage.includes('network');
          
        if (!isRetryable) throw err;

        const delay = initialDelay * Math.pow(2, attempt - 1);
        console.warn(`Gemini API call failed (attempt ${attempt}/${maxRetries}). Retrying in ${delay}ms...`, err);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    throw new Error('Max retries exceeded');
  };

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'listening' | 'paused'>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showShareSuccess, setShowShareSuccess] = useState(false);
  const [shareCount, setShareCount] = useState<number | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [user, setUser] = useState<User | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<'up' | 'down' | null>(null);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [translatedSummary, setTranslatedSummary] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [targetTranslationLang, setTargetTranslationLang] = useState<string | null>(null);
  const [summaryId, setSummaryId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('meeting_summary_id') || null;
    }
    return null;
  });

  const generateId = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return Date.now().toString(36) + Math.random().toString(36).substring(2);
  };

  useEffect(() => {
    if (summary && !summaryId) {
      const newId = generateId();
      setSummaryId(newId);
      localStorage.setItem('meeting_summary_id', newId);
    }
  }, [summary, summaryId]);
  const [authError, setAuthError] = useState<boolean>(false);
  const [isInputCollapsed, setIsInputCollapsed] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [uiLang, setUiLang] = useState<UiLanguage>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ui_lang') as UiLanguage;
      if (saved && TRANSLATIONS[saved]) return saved;
      
      // Auto-detect browser language
      const browserLang = navigator.language.split('-')[0] as UiLanguage;
      if (TRANSLATIONS[browserLang]) return browserLang;
    }
    return 'en';
  });

  const t = (key: string) => {
    return TRANSLATIONS[uiLang][key] || TRANSLATIONS['en'][key] || key;
  };

  useEffect(() => {
    localStorage.setItem('ui_lang', uiLang);
  }, [uiLang]);

  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark' || 
             (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });
  
  const wordCount = notes.trim() ? notes.trim().split(/\s+/).length : 0;
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);
  const recognitionRef = useRef<any>(null);
  const voiceStatusRef = useRef<'idle' | 'listening' | 'paused'>('idle');

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setAuthError(false);
      } else {
        signInAnonymously(auth).catch(err => {
          // Silent failure for anonymous auth - we'll allow unauthenticated feedback
          console.warn("Anonymous auth disabled. Feedback will be unauthenticated.");
          setAuthError(false); // Don't show auth error UI, just proceed as guest
        });
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      setUser(result.user);
      setAuthError(false);
    } catch (err) {
      console.error("Google sign-in error:", err);
      setError("Failed to sign in with Google.");
    }
  };

  useEffect(() => {
    voiceStatusRef.current = voiceStatus;
  }, [voiceStatus]);

  useEffect(() => {
    if (audioSourceRef.current) {
      audioSourceRef.current.playbackRate.value = playbackSpeed;
    }
  }, [playbackSpeed]);

  useEffect(() => {
    localStorage.setItem('meeting_notes', notes);
  }, [notes]);

  useEffect(() => {
    localStorage.setItem('meeting_summary', summary);
  }, [summary]);

  const commitInterim = useCallback(() => {
    if (interimTranscript.trim()) {
      setNotes(prev => {
        const separator = prev.length > 0 && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : '';
        return prev + separator + interimTranscript.trim();
      });
      setInterimTranscript('');
    }
  }, [interimTranscript]);

  const stopListening = useCallback(() => {
    commitInterim();
    if (recognitionRef.current) {
      recognitionRef.current.onend = null; // Prevent restart
      recognitionRef.current.stop();
    }
    setVoiceStatus('idle');
    setInterimTranscript('');
  }, [commitInterim]);

  const pauseListening = useCallback(() => {
    commitInterim();
    if (recognitionRef.current) {
      recognitionRef.current.onend = null; // Prevent restart
      recognitionRef.current.stop();
    }
    setVoiceStatus('paused');
    setInterimTranscript('');
  }, [commitInterim]);

  const startListening = useCallback(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      setError('Voice input is not supported in your browser. Please try Chrome or Edge.');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch (e) {}
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    
    // Use targetLang if not 'auto', otherwise use detectedLang or fallback to browser language
    const effectiveLang = targetLang === 'auto' ? (detectedLang || 'auto') : targetLang;
    const langToUse = effectiveLang === 'auto' 
      ? (navigator.language || 'en-US') 
      : (effectiveLang === 'en' ? 'en-US' : effectiveLang);
    
    recognition.lang = langToUse;

    recognition.onstart = () => {
      setVoiceStatus('listening');
      setError(null);
    };

    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      let currentInterim = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          currentInterim += transcript;
        }
      }

      setInterimTranscript(currentInterim);

      if (finalTranscript) {
        setNotes(prev => {
          const separator = prev.length > 0 && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : '';
          const newNotes = prev + separator + finalTranscript;
          
          // Auto-detect language if in 'auto' mode and we have enough text
          if (targetLang === 'auto' && newNotes.length > 40 && !isDetectingRef.current) {
            // We'll trigger detection in a separate effect or timeout to avoid state update loops
            setTimeout(() => detectLanguage(newNotes), 100);
          }
          
          return newNotes;
        });
      }
    };

    recognition.onerror = (event: any) => {
      const errorType = event.error;
      console.log(`Speech recognition error: ${errorType}`);
      
      if (errorType === 'not-allowed' || errorType === 'service-not-allowed') {
        setError('Microphone access denied or service unavailable. Please ensure you have granted permission in your browser settings and that you are using a secure connection (HTTPS).');
        setVoiceStatus('idle');
      } else if (errorType === 'aborted') {
        // 'aborted' is often triggered by manual stop or browser interruption.
        // We only show an error if it wasn't a deliberate stop/pause.
        if (voiceStatusRef.current === 'listening') {
          console.warn('Speech recognition was aborted unexpectedly.');
          setVoiceStatus('idle');
        }
      } else if (errorType === 'no-speech') {
        // Silent failure for no-speech, just stop listening to save battery/resources
        setVoiceStatus('idle');
      } else if (errorType === 'network') {
        setError('Network error during speech recognition. Please check your internet connection.');
        setVoiceStatus('idle');
      } else {
        setError(`Voice input error: ${errorType}`);
        // Attempt restart if it's a transient error and we were supposed to be listening
        if (voiceStatusRef.current === 'listening') {
          setTimeout(() => {
            if (voiceStatusRef.current === 'listening') {
              try { recognition.start(); } catch (e) {}
            }
          }, 1000);
        }
      }
    };

    recognition.onend = () => {
      if (voiceStatusRef.current === 'listening') {
        // Auto-restart if it ended unexpectedly
        try {
          recognition.start();
        } catch (err) {
          console.error('Failed to auto-restart recognition:', err);
          setVoiceStatus('idle');
        }
      }
    };

    try {
      recognition.start();
    } catch (err) {
      console.error('Failed to start recognition:', err);
      setError('Failed to start voice input.');
      setVoiceStatus('idle');
    }
  }, [targetLang]);

  const translateSummary = async (langCode: string) => {
    if (isOffline) {
      setError('You are currently offline. Translation requires an internet connection.');
      return;
    }
    if (!summary || isTranslating) return;
    
    setIsTranslating(true);
    setTargetTranslationLang(langCode);
    setError(null);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const targetLangName = LANGUAGES.find(l => l.code === langCode)?.name || langCode;
      
      const response = await callGeminiWithRetry(() => ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Translate the following meeting summary into ${targetLangName}. 
        Maintain the same formatting, structure, and tone. 
        Ensure all key points, action items, and technical terms are translated accurately.
        
        Summary to translate:
        ${summary}`,
      }));

      if (response.text) {
        setTranslatedSummary(response.text);
      } else {
        throw new Error('Translation failed: No text returned from AI.');
      }
    } catch (err: any) {
      console.error('Translation error:', err);
      setError(err.message || 'Failed to translate summary. Please try again.');
    } finally {
      setIsTranslating(false);
    }
  };

  const summarize = async () => {
    if (isOffline) {
      setError('You are currently offline. Summarization requires an internet connection.');
      return;
    }
    commitInterim();
    if (!notes.trim() && !interimTranscript.trim()) return;

    setIsLoading(true);
    setError(null);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

      const selectedLang = LANGUAGES.find(l => l.code === targetLang);
      const effectiveLangCode = targetLang === 'auto' ? (detectedLang || 'en') : targetLang;
      const langName = LANGUAGES.find(l => l.code === effectiveLangCode)?.name || 'English';
      
      const currentNotes = notes + (interimTranscript.trim() ? (notes.length > 0 ? ' ' : '') + interimTranscript.trim() : '');

      const response = await callGeminiWithRetry(() => ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Please summarize the following meeting notes. 
        The summary should be professional, concise, and highly scannable.
        
        If the notes contain speaker labels (e.g., 'Speaker 1:', 'John:'), please attribute key points and action items to the correct individuals where possible.
        
        Structure the summary as follows:
        1. **Overview**: A brief 1-2 sentence summary of the meeting.
        2. **Key Takeaways**: Use concise bullet points for the most important points. Start each point with a strong, active verb (e.g., 'Decided', 'Confirmed', 'Discussed', 'Identified'). Attribute to speakers if known.
        3. **Action Items**: Use concise, directly actionable bullet points for tasks. Start each point with a strong, active verb (e.g., 'Assign', 'Complete', 'Update', 'Schedule'). Include assignees and deadlines if mentioned.
        
        IMPORTANT: The output MUST be in ${langName}.
        
        Meeting Notes:
        ${currentNotes}`,
      }));

      const generatedSummary = response.text || 'No summary generated.';
      setSummary(generatedSummary);
      setTranslatedSummary(null);
      setTargetTranslationLang(null);
      const newId = generateId();
      setSummaryId(newId);
      localStorage.setItem('meeting_summary_id', newId);
      
      // Save summary to Firestore for sharing
      try {
        await setDoc(doc(db, 'summaries', newId), {
          summary: generatedSummary,
          notes: currentNotes,
          timestamp: serverTimestamp(),
          language: effectiveLangCode
        });
      } catch (dbErr) {
        console.error('Failed to save summary to Firestore:', dbErr);
        handleFirestoreError(dbErr, OperationType.WRITE, `summaries/${newId}`);
      }

      setFeedbackRating(null);
      setFeedbackComment('');
      setFeedbackSubmitted(false);
    } catch (err) {
      console.error('Summarization error:', err);
      setError('Failed to generate summary. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const submitFeedback = async () => {
    if (isOffline) {
      setError('You are currently offline. Submitting feedback requires an internet connection.');
      return;
    }
    if (!summaryId || !feedbackRating) return;

    setIsSubmittingFeedback(true);
    try {
      const feedbackData: any = {
        summaryId,
        rating: feedbackRating,
        comment: feedbackComment,
        timestamp: serverTimestamp(),
      };

      if (user) {
        feedbackData.userId = user.uid;
      }

      await addDoc(collection(db, 'summary_feedback'), feedbackData);
      setFeedbackSubmitted(true);
    } catch (err) {
      console.error("Feedback error:", err);
      setError("Failed to submit feedback. Please try again.");
      handleFirestoreError(err, OperationType.CREATE, 'summary_feedback');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const copyToClipboard = useCallback(() => {
    const textToCopy = translatedSummary || summary;
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [summary, translatedSummary]);

  const exportSummary = useCallback((format: 'txt' | 'md') => {
    const textToExport = translatedSummary || summary;
    if (!textToExport) return;
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const langSuffix = targetTranslationLang ? `-${targetTranslationLang}` : '';
    const filename = `meeting-summary${langSuffix}-${timestamp}.${format}`;
    const blob = new Blob([textToExport], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [summary, translatedSummary, targetTranslationLang]);

  const exportNotes = useCallback(() => {
    if (!notes) return;
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `meeting-notes-${timestamp}.txt`;
    const blob = new Blob([notes], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [notes]);

  const speakSummary = async () => {
    if (isOffline) {
      setError('You are currently offline. Text-to-speech requires an internet connection.');
      return;
    }
    const textToSpeak = translatedSummary || summary;
    if (!textToSpeak || isSpeaking) return;
    
    setIsSpeaking(true);
    setError(null);

    // Strip markdown for cleaner speech
    const cleanText = textToSpeak
      .replace(/[#*`_~]/g, '') // Remove basic markdown symbols
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Remove links but keep text
      .substring(0, 3000); // Truncate to avoid timeouts/limits

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await callGeminiWithRetry(() => ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: cleanText }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      }));

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        // Stop any existing audio
        stopSpeaking();

        // Store blob for export
        const binaryString = atob(base64Audio);
        const len = binaryString.length;
        const bytes = new Int16Array(len / 2);
        const uint8Bytes = new Uint8Array(len);
        for (let i = 0; i < len; i += 2) {
          const val = (binaryString.charCodeAt(i + 1) << 8) | binaryString.charCodeAt(i);
          bytes[i / 2] = val;
          uint8Bytes[i] = binaryString.charCodeAt(i);
          uint8Bytes[i+1] = binaryString.charCodeAt(i+1);
        }
        
        // Create a WAV header for the PCM data
        const wavHeader = createWavHeader(bytes.length * 2, 24000, 1, 16);
        const wavBlob = new Blob([wavHeader, uint8Bytes], { type: 'audio/wav' });
        audioBlobRef.current = wavBlob;

        // Use Web Audio API for playback
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        audioContextRef.current = audioContext;

        const audioBuffer = audioContext.createBuffer(1, bytes.length, 24000);
        const channelData = audioBuffer.getChannelData(0);
        for (let i = 0; i < bytes.length; i++) {
          channelData[i] = bytes[i] / 32768.0;
        }

        const source = audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.playbackRate.value = playbackSpeed;
        source.connect(audioContext.destination);
        audioSourceRef.current = source;

        source.onended = () => {
          setIsSpeaking(false);
          if (audioContext.state !== 'closed') {
            audioContext.close();
          }
        };
        source.start();
      } else {
        throw new Error('No audio data received.');
      }
    } catch (err: any) {
      console.error('TTS error:', err);
      setError('Failed to generate speech. This might be a temporary service issue. Please try again.');
      setIsSpeaking(false);
    }
  };

  const createWavHeader = (dataLength: number, sampleRate: number, numChannels: number, bitsPerSample: number) => {
    const buffer = new ArrayBuffer(44);
    const view = new DataView(buffer);

    /* RIFF identifier */
    view.setUint32(0, 0x52494646, false); // "RIFF"
    /* file length */
    view.setUint32(4, 36 + dataLength, true);
    /* RIFF type */
    view.setUint32(8, 0x57415645, false); // "WAVE"
    /* format chunk identifier */
    view.setUint32(12, 0x666d7420, false); // "fmt "
    /* format chunk length */
    view.setUint32(16, 16, true);
    /* sample format (raw) */
    view.setUint16(20, 1, true);
    /* channel count */
    view.setUint16(22, numChannels, true);
    /* sample rate */
    view.setUint32(24, sampleRate, true);
    /* byte rate (sample rate * block align) */
    view.setUint32(28, sampleRate * numChannels * bitsPerSample / 8, true);
    /* block align (channel count * bytes per sample) */
    view.setUint16(32, numChannels * bitsPerSample / 8, true);
    /* bits per sample */
    view.setUint16(34, bitsPerSample, true);
    /* data chunk identifier */
    view.setUint32(36, 0x64617461, false); // "data"
    /* data chunk length */
    view.setUint32(40, dataLength, true);

    return buffer;
  };

  const exportAudio = () => {
    if (!audioBlobRef.current) return;
    const url = URL.createObjectURL(audioBlobRef.current);
    const link = document.createElement('a');
    link.href = url;
    link.download = `summary-audio-${new Date().getTime()}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const importNotes = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setNotes(content);
      }
    };
    reader.readAsText(file);
  };

  const importAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isOffline) {
      setError('You are currently offline. Audio transcription requires an internet connection.');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    setIsTranscribing(true);
    setError(null);

    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onload = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve(base64);
        };
      });
      reader.readAsDataURL(file);
      const base64Data = await base64Promise;

      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await callGeminiWithRetry(() => ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            inlineData: {
              data: base64Data,
              mimeType: file.type || 'audio/mpeg'
            }
          },
          { text: "Transcribe this audio file accurately in the language(s) spoken. Detect and label different speakers (e.g., 'Speaker 1:', 'Speaker 2:'). If you can identify names from the context, use them. Format the output as a clear transcript with speaker labels and timestamps if possible. Return ONLY the transcription." }
        ],
      }));

      const transcription = response.text;
      if (transcription) {
        setNotes(prev => {
          const separator = prev.length > 0 ? '\n\n--- Audio Transcription ---\n' : '';
          return prev + separator + transcription;
        });
      }
    } catch (err: any) {
      console.error('Transcription error:', err);
      setError('Failed to transcribe audio. Please ensure it is a supported format and under 20MB.');
    } finally {
      setIsTranscribing(false);
      // Reset input
      e.target.value = '';
    }
  };

  const stopSpeaking = () => {
    if (audioSourceRef.current) {
      try { audioSourceRef.current.stop(); } catch (e) {}
      audioSourceRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setIsSpeaking(false);
  };

  const reset = () => {
    if (window.confirm('Are you sure you want to clear all notes and the summary?')) {
      setNotes('');
      setSummary('');
      setTranslatedSummary(null);
      setTargetTranslationLang(null);
      setSummaryId(null);
      setError(null);
      localStorage.removeItem('meeting_notes');
      localStorage.removeItem('meeting_summary');
      localStorage.removeItem('meeting_summary_id');
    }
  };

  const loadSample = () => {
    setNotes(SAMPLE_NOTES);
  };

  useEffect(() => {
    const statsDocRef = doc(db, 'stats', 'global');
    const unsubscribe = onSnapshot(statsDocRef, (snapshot) => {
      if (snapshot.exists()) {
        setShareCount(snapshot.data().shareCount);
      } else {
        setShareCount(0);
      }
    }, (err) => {
      console.error('Error fetching stats:', err);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const idFromUrl = urlParams.get('summaryId');
    
    if (idFromUrl) {
      const loadSummaryFromUrl = async () => {
        try {
          const summaryDoc = await getDoc(doc(db, 'summaries', idFromUrl));
          if (summaryDoc.exists()) {
            const data = summaryDoc.data();
            setSummary(data.summary);
            setNotes(data.notes || '');
            setSummaryId(idFromUrl);
            localStorage.setItem('meeting_summary', data.summary);
            localStorage.setItem('meeting_notes', data.notes || '');
            localStorage.setItem('meeting_summary_id', idFromUrl);
          }
        } catch (err) {
          console.error('Error loading summary from URL:', err);
        }
      };
      loadSummaryFromUrl();
    }
  }, []);

  const handleShare = async () => {
    if (isOffline) {
      setError('You are currently offline. Sharing requires an internet connection to sync with the cloud.');
      return;
    }
    const baseUrl = window.location.origin;
    const shareUrl = summaryId ? `${baseUrl}?summaryId=${summaryId}` : baseUrl;
    
    const shareData = {
      title: 'Multilingual Meeting Summarizer',
      text: 'Check out this amazing meeting summary!',
      url: shareUrl
    };

    try {
      // Increment share count in Firestore
      const statsDocRef = doc(db, 'stats', 'global');
      try {
        const statsDoc = await getDoc(statsDocRef);
        if (statsDoc.exists()) {
          await updateDoc(statsDocRef, {
            shareCount: increment(1),
            lastUpdated: serverTimestamp()
          });
        } else {
          await setDoc(statsDocRef, {
            shareCount: 1,
            lastUpdated: serverTimestamp()
          });
        }
      } catch (dbErr) {
        console.error('Failed to update share count:', dbErr);
      }

      if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        setShowShareSuccess(true);
        setTimeout(() => setShowShareSuccess(false), 2000);
      }
    } catch (err) {
      console.error('Error sharing:', err);
      // Fallback to clipboard if share fails or is cancelled
      try {
        await navigator.clipboard.writeText(shareData.url);
        setShowShareSuccess(true);
        setTimeout(() => setShowShareSuccess(false), 2000);
      } catch (clipErr) {
        console.error('Clipboard fallback failed:', clipErr);
      }
    }
  };

  const detectLanguage = async (textToDetect?: string) => {
    if (isOffline) return;
    const sourceText = textToDetect || notes;
    
    // Clean text for more accurate detection (remove boilerplate)
    const cleanedText = sourceText
      .replace(/--- Audio Transcription ---/g, '')
      .replace(/--- .* ---/g, '')
      .trim();

    if (!cleanedText || cleanedText.length < 10 || isDetectingRef.current) return;

    setIsDetecting(true);
    isDetectingRef.current = true;
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await callGeminiWithRetry(() => ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analyze the following text and determine its primary language for the purpose of generating a summary.
        
        Guidelines:
        - Ignore headers like "--- Audio Transcription ---".
        - If multiple languages are present (e.g., a mix of English and Japanese), identify the language that the user is most likely using for the core content.
        - If the text is a transcript with multiple speakers, analyze the speech of all speakers to find the dominant language.
        
        Text:
        ${cleanedText.substring(0, 3000)}`, // Increased sample size for better context
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              languageCode: {
                type: Type.STRING,
                description: "The language code (e.g., 'en', 'ja', 'es', 'fr', 'de', 'zh', 'ko', 'vi', 'sw', 'ar', 'ki', 'luo')."
              },
              confidence: {
                type: Type.NUMBER,
                description: "Confidence score from 0 to 1."
              }
            },
            required: ["languageCode"]
          }
        }
      }));

      try {
        const result = JSON.parse(response.text);
        const detectedCode = result.languageCode?.toLowerCase();
        
        if (detectedCode && LANGUAGES.some(l => l.code === detectedCode)) {
          setDetectedLang(detectedCode);
          if (targetLang === 'auto') {
            setTargetLang(detectedCode);
          }
          
          // If we were recording in auto mode and detected a specific language,
          // restart recognition with the correct language for better accuracy
          if (targetLang === 'auto' && voiceStatusRef.current === 'listening') {
            stopListening();
            setTimeout(startListening, 500);
          }
        }
      } catch (parseErr) {
        console.error('Failed to parse detection result:', parseErr);
      }
    } catch (err) {
      console.error('Language detection error:', err);
    } finally {
      setIsDetecting(false);
      isDetectingRef.current = false;
    }
  };

  // Debounced auto-detection
  useEffect(() => {
    if (notes.length < 50 || targetLang !== 'auto') return;
    
    const timer = setTimeout(() => {
      detectLanguage();
    }, 2000); // 2 second debounce

    return () => clearTimeout(timer);
  }, [notes, targetLang]);

  return (
    <div className={cn(
      "min-h-screen py-12 px-4 sm:px-6 lg:px-8 font-sans transition-colors duration-300",
      darkMode ? "bg-dark-blue selection:bg-amber-900/30 selection:text-amber-200" : "bg-[#F8FAFC] selection:bg-indigo-100 selection:text-indigo-900"
    )}>
      <AnimatePresence>
        {isOffline && (
          <motion.div
            initial={{ y: -100 }}
            animate={{ y: 0 }}
            exit={{ y: -100 }}
            className="fixed top-0 left-0 right-0 z-50 bg-rose-500 text-white py-2 px-4 text-center text-xs font-black uppercase tracking-[0.2em] shadow-lg flex items-center justify-center gap-3"
          >
            <WifiOff className="w-4 h-4" />
            {t('offlineBanner')}
            <button 
              onClick={() => setIsOffline(false)}
              className="ml-4 px-3 py-1 bg-white/20 hover:bg-white/30 rounded-full transition-colors border border-white/30"
            >
              {t('goOnline')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="max-w-4xl mx-auto space-y-10">
        {/* Header */}
        <header className="relative text-center space-y-4">
          <div className="sm:absolute sm:right-0 sm:top-0 flex justify-center sm:justify-end gap-2 mb-6 sm:mb-0">
            {/* Language Selector */}
            <div className="relative group">
              <button
                className={cn(
                  "btn-3d-secondary p-3 rounded-2xl transition-all flex items-center gap-2",
                  darkMode ? "text-amber-400 border-amber-900/50" : "text-indigo-600 border-slate-100"
                )}
              >
                <Languages className="w-6 h-6" />
                <span className="text-xs font-black uppercase tracking-widest hidden sm:inline">
                  {UI_LANGUAGES.find(l => l.code === uiLang)?.code}
                </span>
              </button>
              
              <div className={cn(
                "absolute right-0 top-full mt-2 w-48 rounded-2xl shadow-2xl border p-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50",
                darkMode ? "bg-slate-900 border-amber-900/50" : "bg-white border-slate-100"
              )}>
                {UI_LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => setUiLang(lang.code as UiLanguage)}
                    className={cn(
                      "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-colors",
                      uiLang === lang.code 
                        ? (darkMode ? "bg-amber-500/10 text-gold" : "bg-indigo-50 text-indigo-600")
                        : (darkMode ? "text-slate-400 hover:bg-slate-800" : "text-slate-600 hover:bg-slate-50")
                    )}
                  >
                    <span className="text-lg">{lang.flag}</span>
                    <span>{lang.name}</span>
                    {uiLang === lang.code && <Check className="w-4 h-4 ml-auto" />}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => setIsOffline(!isOffline)}
              className={cn(
                "btn-3d-secondary p-3 rounded-2xl transition-all relative group",
                isOffline 
                  ? "text-rose-500 border-rose-900/50 bg-rose-500/10" 
                  : (darkMode ? "text-emerald-400 border-emerald-900/50" : "text-emerald-600 border-emerald-100")
              )}
              title={isOffline ? t('goOnline') : t('goOffline')}
            >
              {isOffline ? <WifiOff className="w-6 h-6" /> : <Wifi className="w-6 h-6" />}
              <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                {isOffline ? t('offlineMode') : t('onlineMode')}
              </span>
            </button>
            <button
              onClick={handleShare}
              className={cn(
                "btn-3d-secondary p-3 rounded-2xl transition-all relative",
                darkMode ? "text-gold border-amber-900/50" : "text-slate-400"
              )}
              title={t('share')}
            >
              {showShareSuccess ? <Check className="w-6 h-6 text-green-500" /> : <Share2 className="w-6 h-6" />}
              <AnimatePresence>
                {showShareSuccess && (
                  <motion.span
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="absolute -bottom-8 right-0 text-xs font-bold text-green-500 whitespace-nowrap"
                  >
                    {t('linkCopied')}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={cn(
                "btn-3d-secondary p-3 rounded-2xl transition-all",
                darkMode ? "text-gold border-amber-900/50" : "text-slate-400"
              )}
              title={darkMode ? t('lightMode') : t('darkMode')}
            >
              {darkMode ? <Sun className="w-6 h-6" /> : <Moon className="w-6 h-6" />}
            </button>
          </div>

          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className={cn(
              "inline-flex items-center justify-center p-3 rounded-2xl shadow-sm border mb-2 transition-colors",
              darkMode ? "bg-slate-900 border-amber-900/50" : "bg-white border-slate-200"
            )}
          >
            <div className={cn(
              "p-2.5 rounded-xl shadow-lg transition-colors",
              darkMode ? "bg-amber-500 shadow-amber-900/20" : "bg-indigo-600 shadow-indigo-200"
            )}>
              <Zap className={cn("w-6 h-6", darkMode ? "text-dark-blue" : "text-white")} />
            </div>
          </motion.div>
          <h1 className={cn(
            "text-4xl font-extrabold tracking-tight sm:text-5xl transition-colors",
            darkMode ? "text-white" : "text-slate-900"
          )}>
            {uiLang === 'ja' ? (
              <>ミーティング <span className={darkMode ? "text-gold" : "text-indigo-600"}>要約</span></>
            ) : uiLang === 'es' ? (
              <><span className={darkMode ? "text-gold" : "text-indigo-600"}>Resumidor</span> de Reuniones</>
            ) : uiLang === 'fr' ? (
              <><span className={darkMode ? "text-gold" : "text-indigo-600"}>Résumeur</span> de Réunion</>
            ) : uiLang === 'sw' ? (
              <><span className={darkMode ? "text-gold" : "text-indigo-600"}>Muhtasari</span> wa Mkutano</>
            ) : (
              <>Meeting <span className={darkMode ? "text-gold" : "text-indigo-600"}>Summarizer</span></>
            )}
          </h1>
          <p className={cn(
            "text-lg max-w-2xl mx-auto font-medium transition-colors",
            darkMode ? "text-slate-400" : "text-slate-500"
          )}>
            {t('subtitle')}
          </p>
          
          {shareCount !== null && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className={cn(
                "text-xs font-bold uppercase tracking-widest",
                darkMode ? "text-gold/60" : "text-indigo-400"
              )}
            >
              {t('sharedTimes').replace('{count}', shareCount.toString())}
            </motion.div>
          )}

          <div className="flex justify-center pt-6">
            {voiceStatus === 'idle' ? (
              <button
                onClick={startListening}
                className={cn(
                  "btn-3d-emerald flex items-center gap-4 px-10 py-5 rounded-[2rem] text-xl font-black uppercase tracking-[0.2em] transition-all",
                  darkMode ? "bg-amber-500 text-dark-blue shadow-[0_8px_0_rgb(180,130,0)]" : "bg-emerald-600 text-white shadow-[0_8px_0_rgb(5,150,105)]"
                )}
              >
                <Mic className="w-8 h-8" />
                {t('startMeeting')}
              </button>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className={cn(
                  "flex items-center gap-8 p-4 rounded-[2.5rem] border-2 shadow-2xl transition-colors",
                  darkMode ? "bg-slate-950 border-amber-900/30" : "bg-white border-slate-100"
                )}
              >
                <div className="flex items-center gap-4 px-6">
                  <div className="relative">
                    <div className={cn(
                      "w-4 h-4 rounded-full animate-ping absolute inset-0",
                      voiceStatus === 'listening' ? "bg-red-500" : "bg-amber-500"
                    )} />
                    <div className={cn(
                      "w-4 h-4 rounded-full relative",
                      voiceStatus === 'listening' ? "bg-red-500" : "bg-amber-500"
                    )} />
                  </div>
                  <span className={cn(
                    "text-base uppercase tracking-[0.3em] font-black",
                    darkMode ? "text-white" : "text-slate-900"
                  )}>
                    {voiceStatus === 'listening' ? t('recordingLive') : t('meetingPaused')}
                  </span>
                </div>
                
                <div className="flex items-center gap-4 pr-4">
                  <button
                    onClick={voiceStatus === 'listening' ? pauseListening : startListening}
                    className="btn-3d-secondary p-4 rounded-2xl"
                    title={voiceStatus === 'listening' ? t('pause') : t('resume')}
                  >
                    {voiceStatus === 'listening' ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
                  </button>

                  <button
                    onClick={stopListening}
                    className="btn-3d-amber p-4 rounded-2xl bg-rose-500 shadow-[0_6px_0_rgb(190,18,60)]"
                    title={t('stopMeeting')}
                  >
                    <Square className="w-6 h-6" />
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </header>

        <div className="grid gap-10">
          {/* Input Section */}
          <motion.section 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "rounded-[2rem] shadow-xl border overflow-hidden transition-colors",
              darkMode 
                ? "bg-slate-900/50 border-amber-900/30 shadow-black/20" 
                : "bg-white border-slate-100 shadow-slate-200/50"
            )}
          >
            <div className={cn(
              "p-4 sm:p-6 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors",
              darkMode ? "bg-slate-900/80 border-amber-900/30" : "bg-slate-50/30 border-slate-50"
            )}>
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0",
                  darkMode ? "bg-amber-500/10" : "bg-indigo-50"
                )}>
                  <FileText className={cn("w-4 h-4", darkMode ? "text-gold" : "text-indigo-600")} />
                </div>
                <h2 className={cn(
                  "font-bold tracking-tight transition-colors whitespace-nowrap",
                  darkMode ? "text-amber-100" : "text-slate-800"
                )}>Input Notes</h2>
              </div>
              
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <input
                  type="file"
                  id="import-notes"
                  className="hidden"
                  accept=".txt,.md"
                  onChange={importNotes}
                />
                <input
                  type="file"
                  id="import-audio"
                  className="hidden"
                  accept="audio/*"
                  onChange={importAudio}
                />
                
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => document.getElementById('import-notes')?.click()}
                    className="btn-3d-secondary flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider"
                    title={t('importText')}
                  >
                    <FileUp className="w-3 h-3" />
                    <span className="hidden sm:inline">{t('import')}</span>
                  </button>

                  <button 
                    onClick={() => document.getElementById('import-audio')?.click()}
                    disabled={isTranscribing}
                    className="btn-3d-secondary flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                    title={t('importAudio')}
                  >
                    {isTranscribing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mic className="w-3 h-3" />}
                    <span className="hidden sm:inline">{t('audio')}</span>
                  </button>

                  <button 
                    onClick={exportNotes}
                    disabled={!notes.trim()}
                    className="btn-3d-secondary flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                    title={t('exportSummary')}
                  >
                    <FileDown className="w-3 h-3" />
                    <span className="hidden sm:inline">{t('export')}</span>
                  </button>
                </div>

                <div className={cn(
                  "w-px h-4 mx-0.5 sm:mx-1 transition-colors hidden sm:block",
                  darkMode ? "bg-amber-900/30" : "bg-slate-200"
                )} />

                <div className="flex items-center gap-2">
                  <button 
                    onClick={loadSample}
                    className={cn(
                      "btn-3d-secondary flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-colors",
                      darkMode ? "text-gold border-amber-900/50" : "text-indigo-600 border-indigo-100"
                    )}
                  >
                    <History className="w-3 h-3" />
                    <span className="hidden sm:inline">{t('sample')}</span>
                  </button>

                  <button 
                    onClick={() => setIsInputCollapsed(!isInputCollapsed)}
                    className="btn-3d-secondary p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors"
                    title={isInputCollapsed ? t('expand') : t('collapse')}
                  >
                    {isInputCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
            
            <AnimatePresence initial={false}>
              {!isInputCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3, ease: "easeInOut" }}
                  className="overflow-hidden"
                >
                  <div className="p-8">
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t('notesPlaceholder')}
                      className={cn(
                        "w-full h-72 p-6 border-2 rounded-2xl outline-none transition-all resize-none font-sans text-lg leading-relaxed",
                        darkMode 
                          ? "bg-slate-950/50 border-amber-900/20 focus:ring-amber-500/10 focus:border-gold text-amber-50 placeholder:text-slate-600" 
                          : "bg-slate-50/50 border-slate-100 focus:ring-indigo-500/10 focus:border-indigo-500 text-slate-700 placeholder:text-slate-400"
                      )}
                    />
                    {interimTranscript && (
                      <div className={cn(
                        "mt-4 p-3 rounded-xl text-sm italic animate-pulse flex items-center gap-3 border transition-colors",
                        darkMode 
                          ? "bg-amber-500/5 text-gold border-amber-900/20" 
                          : "bg-indigo-50/50 text-indigo-600 border-indigo-100"
                      )}>
                        <div className="flex gap-1">
                          <span className={cn("w-1.5 h-1.5 rounded-full animate-bounce", darkMode ? "bg-gold" : "bg-indigo-500")} />
                          <span className={cn("w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:0.2s]", darkMode ? "bg-gold" : "bg-indigo-500")} />
                          <span className={cn("w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:0.4s]", darkMode ? "bg-gold" : "bg-indigo-500")} />
                        </div>
                        {interimTranscript}...
                      </div>
                    )}
                    <div className="mt-3 flex justify-between items-center">
                      <div className="flex gap-4 items-center">
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-widest flex items-center gap-1.5">
                          <span className={cn("w-1 h-1 rounded-full", darkMode ? "bg-amber-900/50" : "bg-slate-300")} />
                          {wordCount.toLocaleString()} {t('words')}
                        </span>
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-widest flex items-center gap-1.5">
                          <span className={cn("w-1 h-1 rounded-full", darkMode ? "bg-amber-900/50" : "bg-slate-300")} />
                          {notes.length.toLocaleString()} characters
                        </span>
                        <div className={cn(
                          "flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors",
                          isOffline 
                            ? (darkMode ? "bg-rose-500/10 text-rose-400" : "bg-rose-50 text-rose-500")
                            : (darkMode ? "bg-emerald-500/10 text-emerald-400" : "bg-emerald-50 text-emerald-600")
                        )}>
                          {isOffline ? <WifiOff className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
                          {isOffline ? "Local Only" : "Cloud Sync"}
                        </div>
                      </div>
                      {notes.length > 0 && (
                        <button 
                          onClick={() => setNotes('')}
                          className={cn(
                            "text-xs font-bold uppercase tracking-widest transition-colors",
                            darkMode ? "text-amber-900/50 hover:text-rose-400" : "text-slate-400 hover:text-rose-500"
                          )}
                        >
                          Clear All
                        </button>
                      )}
                    </div>
                    
                    <div className="mt-8 flex flex-col sm:flex-row items-stretch gap-4">
                      <div className="relative flex-shrink-0 sm:w-64">
                        <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                          <Languages className="w-4 h-4 text-slate-400" />
                        </div>
                        <select
                          value={targetLang}
                          onChange={(e) => {
                            setTargetLang(e.target.value);
                            if (e.target.value !== 'auto') {
                              setDetectedLang(null);
                            }
                          }}
                          className={cn(
                            "w-full pl-12 pr-10 py-3.5 border-2 rounded-2xl outline-none appearance-none font-bold cursor-pointer transition-all",
                            darkMode 
                              ? "bg-slate-900 border-amber-900/20 focus:ring-amber-500/10 focus:border-gold text-amber-100" 
                              : "bg-white border-slate-100 focus:ring-indigo-500/10 focus:border-indigo-500 text-slate-700"
                          )}
                        >
                          {LANGUAGES.map(lang => (
                            <option key={lang.code} value={lang.code}>
                              Output: {lang.name}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => detectLanguage()}
                          disabled={isDetecting || !notes.trim()}
                          className={cn(
                            "absolute inset-y-0 right-4 flex items-center transition-colors",
                            darkMode ? "text-amber-900/50 hover:text-gold" : "text-slate-400 hover:text-indigo-600"
                          )}
                        >
                          {isDetecting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Search className="w-4 h-4" />
                          )}
                        </button>
                        {detectedLang && (
                          <div className={cn(
                            "absolute -top-6 left-2 text-[10px] font-black uppercase tracking-widest flex items-center gap-1 animate-in fade-in slide-in-from-bottom-1",
                            darkMode ? "text-gold/60" : "text-indigo-500/60"
                          )}>
                            <Sparkles className="w-2.5 h-2.5" />
                            {t('detected')}: {LANGUAGES.find(l => l.code === detectedLang)?.name}
                          </div>
                        )}
                      </div>

                      <button
                        onClick={summarize}
                        disabled={isLoading || !notes.trim() || isOffline}
                        className={cn(
                          "flex-1 py-3.5 px-8 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 transition-all",
                          (isLoading || !notes.trim() || isOffline)
                            ? (darkMode ? "bg-slate-800 text-slate-600 cursor-not-allowed border-amber-900/10" : "bg-slate-100 text-slate-400 cursor-not-allowed border-slate-100")
                            : "btn-3d-primary"
                        )}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-6 h-6 animate-spin" />
                            {t('summarizing')}
                          </>
                        ) : isOffline ? (
                          <>
                            <CloudOff className="w-6 h-6" />
                            {t('offlineMode')}
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-6 h-6" />
                            {t('generateSummary')}
                          </>
                        )}
                      </button>

                      <button
                        onClick={reset}
                        className={cn(
                          "btn-3d-secondary p-3.5 rounded-2xl transition-colors",
                          darkMode ? "text-amber-900/50 hover:text-rose-400 hover:border-rose-900/30" : "text-slate-400 hover:text-rose-500 hover:border-rose-100"
                        )}
                        title={t('clearAll')}
                      >
                        <RotateCcw className="w-6 h-6" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>

          {/* Error Message */}
          <AnimatePresence>
            {error && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className={cn(
                  "border p-4 rounded-xl text-sm flex items-center gap-2 transition-colors",
                  darkMode 
                    ? "bg-rose-500/10 border-rose-900/30 text-rose-400" 
                    : "bg-red-50 border-red-100 text-red-600"
                )}
              >
                <Info className="w-4 h-4 flex-shrink-0" />
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Result Section */}
          <AnimatePresence>
            {summary && (
              <motion.section 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={cn(
                  "rounded-2xl shadow-sm border overflow-hidden transition-colors",
                  darkMode 
                    ? "bg-slate-900/50 border-amber-900/30" 
                    : "bg-white border-slate-200"
                )}
              >
                <div className={cn(
                  "p-4 sm:p-6 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors",
                  darkMode ? "bg-slate-900/80 border-amber-900/30" : "bg-emerald-50/30 border-slate-50"
                )}>
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0",
                      darkMode ? "bg-amber-500/10" : "bg-emerald-50"
                    )}>
                      <Sparkles className={cn("w-4 h-4", darkMode ? "text-gold" : "text-emerald-600")} />
                    </div>
                    <div className="flex flex-col">
                      <h2 className={cn(
                        "font-bold tracking-tight transition-colors whitespace-nowrap",
                        darkMode ? "text-amber-100" : "text-slate-800"
                      )}>{t('aiSummary')}</h2>
                      <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest">
                        {summary.length.toLocaleString()} {t('characters')}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2 flex-wrap justify-start sm:justify-end">
                    {audioBlobRef.current && (
                      <button
                        onClick={exportAudio}
                        className="btn-3d-amber flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider"
                        title={t('downloadAudio')}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t('audio')}</span>
                      </button>
                    )}
                    <div className={cn(
                      "flex p-1 rounded-xl gap-1 transition-colors",
                      darkMode ? "bg-slate-950" : "bg-slate-100"
                    )}>
                      <button
                        onClick={() => exportSummary('md')}
                        className={cn(
                          "px-2 py-1 text-[10px] font-black transition-colors",
                          darkMode ? "text-amber-900/50 hover:text-gold" : "text-slate-500 hover:text-indigo-600"
                        )}
                        title={t('exportMarkdown')}
                      >
                        .MD
                      </button>
                      <button
                        onClick={() => exportSummary('txt')}
                        className={cn(
                          "px-2 py-1 text-[10px] font-black transition-colors",
                          darkMode ? "text-amber-900/50 hover:text-gold" : "text-slate-500 hover:text-indigo-600"
                        )}
                        title={t('exportTxt')}
                      >
                        .TXT
                      </button>
                    </div>
                    <button
                      onClick={copyToClipboard}
                      className={cn(
                        "btn-3d-secondary flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider",
                        copied && (darkMode ? "text-gold border-amber-900/50" : "text-emerald-600 border-emerald-100")
                      )}
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">{copied ? t('copied') : t('copy')}</span>
                    </button>

                      <button
                        onClick={() => {
                          stopSpeaking();
                          setSummary('');
                          setTranslatedSummary(null);
                          setTargetTranslationLang(null);
                          localStorage.removeItem('meeting_summary');
                        }}
                        className={cn(
                          "btn-3d-secondary flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-colors hover:text-rose-500",
                          darkMode ? "text-amber-900/50" : "text-slate-400"
                        )}
                        title={t('clearSummary')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t('clear')}</span>
                      </button>
                    <button
                      onClick={isSpeaking ? stopSpeaking : speakSummary}
                      className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center transition-all shrink-0",
                        isSpeaking 
                          ? "bg-rose-500 text-white shadow-[0_4px_0_rgb(190,18,60)] active:translate-y-1 active:shadow-none animate-pulse" 
                          : "btn-3d-primary"
                      )}
                      title={isSpeaking ? "Stop listening" : "Listen to summary"}
                    >
                      {isSpeaking ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                    </button>
                </div>
              </div>
                <div className="p-8 space-y-8">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-6 border-b border-slate-100 dark:border-amber-900/10">
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
                        darkMode ? "bg-amber-500/10" : "bg-indigo-50"
                      )}>
                        <Languages className={cn("w-5 h-5", darkMode ? "text-gold" : "text-indigo-600")} />
                      </div>
                      <div>
                        <h3 className={cn(
                          "text-sm font-bold uppercase tracking-widest",
                          darkMode ? "text-amber-100" : "text-slate-800"
                        )}>Translate Summary</h3>
                        <p className="text-[10px] text-slate-400 font-medium">Generate a version in another language</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <select
                        value={targetTranslationLang || ''}
                        onChange={(e) => {
                          if (e.target.value) translateSummary(e.target.value);
                        }}
                        disabled={isTranslating}
                        className={cn(
                          "px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border-2 transition-all outline-none cursor-pointer",
                          darkMode 
                            ? "bg-slate-950 border-amber-900/20 text-gold hover:border-gold/30" 
                            : "bg-white border-slate-100 text-slate-700 hover:border-indigo-200",
                          "disabled:opacity-50 disabled:cursor-not-allowed"
                        )}
                      >
                        <option value="" disabled>Select Language</option>
                        {LANGUAGES.filter(l => l.code !== 'auto').map(lang => (
                          <option key={lang.code} value={lang.code}>{lang.name}</option>
                        ))}
                      </select>

                      {translatedSummary && (
                        <button
                          onClick={() => {
                            setTranslatedSummary(null);
                            setTargetTranslationLang(null);
                          }}
                          className={cn(
                            "btn-3d-secondary px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider",
                            darkMode ? "text-rose-400" : "text-rose-500"
                          )}
                        >
                          Original
                        </button>
                      )}
                    </div>
                  </div>

                  {isTranslating ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-4">
                      <div className="relative">
                        <Loader2 className={cn("w-12 h-12 animate-spin", darkMode ? "text-gold" : "text-indigo-600")} />
                        <motion.div
                          animate={{ scale: [1, 1.2, 1] }}
                          transition={{ repeat: Infinity, duration: 2 }}
                          className={cn(
                            "absolute inset-0 rounded-full blur-xl opacity-20",
                            darkMode ? "bg-gold" : "bg-indigo-600"
                          )}
                        />
                      </div>
                      <div className="text-center">
                        <p className={cn("text-sm font-bold uppercase tracking-[0.2em]", darkMode ? "text-amber-100" : "text-slate-800")}>
                          Translating to {LANGUAGES.find(l => l.code === targetTranslationLang)?.name}...
                        </p>
                        <p className="text-xs text-slate-400 mt-1">Gemini is processing your request</p>
                      </div>
                    </div>
                  ) : (
                    <motion.div 
                      key={translatedSummary ? 'translated' : 'original'}
                      initial={{ opacity: 0, x: translatedSummary ? 20 : -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className={cn(
                        "markdown-body prose max-w-none prose-headings:font-bold prose-headings:tracking-tight prose-p:leading-relaxed transition-colors",
                        darkMode ? "prose-invert prose-p:text-amber-50/80 prose-li:text-amber-50/80" : "prose-slate prose-p:text-slate-600 prose-li:text-slate-600"
                      )}
                    >
                      <ReactMarkdown>{translatedSummary || summary}</ReactMarkdown>
                    </motion.div>
                  )}

                  {/* Playback Controls Panel */}
                  <div className={cn(
                    "mt-10 p-4 rounded-2xl border flex items-center justify-center gap-4 transition-colors",
                    darkMode ? "bg-slate-950 border-amber-900/20" : "bg-slate-50 border-slate-100"
                  )}>
                    <div className="flex items-center gap-2 px-3">
                      <Zap className="w-3 h-3 text-amber-500" />
                      <span className="text-[10px] font-black uppercase tracking-tighter text-slate-400">Speed</span>
                    </div>
                    <div className="flex gap-1">
                      {[0.5, 1, 1.5, 2].map((speed) => (
                        <button
                          key={speed}
                          onClick={() => setPlaybackSpeed(speed)}
                          className={cn(
                            "px-3 py-1.5 rounded-xl text-xs font-bold transition-all",
                            playbackSpeed === speed
                              ? (darkMode ? "bg-gold text-slate-950 shadow-lg shadow-amber-500/20" : "bg-indigo-600 text-white shadow-lg shadow-indigo-200")
                              : (darkMode ? "text-amber-900/50 hover:bg-slate-900 hover:text-gold" : "text-slate-400 hover:bg-white hover:shadow-sm")
                          )}
                        >
                          {speed}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Feedback Section */}
                <div className={cn(
                  "p-8 border-t transition-colors",
                  darkMode ? "bg-slate-950/50 border-amber-900/20" : "bg-slate-50/50 border-slate-100"
                )}>
                  <div className="max-w-2xl mx-auto">
                    {!user && authError ? (
                      <div className="text-center py-6 space-y-4">
                        <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">{t('signInToFeedback')}</p>
                        <button
                          onClick={signInWithGoogle}
                          className="btn-3d-secondary px-6 py-3 rounded-2xl text-sm font-bold text-slate-700 flex items-center gap-3 mx-auto"
                        >
                          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="Google" />
                          {t('signInWithGoogle')}
                        </button>
                      </div>
                    ) : !feedbackSubmitted ? (
                      <div className="space-y-6">
                        <div className="flex items-center justify-between">
                          <div className={cn(
                            "flex items-center gap-3 transition-colors",
                            darkMode ? "text-amber-100" : "text-slate-800"
                          )}>
                            <div className={cn(
                              "w-8 h-8 rounded-lg flex items-center justify-center shadow-sm border transition-colors",
                              darkMode ? "bg-slate-900 border-amber-900/30" : "bg-white border-slate-100"
                            )}>
                              <MessageSquare className={cn("w-4 h-4", darkMode ? "text-gold" : "text-indigo-600")} />
                            </div>
                            <span className="text-sm font-bold uppercase tracking-wider">{t('wasHelpful')}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => setFeedbackRating('up')}
                              className={cn(
                                "btn-3d-secondary w-12 h-12 rounded-xl flex items-center justify-center transition-all",
                                feedbackRating === 'up' && (darkMode ? "bg-amber-500/10 text-gold border-amber-500/20 shadow-none translate-y-1" : "bg-emerald-50 text-emerald-600 border-emerald-200 shadow-none translate-y-1")
                              )}
                            >
                              <ThumbsUp className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => setFeedbackRating('down')}
                              className={cn(
                                "btn-3d-secondary w-12 h-12 rounded-xl flex items-center justify-center transition-all",
                                feedbackRating === 'down' && (darkMode ? "bg-rose-500/10 text-rose-400 border-rose-500/20 shadow-none translate-y-1" : "bg-rose-50 text-rose-600 border-rose-200 shadow-none translate-y-1")
                              )}
                            >
                              <ThumbsDown className="w-5 h-5" />
                            </button>
                          </div>
                        </div>

                        {feedbackRating && (
                          <motion.div 
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="space-y-4"
                          >
                            <textarea
                              value={feedbackComment}
                              onChange={(e) => setFeedbackComment(e.target.value)}
                              placeholder={t('feedbackPlaceholder')}
                              className={cn(
                                "w-full p-4 text-sm border-2 rounded-2xl outline-none transition-all resize-none h-28",
                                darkMode 
                                  ? "bg-slate-900 border-amber-900/20 focus:ring-amber-500/10 focus:border-gold text-amber-50 placeholder:text-slate-600" 
                                  : "bg-white border-slate-100 focus:ring-indigo-500/10 focus:border-indigo-500 text-slate-700 placeholder:text-slate-400"
                              )}
                            />
                            <button
                              onClick={submitFeedback}
                              disabled={isSubmittingFeedback}
                              className={cn(
                                "w-full py-4 rounded-2xl font-black uppercase tracking-widest text-sm flex items-center justify-center gap-3 transition-all",
                                darkMode 
                                  ? "bg-amber-500 text-dark-blue shadow-[0_6px_0_rgb(180,130,0)] hover:bg-gold active:translate-y-1 active:shadow-none" 
                                  : "bg-indigo-600 text-white shadow-[0_6px_0_rgb(67,56,202)] hover:bg-indigo-700 active:translate-y-1 active:shadow-none",
                                "disabled:opacity-50 disabled:cursor-not-allowed disabled:translate-y-0 disabled:shadow-none"
                              )}
                            >
                              {isSubmittingFeedback ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                              ) : (
                                <Send className="w-5 h-5" />
                              )}
                              {t('submitFeedback')}
                            </button>
                          </motion.div>
                        )}
                      </div>
                    ) : (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className={cn(
                          "flex flex-col items-center justify-center gap-3 py-8 transition-colors",
                          darkMode ? "text-gold" : "text-emerald-600"
                        )}
                      >
                        <div className={cn(
                          "w-12 h-12 rounded-full flex items-center justify-center transition-colors",
                          darkMode ? "bg-amber-500/10" : "bg-emerald-50"
                        )}>
                          <Check className="w-6 h-6" />
                        </div>
                        <span className="font-bold uppercase tracking-widest text-xs">{t('feedbackSuccess')}</span>
                      </motion.div>
                    )}
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Info */}
        <footer className={cn(
          "mt-16 pb-12 text-center space-y-4 transition-colors",
          darkMode ? "text-slate-500" : "text-slate-400"
        )}>
          <div className="flex flex-col items-center gap-3">
            <div className={cn(
              "px-5 py-2 rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] border transition-all",
              darkMode ? "bg-slate-900 border-amber-900/20 text-gold/60" : "bg-white border-slate-100 text-indigo-500/60 shadow-sm"
            )}>
              {t('designedBy')} ProshachInnovations
            </div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-widest uppercase opacity-60">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('poweredBy')} Gemini AI</span>
            </div>
          </div>
          <p className="text-[10px] opacity-40 uppercase tracking-widest">
            © {new Date().getFullYear()} • {t('footerTagline')}
          </p>
        </footer>
      </div>
    </div>
  );
}
