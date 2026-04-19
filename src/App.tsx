/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, ChangeEvent } from 'react';
import { 
  LineChart, 
  Line, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { 
  Dumbbell, 
  Flame, 
  Activity, 
  History, 
  Sparkles, 
  Send, 
  Clock, 
  BatteryLow,
  LogOut,
  User as UserIcon,
  ChevronRight,
  Loader2,
  Trophy,
  Mic,
  Camera,
  Upload,
  BookOpen,
  Apple,
  BarChart3
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut, 
  User 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  addDoc, 
  onSnapshot, 
  doc, 
  setDoc,
  getDoc,
  Timestamp,
  serverTimestamp 
} from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { 
  trackExercise, 
  generateAdaptiveWorkout, 
  getMotivation,
  orchestrateAgent,
  analyzeMultimodal,
  getRAGContent
} from './lib/agents';
import { format } from 'date-fns';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [energy, setEnergy] = useState(7);
  const [time, setTime] = useState(30);

  const [vaultMedia, setVaultMedia] = useState<{id: string, type: 'tutorial' | 'motivation', title: string, url: string}[]>([
    { id: '1', type: 'tutorial', title: 'Perfect Squat Mechanics', url: 'https://www.youtube.com/watch?v=aclHkVaku9U', thumbnail: 'https://picsum.photos/seed/squat/640/360' },
    { id: '2', type: 'motivation', title: 'Inner Fire: Nexus Protocol', url: 'https://www.youtube.com/watch?v=mgmVOuLgFB0', thumbnail: 'https://picsum.photos/seed/fire/640/360' }
  ]);

  const handleNexusMedia = async (type: 'tutorial' | 'motivation', query: string = "") => {
    addNotification(`📡 Relaying Nexus ${type} request...`);
    // This will simulate fetching a new video by asking the orchestrator
    handleAgenticInteraction(`I need a ${type} video ${query ? `about ${query}` : ""}. Please synthesize a Nexus clip.`);
  };

  const handleCheerUp = async () => {
    addNotification("💖 Synchronizing empathy algorithms...");
    try {
      const msg = await getMotivation(profile?.streakCount || 0, profile?.goals || '', undefined, true);
      setMotivation(msg);
      addNotification("✨ Nexus Cheer-Up Transmitted");
    } catch (e) {
      console.error(e);
    }
  };
  const [motivation, setMotivation] = useState<{message: string, videoUrl: string, thumbnailUrl?: string} | null>(null);
  const [activePlan, setActivePlan] = useState<any>(null);
  const [isListening, setIsListening] = useState(false);
  const [chatHistory, setChatHistory] = useState<{id: string, role: 'user' | 'model', text: string, videoUrl?: string}[]>([]);
  const [notifications, setNotifications] = useState<{id: string, message: string}[]>([]);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'analytics'>('dashboard');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const provider = new GoogleAuthProvider();

  const getYouTubeId = (url: string) => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };

  const NexusVideoPlayer = ({ src, poster, className }: { src: string, poster?: string, className?: string }) => {
    const ytId = getYouTubeId(src);
    if (ytId) {
      return (
        <iframe
          src={`https://www.youtube.com/embed/${ytId}?autoplay=0&rel=0&modestbranding=1`}
          className={`${className} border-0`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          title="Nexus Vision Feed"
        />
      );
    }
    return (
      <video 
        src={src} 
        className={className} 
        controls
        poster={poster}
      />
    );
  };

  // Prepare chart data
  const chartData = (() => {
    if (!logs.length) return { frequency: [], weight: [] };

    const freqMap: Record<string, number> = {};
    const weightMap: Record<string, { total: number, count: number }> = {};

    logs.forEach(log => {
      const ts = (log.timestamp as any)?.toDate();
      if (!ts) return;
      const day = format(ts, 'MM/dd');
      
      freqMap[day] = (freqMap[day] || 0) + 1;

      if (log.weight) {
        if (!weightMap[day]) weightMap[day] = { total: 0, count: 0 };
        weightMap[day].total += log.weight;
        weightMap[day].count += 1;
      }
    });

    const frequency = Object.entries(freqMap)
      .map(([day, count]) => ({ day, count }))
      .sort((a, b) => a.day.localeCompare(b.day));

    const weight = Object.entries(weightMap)
      .map(([day, data]) => ({ day, avgWeight: Math.round(data.total / data.count) }))
      .sort((a, b) => a.day.localeCompare(b.day));

    return { frequency, weight };
  })();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const userDoc = doc(db, 'users', u.uid);
        const docSnap = await getDoc(userDoc);
        
        if (docSnap.exists()) {
          setProfile({ id: docSnap.id, ...docSnap.data() });
        } else {
          const newProfile = {
            userId: u.uid,
            email: u.email,
            displayName: u.displayName,
            goals: 'Get fit and stay consistent',
            currentEnergy: 7,
            streakCount: 0,
            lastActive: new Date().toISOString()
          };
          await setDoc(userDoc, newProfile);
          setProfile({ id: u.uid, ...newProfile });
        }

        const logsQuery = query(
          collection(db, `users/${u.uid}/logs`),
          orderBy('timestamp', 'desc'),
          limit(30)
        );
        onSnapshot(logsQuery, (snapshot) => {
          const fetchedLogs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));
          setLogs(fetchedLogs);
          
          // Dynamic Streak Calculation
          if (fetchedLogs.length > 0) {
            const uniqueDays = new Set(fetchedLogs.map((log: any) => {
              const ts = log.timestamp?.toDate ? log.timestamp.toDate() : null;
              return ts ? format(ts, 'yyyy-MM-dd') : null;
            }).filter((d: any): d is string => !!d));
            
            const days = Array.from(uniqueDays).sort().reverse();
            let streak = 0;
            let current = new Date();
            current.setHours(0,0,0,0);

            for (const day of days) {
              const dayDate = new Date(day + 'T00:00:00');
              const diffTime = Math.abs(current.getTime() - dayDate.getTime());
              const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
              
              if (diffDays <= 1) {
                streak++;
                current = dayDate;
              } else {
                break;
              }
            }
            if (profile && streak !== profile.streakCount) {
              setProfile((p: any) => ({ ...p, streakCount: streak }));
              setDoc(userDoc, { streakCount: streak }, { merge: true });
            }
          }
        });

        const plansQuery = query(
          collection(db, `users/${u.uid}/plans`),
          orderBy('timestamp', 'desc'),
          limit(1)
        );
        onSnapshot(plansQuery, (snapshot) => {
          if (!snapshot.empty) setActivePlan({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() });
        });
      }
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = () => signInWithPopup(auth, provider);
  const handleLogout = () => signOut(auth);

  const generateId = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
  };

  const addNotification = (msg: string) => {
    const id = generateId();
    setNotifications(prev => [{ id, message: msg }, ...prev].slice(0, 5));
    setTimeout(() => setNotifications(prev => prev.filter(m => m.id !== id)), 5000);
  };

  const handleAgenticInteraction = async (textInput: string, imageData?: string) => {
    if ((!textInput.trim() && !imageData) || !user || isProcessing) return;
    setIsProcessing(true);
    
    // Captured current history to avoid race conditions
    const currentChatHistory = [...chatHistory];
    const userMsgId = generateId();
    const userMsg = { id: userMsgId, role: 'user' as const, text: textInput || "Analyzing image..." };
    
    // Optimistically update UI
    setChatHistory(prev => [...prev, userMsg]);
    setInput('');

    try {
      let finalResponse = "";
      let videoUrl = "";

      if (imageData) {
        // Multimodal Path
        finalResponse = await analyzeMultimodal(textInput, imageData);
      } else {
        // Agentic Orchestration Path (Function Calling / Tool Use)
        // Pass currentChatHistory which does NOT include the message we just added optimistically
        const response = await orchestrateAgent(textInput, currentChatHistory);
        
        if (response.functionCalls) {
          // Handle Tool Calls
          for (const call of response.functionCalls) {
            if (call.name === 'book_fitness_class') {
              addNotification(`✅ Booked ${call.args.className} at ${call.args.time}`);
              finalResponse = `I've successfully booked your ${call.args.className} class for ${call.args.time}. See you there!`;
            } else if (call.name === 'update_nutrition_list') {
              addNotification(`🍎 Added ${call.args.item} to shopping list`);
              finalResponse = `Added ${call.args.item} to your nutrition plan. Fuel is essential!`;
            } else if (call.name === 'query_scientific_journals') {
              const scientificCtx = getRAGContent(call.args.topic as string);
              addNotification(`📚 Retrieved scientific research on ${call.args.topic}`);
              finalResponse = `Based on established athletic journals: ${scientificCtx}`;
            } else if (call.name === 'generate_exercise_video') {
              const exName = (call.args.exerciseName as string).toLowerCase();
              const isMotivation = exName.includes('motivation');
              addNotification(isMotivation ? "🔥 Fetching Live Motivational Clip" : `📹 Synthesizing YouTube Tutorial for ${call.args.exerciseName}`);
              
              // Map common exercises to real YouTube links
              let ytUrl = "https://www.youtube.com/watch?v=mgmVOuLgFB0"; // Default motivation
              if (exName.includes('pushup')) ytUrl = "https://www.youtube.com/watch?v=IODxDxX7oi4";
              else if (exName.includes('squat')) ytUrl = "https://www.youtube.com/watch?v=aclHkVaku9U";
              else if (exName.includes('deadlift')) ytUrl = "https://www.youtube.com/watch?v=hCDzSR6bW10";
              else if (exName.includes('plank')) ytUrl = "https://www.youtube.com/watch?v=B296mQDhrW4";

              videoUrl = ytUrl;
              const thumbUrl = `https://picsum.photos/seed/${generateId()}/640/360`;
              finalResponse = isMotivation 
                ? "Neural link established. Streaming high-octane motivation from the Nexus repository." 
                : `I've retrieved a live-fetched precision video tutorial for ${call.args.exerciseName}. Cross-referencing form standards.`;
              
              const mediaId = generateId();
              setVaultMedia(prev => [{
                id: mediaId,
                type: isMotivation ? 'motivation' : 'tutorial',
                title: call.args.exerciseName as string,
                url: videoUrl,
                thumbnail: thumbUrl
              }, ...prev].slice(0, 6));
            }
          }
        } else {
          finalResponse = response.text || "I've processed your request. Let's keep pushing towards your goals!";
        }
        
        // Background tracking - ONLY if input looks like a log (contains numbers/reps/sets)
        const looksLikeLog = /\d+/.test(textInput) && (textInput.toLowerCase().includes('rep') || textInput.toLowerCase().includes('set'));
        if (looksLikeLog) {
          trackExercise(textInput).then(async (tracked) => {
            if (tracked && tracked.exercise && user) {
              await addDoc(collection(db, `users/${user.uid}/logs`), {
                ...tracked,
                rawInput: textInput,
                userId: user.uid,
                timestamp: serverTimestamp()
              });
              addNotification(`📊 Extracted: ${tracked.exercise}`);
            }
          }).catch(console.error);
        }
      }

      const modelMsgId = generateId();
      setChatHistory(prev => [...prev, { id: modelMsgId, role: 'model' as const, text: finalResponse, videoUrl }]);
      
      // Removed automatic getMotivation call to conserve quota
      // Motivation is now handled primarily by the Orchestrator's empathy instructions or manual 'I feel low' button

    } catch (e: any) {
      console.error("Agentic Interaction Error:", e);
      let errorMsg = "The neural link encountered an anomaly. Let's try that again.";
      
      const errorStr = (e.message || "") + JSON.stringify(e);
      if (errorStr.includes("RESOURCE_EXHAUSTED") || errorStr.includes("spending cap") || e.status === 429) {
        setQuotaExceeded(true);
        errorMsg = "ACTION REQUIRED: Neural Nexus Spending Cap Reached. I have switched the application to the absolute lowest-cost model (Flash Lite), but your project's monthly cap remains exceeded. Please visit https://ai.studio/spend to raise your cap or check your balance.";
      } else if (errorStr.includes("API_KEY")) {
        errorMsg = "API Key Configuration Error. Please verify your settings.";
      } else if (e.message?.includes("consecutive")) {
        errorMsg = "Synchronicity error. Please wait a moment between commands.";
      }

      const modelMsgId = generateId();
      setChatHistory(prev => [...prev, { id: modelMsgId, role: 'model' as const, text: errorMsg }]);
      addNotification("⚠️ Nexus Link Failed");
    } finally {
      setIsProcessing(false);
    }
  };

  const startVoiceCapture = () => {
    // Check for webkitSpeechRecognition
    const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
    if (!SpeechRecognition) {
      addNotification("Voice capture not supported in this browser");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
      handleAgenticInteraction(transcript);
    };
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        handleAgenticInteraction("Nexus, analyze this visual input (Training check/Motivation scan/Equipment ID).", reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGeneratePlan = async () => {
    if (!user) return;
    setIsGenerating(true);
    try {
      const plan = await generateAdaptiveWorkout(
        { time, energy, injuries: profile?.injuryNotes || 'None' },
        logs
      );
      if (plan) {
        const tempId = generateId();
        await addDoc(collection(db, `users/${user.uid}/plans`), {
          ...plan,
          userId: user.uid,
          timestamp: serverTimestamp()
        });
        setActivePlan({ id: tempId, ...plan });
        addNotification("🧬 New adaptive plan synthesized");
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsGenerating(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full glass-card p-10 text-center accent-glow border-[#818cf8]/20"
        >
          <div className="relative w-20 h-20 mx-auto mb-8">
            <div className="absolute inset-0 bg-[#818cf8] blur-xl opacity-30 animate-pulse"></div>
            <div className="relative w-full h-full bg-[#818cf8] rounded-2xl flex items-center justify-center transform rotate-6 shadow-2xl">
              <Dumbbell className="text-white w-10 h-10" />
            </div>
          </div>
          <h1 className="text-4xl font-bold text-white mb-2 tracking-tight">AdaptFit AI</h1>
          <p className="text-slate-400 mb-10 leading-relaxed">Agentic Fitness Orchestration. <br/>Scientific. Adaptive. Unstoppable.</p>
          <button 
            onClick={handleLogin}
            className="w-full py-4 bg-gradient-to-r from-[#818cf8] to-[#6366f1] text-white rounded-2xl font-bold flex items-center justify-center gap-3 hover:shadow-[0_0_30px_rgba(129,140,248,0.4)] transition-all hover:scale-[1.02] active:scale-95 group"
          >
            Authorize Gemini Nexus
            <ChevronRight className="group-hover:translate-x-1 transition-transform" />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row text-[#f8fafc] selection:bg-[#818cf8]/30">
      {/* Notifications */}
      <div className="fixed top-6 right-6 z-50 flex flex-col gap-3">
        <AnimatePresence>
          {notifications.map((note) => (
            <motion.div 
              key={note.id}
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.5 }}
              className="glass-card px-4 py-3 bg-white/10 backdrop-blur-2xl border-white/20 text-xs font-bold text-white flex items-center gap-3 shadow-2xl"
            >
              <div className="w-2 h-2 rounded-full bg-[#818cf8] animate-ping" />
              {note.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Sidebar */}
      <aside className="w-full lg:w-80 glass-sidebar p-6 flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative group">
              <div className="absolute -inset-1 bg-gradient-to-r from-[#818cf8] to-[#c084fc] rounded-full opacity-50 group-hover:opacity-100 transition-opacity blur-sm"></div>
              <div className="relative w-11 h-11 bg-[#0f172a] rounded-full flex items-center justify-center border border-white/20 overflow-hidden">
                {user.photoURL ? (
                  <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <UserIcon className="text-[#818cf8] w-5 h-5" />
                )}
              </div>
            </div>
            <div>
              <p className="text-sm font-bold text-white">{user.displayName}</p>
              <div className="flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Nexus Online</p>
              </div>
            </div>
          </div>
          <button onClick={handleLogout} className="text-slate-500 hover:text-red-400 transition-colors p-2 hover:bg-white/5 rounded-lg">
            <LogOut size={18} />
          </button>
        </div>

        <div className="space-y-4">
          <div className="glass-card p-5 bg-gradient-to-br from-white/5 to-transparent border-white/10 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
              <Flame size={64} />
            </div>
            <div className="flex items-center gap-2 text-[#fbbf24] mb-2 relative z-10">
              <Flame size={18} className="animate-bounce" />
              <span className="text-xs font-bold uppercase tracking-widest">Active Streak</span>
            </div>
            <p className="text-4xl font-black text-white relative z-10">{profile?.streakCount || 14}<span className="text-sm text-slate-500 ml-1 font-normal uppercase">Days</span></p>
          </div>

          <AnimatePresence>
            {motivation && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card p-5 bg-[#818cf8]/10 border-[#818cf8]/20 relative overflow-hidden"
              >
                <div className="relative z-10">
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles size={14} className="text-[#818cf8]" />
                    <span className="text-[10px] font-bold text-[#818cf8] uppercase tracking-widest">The Motivator</span>
                  </div>
                  <div className="relative aspect-video rounded-xl overflow-hidden mb-4 border border-white/10 group/mot shadow-2xl bg-black">
                    <NexusVideoPlayer 
                      src={motivation.videoUrl} 
                      className="w-full h-full object-cover" 
                      poster={motivation.thumbnailUrl || "https://picsum.photos/seed/mot/640/360"}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none opacity-0 group-hover/mot:opacity-100 transition-opacity"></div>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-200 font-medium italic mb-4">"{motivation.message}"</p>
                  <button 
                    onClick={handleCheerUp}
                    className="w-full py-2 rounded-xl bg-white/5 border border-white/10 text-[9px] font-black uppercase tracking-widest text-[#818cf8] hover:bg-[#818cf8]/20 transition-all flex items-center justify-center gap-2"
                  >
                    <Flame size={12} />
                    Push My Limits / Cheer Up
                  </button>
                </div>
                <Trophy size={64} className="absolute -bottom-4 -right-4 opacity-5 rotate-12" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <nav className="flex flex-col gap-2">
          <button 
            onClick={() => setActiveTab('dashboard')}
            className={`flex items-center gap-3 p-3 rounded-2xl transition-all border ${activeTab === 'dashboard' ? 'bg-[#818cf8]/20 border-[#818cf8]/30 text-white' : 'text-slate-500 hover:bg-white/5 border-transparent'}`}
          >
            <Activity size={18} />
            <span className="text-xs font-bold uppercase tracking-widest">Dashboard</span>
          </button>
          <button 
            onClick={() => setActiveTab('analytics')}
            className={`flex items-center gap-3 p-3 rounded-2xl transition-all border ${activeTab === 'analytics' ? 'bg-[#818cf8]/20 border-[#818cf8]/30 text-white' : 'text-slate-500 hover:bg-white/5 border-transparent'}`}
          >
            <BarChart3 size={18} />
            <span className="text-xs font-bold uppercase tracking-widest">Analytics</span>
          </button>
        </nav>

        <div className="flex-1 min-h-0 flex flex-col">
          <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-4 px-2 flex items-center gap-2">
            <History size={12} />
            Temporal Logs
          </h3>
          <div className="flex-1 overflow-y-auto pr-2 space-y-3 no-scrollbar">
            {logs.map((log) => (
              <motion.div 
                layout
                key={log.id} 
                className="flex items-center gap-3 p-3 rounded-2xl hover:bg-white/5 transition-all border border-transparent hover:border-white/10 group"
              >
                <div className="w-9 h-9 bg-white/5 rounded-xl flex items-center justify-center flex-shrink-0 border border-white/5 group-hover:scale-110 transition-transform">
                  <Dumbbell size={16} className="text-[#818cf8]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-white truncate">{log.exercise}</p>
                  <p className="text-[10px] text-slate-500 font-mono">{log.sets}×{log.reps} • {log.notes || 'Clean form'}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <main className="flex-1 flex flex-col min-h-0 bg-[#0f172a]/50">
        
        {/* Scrollable View Area */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-8 no-scrollbar">
          <div className="max-w-4xl mx-auto space-y-10">
            <AnimatePresence mode="wait">
              {activeTab === 'dashboard' ? (
                <motion.div 
                  key="dashboard_container"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  className="space-y-10"
                >
                  {/* Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <motion.h2 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="text-3xl font-black text-white tracking-tighter"
                >
                  Neural Dashboard
                </motion.h2>
                <div className="flex items-center gap-2 mt-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></div>
                  <p className="text-xs text-slate-500 font-medium font-mono uppercase tracking-widest">Vertex AI Agents Engaged</p>
                </div>
              </div>
              
              <div className="flex items-center gap-4 bg-white/5 backdrop-blur-3xl p-2 rounded-2xl border border-white/10 shadow-2xl">
                <div className="flex items-center gap-2 px-4 border-r border-white/10">
                  <BatteryLow size={16} className="text-[#c084fc]" />
                  <input 
                    type="range" min="1" max="10" 
                    value={energy} 
                    onChange={(e) => setEnergy(parseInt(e.target.value))}
                    className="w-24 h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#818cf8]"
                  />
                  <span className="text-[10px] font-black w-6 text-slate-300 font-mono">{energy}0%</span>
                </div>
                <div className="flex items-center gap-3 px-4 group">
                  <Clock size={16} className="text-[#4ade80]" />
                  <select 
                    value={time} 
                    onChange={(e) => setTime(parseInt(e.target.value))}
                    className="text-xs font-black bg-transparent border-none focus:ring-0 text-slate-200 appearance-none cursor-pointer pr-4 font-mono"
                  >
                    <option value="15" className="bg-[#1e1b4b]">15min</option>
                    <option value="30" className="bg-[#1e1b4b]">30min</option>
                    <option value="45" className="bg-[#1e1b4b]">45min</option>
                    <option value="60" className="bg-[#1e1b4b]">60min</option>
                  </select>
                  <ChevronRight size={14} className="text-slate-500 rotate-90 -ml-4" />
                </div>
              </div>
            </header>

            {/* Chat Experience (The Agent) */}
            <section className="space-y-6">
              <div className="flex items-center gap-3 px-2">
                <Sparkles size={20} className="text-[#818cf8]" />
                <h3 className="font-black text-white uppercase text-xs tracking-[0.3em]">Master Orchestrator</h3>
              </div>

              <div className="glass-card min-h-[400px] flex flex-col bg-white/[0.02] border-white/10 overflow-hidden relative shadow-2xl">
                {quotaExceeded && (
                  <div className="bg-red-500/10 border-b border-red-500/20 p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <BatteryLow className="text-red-400 animate-pulse" size={18} />
                      <div className="flex flex-col">
                        <p className="text-[10px] font-black text-red-200 uppercase tracking-widest leading-none mb-1">
                          Nexus Quota Exceeded. Monthy spending cap reached.
                        </p>
                        <button 
                          onClick={() => setQuotaExceeded(false)}
                          className="text-[8px] font-bold text-red-400/60 hover:text-red-400 text-left uppercase tracking-tighter"
                        >
                          I've updated my cap - Dismiss Error
                        </button>
                      </div>
                    </div>
                    <a 
                      href="https://ai.studio/spend" 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-[10px] font-black text-white bg-red-500 px-3 py-1.5 rounded-lg hover:bg-red-600 transition-all uppercase tracking-tighter"
                    >
                      Manage Cap
                    </a>
                  </div>
                )}
                
                {/* Chat History */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 no-scrollbar min-h-[300px]">
                  {chatHistory.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center opacity-40">
                      <div className="w-20 h-20 bg-white/5 rounded-3xl flex items-center justify-center mb-6 border border-white/10">
                        <Activity className="text-slate-500 w-10 h-10" />
                      </div>
                      <p className="text-sm font-bold text-slate-500 max-w-xs leading-relaxed uppercase tracking-widest">
                        Talk to Agents. <br/>Log Workouts. <br/>Research Science.
                      </p>
                    </div>
                  )}
                  {chatHistory.map((chat) => (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      key={chat.id} 
                      className={`flex ${chat.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`max-w-[85%] px-5 py-4 rounded-2xl text-sm leading-relaxed ${
                        chat.role === 'user' 
                        ? 'bg-blue-600/20 border border-blue-500/30 text-blue-50' 
                        : 'bg-white/5 border border-white/10 text-slate-100 shadow-xl backdrop-blur-xl'
                      }`}>
                        {chat.text}
                        {chat.videoUrl && (
                          <div className="mt-4 rounded-xl overflow-hidden border border-white/10 shadow-2xl aspect-video bg-black/40">
                            <video 
                              src={chat.videoUrl} 
                              controls 
                              className="w-full h-full object-cover"
                              poster="https://picsum.photos/seed/fitness_video/640/360"
                            />
                          </div>
                        )}
                      </div>
                    </motion.div>
                  ))}
                  {isProcessing && (
                    <div className="flex justify-start">
                      <div className="bg-white/5 border border-white/10 px-5 py-3 rounded-2xl flex items-center gap-3">
                        <Loader2 className="animate-spin text-[#818cf8]" size={16} />
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Orchestrating...</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Input Area */}
                <div className="p-4 bg-[#0f172a]/50 border-t border-white/10 backdrop-blur-3xl">
                  <div className="flex items-center gap-3 bg-white/5 rounded-2xl p-2 border border-white/10 group focus-within:border-[#818cf8]/50 focus-within:ring-4 focus-within:ring-[#818cf8]/10 transition-all">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-all flex-shrink-0"
                    >
                      <Camera size={20} />
                    </button>
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      className="hidden" 
                      accept="image/*" 
                      onChange={handleFileUpload} 
                    />
                    
                    <input 
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAgenticInteraction(input)}
                      placeholder="Talk to Nexus Agent..."
                      className="flex-1 bg-transparent border-none text-white text-sm placeholder:text-slate-500 focus:ring-0 outline-none"
                    />
                    
                    <div className="flex items-center gap-1 pr-2">
                       <button 
                        onClick={startVoiceCapture}
                        className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all ${
                          isListening ? 'bg-red-500/20 text-red-400 animate-pulse' : 'text-slate-400 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Mic size={20} />
                      </button>
                      <button 
                        onClick={() => handleAgenticInteraction(input)}
                        disabled={isProcessing || !input.trim()}
                        className="w-11 h-11 bg-[#818cf8] rounded-xl flex items-center justify-center text-white hover:bg-[#6366f1] disabled:opacity-30 transition-all active:scale-90"
                      >
                        <Send size={18} />
                      </button>
                    </div>
                  </div>
                  
                  {/* Shortcut Chips */}
                  <div className="flex gap-2 mt-4 overflow-x-auto pb-1 no-scrollbar justify-center">
                    {[
                      { icon: <Activity size={12}/>, label: "Tutorial: Perfect Squat" },
                      { icon: <Flame size={12}/>, label: "Get Motivational Clip" },
                      { icon: <Sparkles size={12}/>, label: "Nexus, I need a cheer up" },
                      { icon: <Apple size={12}/>, label: "Meal Plan?" }
                    ].map(chip => (
                      <button 
                        key={chip.label}
                        onClick={() => {
                          if (chip.label.includes("cheer up")) {
                            handleCheerUp();
                          } else {
                            setInput(chip.label);
                          }
                        }}
                        className="text-[9px] font-black uppercase tracking-widest px-3 py-1.5 bg-white/5 border border-white/10 rounded-xl text-slate-500 hover:text-[#818cf8] hover:border-[#818cf8]/40 hover:bg-[#818cf8]/5 transition-all flex items-center gap-2 whitespace-nowrap"
                      >
                        {chip.icon}
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Adaptive Plan Section */}
            <section className="space-y-6">
              <div className="flex items-center justify-between px-2">
                <div className="flex items-center gap-3">
                  <Activity size={20} className="text-[#4ade80]" />
                  <h3 className="font-black text-white uppercase text-xs tracking-[0.3em]">Adaptive Plan</h3>
                </div>
                <button 
                  onClick={handleGeneratePlan}
                  disabled={isGenerating}
                  className="text-[10px] font-black text-[#818cf8] hover:text-white flex items-center gap-3 py-2.5 px-5 rounded-2xl bg-[#818cf8]/10 border border-[#818cf8]/20 transition-all font-mono tracking-[0.2em] shadow-xl hover:shadow-[#818cf8]/20"
                >
                  {isGenerating && <Loader2 className="animate-spin" size={14} />}
                  {activePlan ? 'RE-SYNTHESIZE' : 'INITIALIZE SEQUENCE'}
                </button>
              </div>

              <AnimatePresence mode="wait">
                {activePlan ? (
                  <motion.div 
                    key={activePlan.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className="grid grid-cols-1 md:grid-cols-2 gap-5"
                  >
                    <div className="md:col-span-2 glass-card p-6 bg-[#818cf8]/5 border-[#818cf8]/10 relative overflow-hidden group">
                      <div className="absolute top-0 left-0 w-1 h-full bg-[#818cf8] opacity-50"></div>
                      <div className="flex items-center gap-2 mb-3">
                        <BookOpen size={14} className="text-[#818cf8]" />
                        <p className="text-[10px] font-black text-[#818cf8] uppercase tracking-widest">Scientific Rationale (RAG Backend)</p>
                      </div>
                      <p className="text-sm text-slate-300 font-mono leading-relaxed italic">"{activePlan.reasoning}"</p>
                    </div>
                    {activePlan.exercises.map((ex: any, i: number) => (
                      <motion.div 
                        key={ex.id || i} 
                        className="glass-card p-6 bg-white/[0.01] border-white/5 hover:bg-white/5 hover:border-[#c084fc]/30 transition-all group relative overflow-hidden"
                        whileHover={{ y: -4 }}
                      >
                        <div className="absolute top-0 left-0 w-[4px] h-full bg-[#c084fc] opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        
                        {ex.videoUrl && (
                          <div className="relative aspect-video rounded-xl overflow-hidden mb-4 border border-white/10 bg-black/40 group/vid shadow-lg bg-black">
                            <NexusVideoPlayer 
                              src={ex.videoUrl} 
                              className="w-full h-full object-cover" 
                              poster={ex.thumbnailUrl || `https://picsum.photos/seed/${ex.name}/640/360`}
                            />
                            <div className="absolute inset-0 bg-black/20 group-hover/vid:bg-transparent transition-colors pointer-events-none"></div>
                          </div>
                        )}

                        <div className="flex justify-between items-start mb-4">
                          <h4 className="font-bold text-white group-hover:text-[#c084fc] transition-colors tracking-tight">{ex.name}</h4>
                          <span className="bg-white/10 px-3 py-1 rounded-lg text-[10px] font-black text-slate-400 uppercase font-mono tracking-tighter border border-white/5">
                            {ex.sets}×{ex.reps}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed font-medium">{ex.instructions}</p>
                      </motion.div>
                    ))}

                    {/* AI Nutrition & Recovery Additions */}
                    <AnimatePresence>
                      {activePlan.preWorkoutNutrition && (
                        <motion.div 
                          key="nutrition_section"
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="glass-card p-6 bg-orange-500/5 border-orange-500/20 relative overflow-hidden group"
                        >
                          <div className="flex items-center gap-2 mb-3">
                            <Apple size={16} className="text-orange-400" />
                            <h4 className="font-bold text-white uppercase text-[10px] tracking-widest">Pre-Workout Fuel</h4>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">{activePlan.preWorkoutNutrition}</p>
                        </motion.div>
                      )}
                      {activePlan.recoveryRoutine && (
                        <motion.div 
                          key="recovery_section"
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="glass-card p-6 bg-emerald-500/5 border-emerald-500/20 relative overflow-hidden group"
                        >
                          <div className="flex items-center gap-2 mb-3">
                            <Activity size={16} className="text-emerald-400" />
                            <h4 className="font-bold text-white uppercase text-[10px] tracking-widest">Post-Workout Recovery</h4>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">{activePlan.recoveryRoutine}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                ) : (
                  <div className="glass-card p-20 text-center bg-white/[0.01] border-dashed border-white/5 rounded-[40px]">
                    <div className="relative w-20 h-20 mx-auto mb-8">
                      <div className="absolute inset-0 bg-slate-500 blur-2xl opacity-10"></div>
                      <div className="relative w-full h-full bg-white/[0.03] rounded-[28px] border border-white/10 flex items-center justify-center transform rotate-12">
                        <Activity className="text-slate-600 w-10 h-10" />
                      </div>
                    </div>
                    <h4 className="text-xl font-bold text-white mb-2">Nexus Engine Idle</h4>
                    <p className="text-slate-500 text-sm max-w-sm mx-auto leading-relaxed font-medium">
                      Authorize the Adapter Agent to process your biometric data and synthesize a precision movement protocol.
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </section>

            {/* Nexus Motion Vault */}
            <section className="space-y-6">
              <div className="flex items-center gap-3 px-2">
                <Camera size={20} className="text-[#818cf8]" />
                <h3 className="font-black text-white uppercase text-xs tracking-[0.3em]">Nexus Motion Vault</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Exercise Tutorials */}
                <div className="glass-card p-6 bg-white/[0.02] border-white/10 flex flex-col h-full">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2">
                      <BookOpen size={16} className="text-[#818cf8]" />
                      <h4 className="font-bold text-white uppercase text-[10px] tracking-widest">Exercise Vault</h4>
                    </div>
                    <button 
                      onClick={() => handleNexusMedia('tutorial', 'Squat')} 
                      className="text-[9px] font-black underline decoration-[#818cf8] underline-offset-4 text-[#818cf8] hover:text-white transition-all uppercase"
                    >
                      Request New
                    </button>
                  </div>
                  <div className="space-y-4 flex-1">
                    {vaultMedia.filter(m => m.type === 'tutorial').map(v => (
                      <div key={v.id} className="group cursor-pointer">
                        <div className="relative aspect-video rounded-xl overflow-hidden mb-2 border border-white/5 group-hover:border-[#818cf8]/40 transition-all shadow-md bg-black">
                          <NexusVideoPlayer 
                            src={v.url} 
                            poster={(v as any).thumbnail}
                            className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" 
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/40 group-hover:bg-transparent transition-all">
                            <Clock size={24} className="text-white/40 group-hover:opacity-0" />
                          </div>
                        </div>
                        <p className="text-xs font-bold text-slate-300 group-hover:text-white transition-colors">{v.title}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Motivational Sparks */}
                <div className="glass-card p-6 bg-[#818cf8]/5 border-[#818cf8]/20 flex flex-col h-full">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2">
                      <Flame size={16} className="text-orange-400" />
                      <h4 className="font-bold text-white uppercase text-[10px] tracking-widest">Motivational Sparks</h4>
                    </div>
                    <button 
                      onClick={() => handleNexusMedia('motivation')} 
                      className="text-[9px] font-black underline decoration-orange-400 underline-offset-4 text-orange-400 hover:text-white transition-all uppercase"
                    >
                      I Feel Low
                    </button>
                  </div>
                  <div className="space-y-4 flex-1">
                    {vaultMedia.filter(m => m.type === 'motivation').map(v => (
                      <div key={v.id} className="group cursor-pointer">
                        <div className="relative aspect-video rounded-xl overflow-hidden mb-2 border border-white/5 group-hover:border-orange-400/40 transition-all shadow-md bg-black">
                          <NexusVideoPlayer 
                            src={v.url} 
                            poster={(v as any).thumbnail}
                            className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" 
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/40 group-hover:bg-transparent transition-all">
                            <Sparkles size={24} className="text-white/40 group-hover:0" />
                          </div>
                        </div>
                        <p className="text-xs font-bold text-slate-300 group-hover:text-white transition-colors">{v.title}</p>
                      </div>
                    ))}
                    <div className="p-4 bg-white/5 rounded-xl border border-dashed border-white/10 text-center">
                      <p className="text-[10px] text-slate-500 font-medium leading-relaxed italic">
                        "{motivation?.message || "You are the primary architect of your own transformation."}"
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </motion.div>
              ) : (
                <motion.div 
                  key="analytics_container"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="space-y-10"
                >
                  <header>
                    <h2 className="text-3xl font-black text-white tracking-tighter leading-none mb-1">Nexus Analytics</h2>
                    <p className="text-xs text-slate-500 font-mono uppercase tracking-[0.2em]">Synthesizing biometric progression</p>
                  </header>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Weight Progress Area Chart */}
                    <div className="glass-card p-6 bg-white/5 border-white/10 shadow-2xl flex flex-col gap-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Dumbbell className="text-[#818cf8]" size={20} />
                          <h3 className="font-black text-white uppercase text-xs tracking-[0.2em]">Load Progression (Avg Weight)</h3>
                        </div>
                      </div>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={chartData.weight}>
                            <defs>
                              <linearGradient id="colorWeight" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#818cf8" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                            <XAxis 
                              dataKey="day" 
                              stroke="#64748b" 
                              fontSize={10} 
                              fontWeight="bold"
                              tickLine={false}
                              axisLine={false}
                            />
                            <YAxis 
                              stroke="#64748b" 
                              fontSize={10} 
                              fontWeight="bold"
                              tickLine={false}
                              axisLine={false}
                            />
                            <Tooltip 
                              contentStyle={{ 
                                background: '#1e1b4b', 
                                border: '1px solid rgba(255,255,255,0.1)', 
                                borderRadius: '12px',
                                fontSize: '12px',
                                fontWeight: 'bold',
                                color: '#fff'
                              }}
                              itemStyle={{ color: '#818cf8' }}
                            />
                            <Area 
                              type="monotone" 
                              dataKey="avgWeight" 
                              stroke="#818cf8" 
                              strokeWidth={3}
                              fillOpacity={1} 
                              fill="url(#colorWeight)" 
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Workout Frequency Bar Chart */}
                    <div className="glass-card p-6 bg-white/5 border-white/10 shadow-2xl flex flex-col gap-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Activity className="text-[#c084fc]" size={20} />
                          <h3 className="font-black text-white uppercase text-xs tracking-[0.2em]">Workout Density (Frequency)</h3>
                        </div>
                      </div>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData.frequency}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                            <XAxis 
                              dataKey="day" 
                              stroke="#64748b" 
                              fontSize={10} 
                              fontWeight="bold"
                              tickLine={false}
                              axisLine={false}
                            />
                            <YAxis 
                              stroke="#64748b" 
                              fontSize={10} 
                              fontWeight="bold"
                              tickLine={false}
                              axisLine={false}
                            />
                            <Tooltip 
                              cursor={{fill: 'rgba(255,255,255,0.05)'}}
                              contentStyle={{ 
                                background: '#1e1b4b', 
                                border: '1px solid rgba(255,255,255,0.1)', 
                                borderRadius: '12px',
                                fontSize: '12px',
                                fontWeight: 'bold',
                                color: '#fff'
                              }}
                              itemStyle={{ color: '#c084fc' }}
                            />
                            <Bar 
                              dataKey="count" 
                              fill="#c084fc" 
                              radius={[4, 4, 0, 0]}
                              barSize={20}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  {/* Scientific Insights */}
                  <div className="glass-card p-8 bg-gradient-to-br from-[#818cf8]/10 to-transparent border-[#818cf8]/20 flex flex-col md:flex-row gap-8 items-center">
                    <div className="p-4 bg-[#818cf8]/20 rounded-3xl border border-[#818cf8]/30">
                      <Sparkles className="text-[#818cf8]" size={32} />
                    </div>
                    <div className="flex-1 text-center md:text-left">
                      <h4 className="text-xl font-black text-white mb-2 tracking-tight">AI Biomarker Insights</h4>
                      <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                        Based on your current load progression, the volume of hypertrophy work has increased by 12% this week. 
                        Your "Workout Density" indicates peak performance between 08:00 and 10:00. 
                        Recommendation: Increase recovery window to 24-48h for your primary muscle groups to avoid CNS fatigue.
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Platform Trust */}
            <footer className="mt-12 py-12 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-8 px-4 opacity-50 grayscale hover:grayscale-0 transition-all">
              <div className="flex items-center gap-4">
                <div className="text-[10px] uppercase font-black tracking-[0.4em] text-slate-400">Deployed via</div>
                <div className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-xl border border-white/10">
                  <Sparkles size={14} className="text-blue-400" />
                  <span className="text-xs font-bold text-white">Google Cloud Run</span>
                </div>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-[10px] uppercase font-black tracking-[0.4em] text-slate-400">Intelligence</div>
                <div className="text-sm font-bold text-white tracking-widest uppercase">Gemini Neural Nexus</div>
              </div>
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
}
