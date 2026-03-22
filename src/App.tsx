/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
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
  Volume2,
  VolumeX,
  ThumbsUp,
  ThumbsDown,
  Send,
  MessageSquare
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { auth, db } from './firebase';
import { 
  signInAnonymously, 
  onAuthStateChanged, 
  User, 
  GoogleAuthProvider, 
  signInWithPopup 
} from 'firebase/auth';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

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
];

const SAMPLE_NOTES = `顔を拭きましょう。赤お湯で顔を洗って、顔を拭いてください。

- That is a bit of a tough question.
- However, the temple is built on a hill.
- It is like a temple, the building.
- But, you know, since the surrounding area is not that high, the temple is still manageable.
- It is not as high as the temple, it is about half of it.`;

export default function App() {
  const [notes, setNotes] = useState('');
  const [targetLang, setTargetLang] = useState('auto');
  const [summary, setSummary] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const isDetectingRef = useRef(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'listening' | 'paused'>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [user, setUser] = useState<User | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<'up' | 'down' | null>(null);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<boolean>(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);
  const recognitionRef = useRef<any>(null);
  const voiceStatusRef = useRef<'idle' | 'listening' | 'paused'>('idle');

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

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.onend = null; // Prevent restart
      recognitionRef.current.stop();
    }
    setVoiceStatus('idle');
    setInterimTranscript('');
  }, []);

  const pauseListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.onend = null; // Prevent restart
      recognitionRef.current.stop();
    }
    setVoiceStatus('paused');
    setInterimTranscript('');
  }, []);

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
    
    // Use targetLang if not 'auto', otherwise fallback to browser language or English
    const langToUse = targetLang === 'auto' 
      ? (navigator.language || 'en-US') 
      : (targetLang === 'en' ? 'en-US' : targetLang);
    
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
      console.error('Speech recognition error:', event.error);
      
      if (event.error === 'not-allowed') {
        setError('Microphone access denied. Please check your browser permissions.');
        setVoiceStatus('idle');
      } else if (event.error === 'aborted') {
        // Usually manual stop, handled by callbacks
        console.log('Speech recognition aborted');
      } else {
        setError(`Voice input error: ${event.error}`);
        // Attempt restart if it's a transient error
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

  const summarize = async () => {
    if (!notes.trim()) return;

    setIsLoading(true);
    setError(null);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

      // Auto-detect language if it's not already set to something other than English
      // or if the notes are substantial
      if (notes.length > 20) {
        try {
          const detectResponse = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: `Identify the primary language of the following text. 
            Return ONLY the two-letter ISO 639-1 language code (e.g., 'en', 'ja', 'es', 'fr', 'de', 'zh', 'ko', 'vi').
            
            Text:
            ${notes.substring(0, 300)}`,
          });
          const detectedCode = detectResponse.text?.trim().toLowerCase();
          if (detectedCode && LANGUAGES.some(l => l.code === detectedCode)) {
            setTargetLang(detectedCode);
          }
        } catch (detectErr) {
          console.error('Auto-detection failed, proceeding with current selection:', detectErr);
        }
      }

      const langName = LANGUAGES.find(l => l.code === targetLang)?.name || 'English';
      
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Please summarize the following meeting notes. 
        The summary should be professional, concise, and highly scannable.
        
        Structure the summary as follows:
        1. **Overview**: A brief 1-2 sentence summary of the meeting.
        2. **Key Takeaways**: Use concise bullet points for the most important points. Start each point with a strong, active verb (e.g., 'Decided', 'Confirmed', 'Discussed', 'Identified').
        3. **Action Items**: Use concise, directly actionable bullet points for tasks. Start each point with a strong, active verb (e.g., 'Assign', 'Complete', 'Update', 'Schedule'). Include assignees and deadlines if mentioned.
        
        IMPORTANT: The output MUST be in ${langName}.
        
        Meeting Notes:
        ${notes}`,
      });

      setSummary(response.text || 'No summary generated.');
      setSummaryId(crypto.randomUUID()); // Generate a unique ID for this summary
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
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const copyToClipboard = useCallback(() => {
    if (!summary) return;
    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [summary]);

  const exportSummary = useCallback((format: 'txt' | 'md') => {
    if (!summary) return;
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `meeting-summary-${timestamp}.${format}`;
    const blob = new Blob([summary], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [summary]);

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
    if (!summary || isSpeaking) return;
    
    setIsSpeaking(true);
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: summary }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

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
      setError('Failed to generate speech. Please try again.');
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
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            inlineData: {
              data: base64Data,
              mimeType: file.type || 'audio/mpeg'
            }
          },
          { text: "Transcribe this audio file accurately. If there are multiple speakers, try to distinguish them if possible. Return ONLY the transcription." }
        ],
      });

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
    setNotes('');
    setSummary('');
    setError(null);
  };

  const loadSample = () => {
    setNotes(SAMPLE_NOTES);
  };

  const detectLanguage = async (textToDetect?: string) => {
    const sourceText = textToDetect || notes;
    if (!sourceText.trim() || sourceText.length < 10 || isDetectingRef.current) return;

    setIsDetecting(true);
    isDetectingRef.current = true;
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Identify the primary language of the following text. 
        Return ONLY the two-letter ISO 639-1 language code (e.g., 'en', 'ja', 'es', 'fr', 'de', 'zh', 'ko', 'vi').
        If multiple languages are present, choose the most dominant one.
        
        Text:
        ${sourceText.substring(0, 500)}`, // Use first 500 chars for detection
      });

      const detectedCode = response.text?.trim().toLowerCase();
      if (detectedCode && LANGUAGES.some(l => l.code === detectedCode)) {
        const prevLang = targetLang;
        setTargetLang(detectedCode);
        
        // If we were recording in auto mode and detected a specific language,
        // restart recognition with the correct language for better accuracy
        if (prevLang === 'auto' && voiceStatusRef.current === 'listening') {
          stopListening();
          setTimeout(startListening, 500);
        }
      }
    } catch (err) {
      console.error('Language detection error:', err);
    } finally {
      setIsDetecting(false);
      isDetectingRef.current = false;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <header className="mb-8 text-center">
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center justify-center p-3 bg-indigo-600 rounded-2xl shadow-lg shadow-indigo-200 mb-4"
          >
            <Sparkles className="w-8 h-8 text-white" />
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="text-3xl font-bold text-slate-900 tracking-tight"
          >
            Meeting Summarizer
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="mt-2 text-slate-600 max-w-lg mx-auto"
          >
            Transform your multilingual meeting notes into clear, actionable summaries in any language.
          </motion.p>
        </header>

        <div className="grid grid-cols-1 gap-8">
          {/* Input Section */}
          <motion.section 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <h2 className="font-semibold text-slate-800">Meeting Notes</h2>
              </div>
              <div className="flex items-center gap-2">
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
                
                <button 
                  onClick={() => document.getElementById('import-notes')?.click()}
                  className="text-xs font-medium text-slate-600 hover:text-indigo-600 flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white border border-transparent hover:border-slate-200 transition-all"
                  title="Import notes from file"
                >
                  <FileDown className="w-3 h-3" />
                  Import
                </button>

                <button 
                  onClick={() => document.getElementById('import-audio')?.click()}
                  disabled={isTranscribing}
                  className="text-xs font-medium text-slate-600 hover:text-indigo-600 flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white border border-transparent hover:border-slate-200 transition-all disabled:opacity-50"
                  title="Import audio to transcribe"
                >
                  {isTranscribing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mic className="w-3 h-3" />}
                  Audio
                </button>

                <button 
                  onClick={exportNotes}
                  disabled={!notes.trim()}
                  className="text-xs font-medium text-slate-600 hover:text-indigo-600 flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white border border-transparent hover:border-slate-200 transition-all disabled:opacity-50"
                  title="Export notes to file"
                >
                  <Download className="w-3 h-3" />
                  Export
                </button>

                <div className="w-px h-4 bg-slate-200 mx-1" />

                <button 
                  onClick={loadSample}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 flex items-center gap-1 px-2 py-1 rounded-md hover:bg-indigo-50 transition-colors"
                >
                  <History className="w-3 h-3" />
                  Sample
                </button>
              </div>
            </div>
            
            <div className="p-6">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Paste your meeting notes, transcript, or rough jottings here... (Any language supported)"
                className="w-full h-64 p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all resize-none font-sans text-slate-700 placeholder:text-slate-400"
              />
              {interimTranscript && (
                <div className="mt-2 text-sm text-indigo-500 italic animate-pulse flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
                  {interimTranscript}...
                </div>
              )}
              <div className="mt-2 flex justify-end">
                <span className="text-xs text-slate-400 font-mono">
                  {notes.length.toLocaleString()} characters
                </span>
              </div>
              
              <div className="mt-6 flex flex-col sm:flex-row items-center gap-4">
                <div className="relative w-full sm:w-64">
                  <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                    <Languages className="w-4 h-4 text-slate-400" />
                  </div>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none appearance-none text-slate-700 font-medium cursor-pointer"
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
                    className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-indigo-600 disabled:text-slate-200 transition-colors"
                    title="Detect input language"
                  >
                    {isDetecting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <button
                  onClick={summarize}
                  disabled={isLoading || !notes.trim()}
                  className={cn(
                    "w-full sm:flex-1 py-2.5 px-6 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all shadow-md",
                    isLoading || !notes.trim() 
                      ? "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none" 
                      : "bg-indigo-600 text-white hover:bg-indigo-700 active:scale-[0.98] shadow-indigo-200"
                  )}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Summarizing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      Generate Summary
                    </>
                  )}
                </button>

                <button
                  onClick={reset}
                  className="p-2.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                  title="Clear all"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  {voiceStatus === 'idle' ? (
                    <button
                      onClick={startListening}
                      className="p-2.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all flex items-center justify-center"
                      title="Start voice input"
                    >
                      <Mic className="w-5 h-5" />
                    </button>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="flex items-center gap-2"
                    >
                      <span className={cn(
                        "text-[10px] uppercase tracking-widest font-bold px-2 py-0.5 rounded-full",
                        voiceStatus === 'listening' ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-600"
                      )}>
                        {voiceStatus === 'listening' ? 'Listening' : 'Paused'}
                      </span>
                      
                      <button
                        onClick={voiceStatus === 'listening' ? pauseListening : startListening}
                        className={cn(
                          "p-2 rounded-lg transition-all flex items-center justify-center",
                          voiceStatus === 'listening' 
                            ? "bg-amber-50 text-amber-600 hover:bg-amber-100" 
                            : "bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
                        )}
                        title={voiceStatus === 'listening' ? "Pause listening" : "Resume listening"}
                      >
                        {voiceStatus === 'listening' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>

                      <button
                        onClick={stopListening}
                        className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-all flex items-center justify-center"
                        title="Stop listening"
                      >
                        <Square className="w-4 h-4" />
                      </button>
                    </motion.div>
                  )}
                </div>
              </div>
            </div>
          </motion.section>

          {/* Error Message */}
          <AnimatePresence>
            {error && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-xl text-sm flex items-center gap-2"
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
                className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden"
              >
                <div className="p-6 border-b border-slate-100 bg-indigo-50/30 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-indigo-600" />
                    <h2 className="font-semibold text-slate-800">AI Summary</h2>
                    <span className="text-xs text-slate-400 font-mono ml-2">
                      ({summary.length.toLocaleString()} characters)
                    </span>
                  </div>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1 mr-1">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mr-1">Speed</span>
                        <div className="flex rounded-md overflow-hidden border border-slate-100">
                          {[0.75, 1, 1.25, 1.5].map((speed) => (
                            <button
                              key={speed}
                              onClick={() => setPlaybackSpeed(speed)}
                              className={cn(
                                "px-2 py-0.5 text-[10px] font-bold transition-colors border-r border-slate-100 last:border-r-0",
                                playbackSpeed === speed 
                                  ? "bg-indigo-600 text-white" 
                                  : "text-slate-500 hover:bg-slate-50"
                              )}
                            >
                              {speed === 1 ? 'Normal' : `${speed}x`}
                            </button>
                          ))}
                        </div>
                      </div>
                      {audioBlobRef.current && (
                        <button
                          onClick={exportAudio}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-50 text-amber-600 hover:bg-amber-100 transition-all border border-amber-100"
                          title="Download Audio Summary"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Download Audio
                        </button>
                      )}
                      <div className="flex bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <button
                        onClick={() => exportSummary('md')}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 border-r border-slate-200 transition-colors"
                        title="Export as Markdown"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        .md
                      </button>
                      <button
                        onClick={() => exportSummary('txt')}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                        title="Export as Text"
                      >
                        <Download className="w-3.5 h-3.5" />
                        .txt
                      </button>
                    </div>
                    <button
                      onClick={copyToClipboard}
                      className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                      copied 
                        ? "bg-emerald-50 text-emerald-600" 
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    onClick={isSpeaking ? stopSpeaking : speakSummary}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                      isSpeaking 
                        ? "bg-indigo-50 text-indigo-600 animate-pulse" 
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                    )}
                    title={isSpeaking ? "Stop listening" : "Listen to summary"}
                  >
                    {isSpeaking ? (
                      <>
                        <VolumeX className="w-4 h-4" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" />
                        Listen
                      </>
                    )}
                  </button>
                </div>
              </div>
              <div className="p-8">
                <div className="markdown-body prose prose-slate max-w-none">
                    <ReactMarkdown>{summary}</ReactMarkdown>
                  </div>
                </div>

                {/* Feedback Section */}
                <div className="p-6 bg-slate-50 border-t border-slate-100">
                  <div className="max-w-2xl mx-auto">
                    {!user && authError ? (
                      <div className="text-center py-4 space-y-3">
                        <p className="text-sm text-slate-600">Please sign in to provide feedback</p>
                        <button
                          onClick={signInWithGoogle}
                          className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 transition-all flex items-center gap-2 mx-auto"
                        >
                          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-4 h-4" alt="Google" />
                          Sign in with Google
                        </button>
                      </div>
                    ) : !feedbackSubmitted ? (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-slate-600">
                            <MessageSquare className="w-4 h-4" />
                            <span className="text-sm font-medium">Was this summary helpful?</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setFeedbackRating('up')}
                              className={cn(
                                "p-2 rounded-lg transition-all",
                                feedbackRating === 'up' 
                                  ? "bg-emerald-100 text-emerald-600" 
                                  : "bg-white border border-slate-200 text-slate-400 hover:text-emerald-600 hover:border-emerald-200"
                              )}
                            >
                              <ThumbsUp className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => setFeedbackRating('down')}
                              className={cn(
                                "p-2 rounded-lg transition-all",
                                feedbackRating === 'down' 
                                  ? "bg-rose-100 text-rose-600" 
                                  : "bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200"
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
                            className="space-y-3"
                          >
                            <textarea
                              value={feedbackComment}
                              onChange={(e) => setFeedbackComment(e.target.value)}
                              placeholder="Any additional feedback? (optional)"
                              className="w-full p-3 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all resize-none h-24"
                            />
                            <button
                              onClick={submitFeedback}
                              disabled={isSubmittingFeedback}
                              className="w-full py-2.5 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                            >
                              {isSubmittingFeedback ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Send className="w-4 h-4" />
                              )}
                              Submit Feedback
                            </button>
                          </motion.div>
                        )}
                      </div>
                    ) : (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex items-center justify-center gap-2 text-emerald-600 py-4"
                      >
                        <Check className="w-5 h-5" />
                        <span className="font-medium">Thank you for your feedback!</span>
                      </motion.div>
                    )}
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Info */}
        <footer className="mt-12 text-center text-slate-400 text-sm">
          <p>Powered by Gemini AI • Multilingual Support</p>
        </footer>
      </div>
    </div>
  );
}
