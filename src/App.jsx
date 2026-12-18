import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize, Settings,
  Search, Plus, Edit2, Trash2, X, ChevronLeft, ChevronRight,
  Star, Clock, Film, Tv, Shield, Check, AlertCircle,
  SlidersHorizontal, TrendingUp, Calendar, Globe, Link as LinkIcon,
  Copy, RefreshCw, Loader2, RotateCcw, RotateCw, LogOut, Languages
} from 'lucide-react';

const ADMIN_PIN = '6808';
const LANGUAGES = ['All', 'Telugu', 'Hindi', 'Tamil', 'Malayalam', 'Kannada', 'English'];
const GENRES = ['All', 'Action', 'Drama', 'Thriller', 'Sci-Fi', 'Comedy', 'Romance', 'Horror', 'Adventure'];
const QUALITIES = ['4K', '1080p', '720p', '480p', 'HD'];

const SAMPLE_MOVIES = [
  {
    id: 'sample-1',
    title: 'Neon Horizon',
    logo: '',
    type: 'Movie',
    description: 'In a futuristic metropolis lit by neon rains, a rogue pilot uncovers a signal that could rewrite the fate of humanity.',
    poster: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&q=80',
    backdrop: 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=1600&q=80',
    year: 2025,
    language: 'English',
    genre: 'Sci-Fi',
    rating: 8.8,
    duration: '2h 14m',
    featured: true,
    trending: true,
    enabled: true,
    sources: [
      { label: 'English (1080p)', quality: '1080p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4' }
    ]
  },
  {
    id: 'sample-2',
    title: 'Crimson Tide Rising',
    logo: '',
    type: 'Movie',
    description: 'An intense high-stakes thriller following a deep-sea rescue crew trapped in uncharted waters.',
    poster: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=600&q=80',
    backdrop: 'https://images.unsplash.com/photo-1440404653325-ab127d49abc1?w=1600&q=80',
    year: 2024,
    language: 'Telugu',
    genre: 'Thriller',
    rating: 8.4,
    duration: '2h 05m',
    featured: false,
    trending: true,
    enabled: true,
    sources: [
      { label: 'Telugu (HD)', quality: 'HD', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4' }
    ]
  }
];

function detectFormat(url = '') {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.m3u8')) return 'HLS';
  if (clean.endsWith('.mpd')) return 'DASH';
  if (clean.endsWith('.mkv')) return 'MKV';
  if (clean.endsWith('.webm')) return 'WEBM';
  if (clean.endsWith('.mp4') || clean.endsWith('.m4v')) return 'MP4';
  return 'STREAM';
}

function formatTime(seconds) {
  if (!seconds || isNaN(seconds) || seconds < 0) return '00:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function VideoPlayerModal({ movie, proxyUrl, onClose }) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const hideTimerRef = useRef(null);

  const sources = movie?.sources?.length ? movie.sources : [];
  const [activeSourceIdx, setActiveSourceIdx] = useState(0);
  const activeSource = sources[activeSourceIdx] || sources[0];
  const rawUrl = activeSource?.url || '';
  const playUrl = useMemo(() => {
    if (!rawUrl) return '';
    if (!proxyUrl) return rawUrl;
    const base = proxyUrl.replace(/\/$/, '');
    return `${base}/?url=${encodeURIComponent(rawUrl)}`;
  }, [rawUrl, proxyUrl]);

  const storageKey = `cineplay_progress_${movie.id}`;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [showAudioMenu, setShowAudioMenu] = useState(false);
  const [audioTracks, setAudioTracks] = useState([]);
  const [activeAudioIdx, setActiveAudioIdx] = useState(0);

  const resetHideTimer = () => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (isPlaying && !showSpeedMenu && !showAudioMenu) {
        setShowControls(false);
      }
    }, 3000);
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    resetHideTimer();
  };

  const skip = (delta) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
    resetHideTimer();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
  };

  const handleVolumeChange = (val) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = val;
    v.muted = val === 0;
    setVolume(val);
    setIsMuted(val === 0);
  };

  const changeSpeed = (rate) => {
    const v = videoRef.current;
    if (v) v.playbackRate = rate;
    setPlaybackRate(rate);
    setShowSpeedMenu(false);
  };

  const selectNativeAudio = (idx) => {
    const v = videoRef.current;
    if (v?.audioTracks) {
      for (let i = 0; i < v.audioTracks.length; i++) {
        v.audioTracks[i].enabled = i === idx;
      }
    }
    setActiveAudioIdx(idx);
    setShowAudioMenu(false);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration || 0);
    setIsBuffering(false);

    // Resume playback from saved timestamp
    try {
      const saved = parseFloat(localStorage.getItem(storageKey) || '0');
      if (saved > 5 && saved < (v.duration || 0) - 10) {
        v.currentTime = saved;
      }
    } catch {}

    // Detect native audio tracks if supported
    if (v.audioTracks && v.audioTracks.length > 0) {
      const list = [];
      for (let i = 0; i < v.audioTracks.length; i++) {
        const t = v.audioTracks[i];
        list.push({ label: t.label || t.language || `Track ${i + 1}` });
      }
      setAudioTracks(list);
    }

    v.play().catch(() => {});
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setCurrentTime(v.currentTime);
    try {
      if (v.currentTime > 3) {
        localStorage.setItem(storageKey, String(v.currentTime));
      }
    } catch {}
  };

  const remaining = Math.max(0, (duration || 0) - currentTime);

  return (
    <div
      ref={containerRef}
      onMouseMove={resetHideTimer}
      onTouchStart={resetHideTimer}
      className="fixed inset-0 z-50 bg-black flex items-center justify-center select-none"
    >
      <video
        ref={videoRef}
        src={playUrl}
        className="w-full h-full object-contain bg-black"
        playsInline
        onClick={togglePlay}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => setIsBuffering(false)}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
      />

      {/* Buffering Spinner */}
      {isBuffering && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <Loader2 className="w-12 h-12 text-[#E50914] animate-spin" />
        </div>
      )}

      {/* Top Bar */}
      <div className={`absolute top-0 inset-x-0 z-30 flex items-center justify-between p-4 bg-gradient-to-b from-black/90 to-transparent transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div className="flex items-center gap-3">
          <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            {movie.logo ? (
              <img src={movie.logo} alt={movie.title} className="h-8 sm:h-10 max-w-[180px] object-contain" />
            ) : (
              <h2 className="text-white font-semibold">{movie.title}</h2>
            )}
            <p className="text-xs text-[#E50914]">{activeSource?.quality || 'HD'} • {detectFormat(rawUrl)}</p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-[#E50914] text-white">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Center Controls (-10s / Play-Pause / +10s) - Works in Fullscreen */}
      <div className={`absolute inset-0 z-20 flex items-center justify-center gap-8 sm:gap-14 pointer-events-none transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
        <button
          onClick={() => skip(-10)}
          className="pointer-events-auto p-3 sm:p-4 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur-sm transition transform active:scale-95 flex flex-col items-center"
          title="Back 10s"
        >
          <RotateCcw className="w-7 h-7 sm:w-9 sm:h-9" />
          <span className="text-[10px] font-bold mt-0.5">10</span>
        </button>

        <button
          onClick={togglePlay}
          className="pointer-events-auto p-4 sm:p-5 rounded-full bg-[#E50914]/90 hover:bg-[#E50914] text-white shadow-2xl transition transform active:scale-95"
        >
          {isPlaying ? <Pause className="w-8 h-8 sm:w-10 sm:h-10 fill-current" /> : <Play className="w-8 h-8 sm:w-10 sm:h-10 fill-current ml-0.5" />}
        </button>

        <button
          onClick={() => skip(10)}
          className="pointer-events-auto p-3 sm:p-4 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur-sm transition transform active:scale-95 flex flex-col items-center"
          title="Forward 10s"
        >
          <RotateCw className="w-7 h-7 sm:w-9 sm:h-9" />
          <span className="text-[10px] font-bold mt-0.5">10</span>
        </button>
      </div>

      {/* Bottom Controls */}
      <div className={`absolute bottom-0 inset-x-0 z-30 p-4 pt-12 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {/* Progress Bar + Remaining Time on Right */}
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs text-zinc-300 font-mono w-14">{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => {
              const t = parseFloat(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = t;
              setCurrentTime(t);
            }}
            className="flex-1 h-1.5 accent-[#E50914] cursor-pointer"
          />
          <span className="text-xs text-zinc-200 font-mono w-16 text-right">-{formatTime(remaining)}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          {/* Left: Play/Pause + Volume */}
          <div className="flex items-center gap-3">
            <button onClick={togglePlay} className="text-white hover:text-[#E50914] p-1">
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button onClick={toggleMute} className="text-white hover:text-[#E50914] p-1">
              {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
              className="w-20 sm:w-24 h-1 accent-white cursor-pointer"
            />
          </div>

          {/* Right: Audio/Language + Speed + Fullscreen */}
          <div className="flex items-center gap-2 relative">
            {/* Audio / Language Selector */}
            {(audioTracks.length > 0 || sources.length > 1) && (
              <div className="relative">
                <button
                  onClick={() => { setShowAudioMenu(!showAudioMenu); setShowSpeedMenu(false); }}
                  className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-xs flex items-center gap-1"
                >
                  <Languages className="w-4 h-4" />
                  <span className="hidden sm:inline">Audio</span>
                </button>
                {showAudioMenu && (
                  <div className="absolute bottom-10 right-0 bg-zinc-950 border border-zinc-800 rounded-lg shadow-xl py-1 min-w-[140px]">
                    {audioTracks.length > 0
                      ? audioTracks.map((t, i) => (
                          <button
                            key={i}
                            onClick={() => selectNativeAudio(i)}
                            className={`w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-800 ${activeAudioIdx === i ? 'text-[#E50914] font-bold' : 'text-zinc-200'}`}
                          >
                            {t.label}
                          </button>
                        ))
                      : sources.map((s, i) => (
                          <button
                            key={i}
                            onClick={() => { setActiveSourceIdx(i); setShowAudioMenu(false); }}
                            className={`w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-800 ${activeSourceIdx === i ? 'text-[#E50914] font-bold' : 'text-zinc-200'}`}
                          >
                            {s.label || s.quality || `Source ${i + 1}`}
                          </button>
                        ))}
                  </div>
                )}
              </div>
            )}

            {/* Playback Speed */}
            <div className="relative">
              <button
                onClick={() => { setShowSpeedMenu(!showSpeedMenu); setShowAudioMenu(false); }}
                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
              >
                {playbackRate}x
              </button>
              {showSpeedMenu && (
                <div className="absolute bottom-10 right-0 bg-zinc-950 border border-zinc-800 rounded-lg shadow-xl py-1 min-w-[90px]">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                    <button
                      key={r}
                      onClick={() => changeSpeed(r)}
                      className={`w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-800 ${playbackRate === r ? 'text-[#E50914] font-bold' : 'text-zinc-200'}`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button onClick={toggleFullscreen} className="text-white hover:text-[#E50914] p-1">
              {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MovieDetailsModal({ movie, onClose, onPlay }) {
  if (!movie) return null;
  return (
    <div className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="relative w-full max-w-3xl bg-[#181818] rounded-xl overflow-hidden shadow-2xl border border-zinc-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-64 sm:h-80 w-full">
          <img
            src={movie.backdrop || movie.poster}
            alt={movie.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#181818] via-[#181818]/40 to-transparent" />
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-black/70 hover:bg-[#E50914] text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-6 left-6 right-6">
            <div className="flex flex-wrap items-center gap-2 text-xs mb-2">
              <span className="text-emerald-400 font-bold">{Math.round((movie.rating || 8) * 10)}% Match</span>
              <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.year}</span>
              <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.language}</span>
              <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.genre}</span>
              <span className="px-2 py-0.5 rounded bg-[#E50914] text-white font-semibold">{movie.type}</span>
            </div>
            {movie.logo ? (
              <img src={movie.logo} alt={movie.title} className="max-h-20 sm:max-h-24 max-w-[260px] object-contain drop-shadow-2xl" />
            ) : (
              <h2 className="text-2xl sm:text-4xl font-black text-white">{movie.title}</h2>
            )}
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onPlay(movie)}
              className="px-6 py-2.5 rounded bg-white hover:bg-zinc-200 text-black font-bold flex items-center gap-2 text-sm"
            >
              <Play className="w-4 h-4 fill-current" /> Play
            </button>
            {movie.duration && (
              <span className="text-xs text-zinc-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> {movie.duration}
              </span>
            )}
          </div>
          <p className="text-zinc-300 text-sm leading-relaxed">{movie.description}</p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [movies, setMovies] = useState(SAMPLE_MOVIES);
  const [view, setView] = useState('home'); // 'home' | 'movies' | 'series' | 'admin'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [playingMovie, setPlayingMovie] = useState(null);
  const [proxyUrl, setProxyUrl] = useState(() => {
    try { return localStorage.getItem('cineplay_proxy') || ''; } catch { return ''; }
  });

  // Admin state
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [toast, setToast] = useState('');

  const emptyForm = {
    id: '',
    title: '',
    logo: '',
    type: 'Movie',
    description: '',
    poster: '',
    backdrop: '',
    year: 2025,
    language: 'Telugu',
    genre: 'Action',
    rating: 8.5,
    duration: '2h 10m',
    featured: false,
    trending: true,
    enabled: true,
    sources: [{ label: 'HD', quality: '1080p', url: '' }]
  };
  const [form, setForm] = useState(emptyForm);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  useEffect(() => {
    try { localStorage.setItem('cineplay_proxy', proxyUrl); } catch {}
  }, [proxyUrl]);

  const activeMovies = useMemo(() => movies.filter((m) => m.enabled !== false), [movies]);
  const featuredMovie = useMemo(() => activeMovies.find((m) => m.featured) || activeMovies[0], [activeMovies]);

  const filteredMovies = useMemo(() => {
    return activeMovies.filter((m) => {
      if (view === 'movies' && m.type !== 'Movie') return false;
      if (view === 'series' && m.type !== 'Web Series') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.title.toLowerCase().includes(q) ||
          (m.genre || '').toLowerCase().includes(q) ||
          (m.language || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeMovies, view, searchQuery]);

  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (pinInput === ADMIN_PIN) {
      setIsAdminUnlocked(true);
      setPinError('');
      setPinInput('');
    } else {
      setPinError('Incorrect PIN');
    }
  };

  const handleSaveMovie = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const cleanSources = form.sources.filter((s) => s.url.trim());
    const payload = {
      ...form,
      id: form.id || `m-${Date.now()}`,
      sources: cleanSources.length ? cleanSources : [{ label: 'HD', quality: 'HD', url: '' }]
    };
    setMovies((prev) => {
      const exists = prev.some((m) => m.id === payload.id);
      return exists ? prev.map((m) => (m.id === payload.id ? payload : m)) : [payload, ...prev];
    });
    setForm(emptyForm);
    showToast('Saved! Click "Copy Catalog JSON" to publish for everyone.');
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(movies, null, 2));
      showToast('Catalog JSON copied! Paste into SAMPLE_MOVIES in GitHub.');
    } catch {
      showToast('Could not copy automatically.');
    }
  };

  return (
    <div className="min-h-screen bg-[#141414] text-white font-sans">
      {/* Toast */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 px-4 py-2.5 rounded-lg bg-[#E50914] text-white text-sm font-medium shadow-xl">
          {toast}
        </div>
      )}

      {/* Navbar */}
      <header className="fixed top-0 inset-x-0 z-30 h-16 px-4 sm:px-10 flex items-center justify-between bg-gradient-to-b from-black/90 to-transparent backdrop-blur-xs">
        <div className="flex items-center gap-6">
          <button
            onClick={() => setView('home')}
            className="text-2xl sm:text-3xl font-black tracking-tighter text-[#E50914]"
          >
            CINEPLAY
          </button>
          <nav className="hidden sm:flex items-center gap-5 text-sm">
            {[
              { id: 'home', label: 'Home' },
              { id: 'series', label: 'Series' },
              { id: 'movies', label: 'Movies' }
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={view === item.id ? 'text-white font-bold' : 'text-zinc-300 hover:text-white'}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {view !== 'admin' && (
            <div className="relative hidden md:block">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                placeholder="Titles, genres, languages..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-3 py-1.5 rounded bg-black/70 border border-zinc-700 text-xs text-white focus:outline-none focus:border-white w-52"
              />
            </div>
          )}
          <button
            onClick={() => setView(view === 'admin' ? 'home' : 'admin')}
            className="px-3 py-1.5 rounded bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold flex items-center gap-1.5"
          >
            <Shield className="w-3.5 h-3.5 text-[#E50914]" />
            <span>{view === 'admin' ? 'Exit Admin' : 'Admin'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {view === 'admin' ? (
        <main className="pt-24 pb-16 px-4 sm:px-10 max-w-5xl mx-auto">
          {!isAdminUnlocked ? (
            <form onSubmit={handleAdminLogin} className="max-w-sm mx-auto mt-16 p-6 rounded-xl bg-[#181818] border border-zinc-800 space-y-4">
              <h1 className="text-xl font-bold text-center">Admin Access</h1>
              <input
                type="password"
                placeholder="Enter PIN"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-zinc-900 border border-zinc-700 text-white text-center tracking-widest"
              />
              {pinError && <p className="text-xs text-[#E50914] text-center">{pinError}</p>}
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E50914] hover:bg-red-700 font-bold text-sm">
                Unlock
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-black">Admin Dashboard</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleCopyJson}
                    className="px-3 py-2 rounded-lg bg-[#E50914] hover:bg-red-700 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Catalog JSON
                  </button>
                  <button
                    onClick={() => { setMovies(SAMPLE_MOVIES); showToast('Reset to default catalog'); }}
                    className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reset to Default
                  </button>
                  <button
                    onClick={() => setIsAdminUnlocked(false)}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-xs flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Lock
                  </button>
                </div>
              </div>

              {/* Proxy URL */}
              <div className="p-4 rounded-xl bg-[#181818] border border-zinc-800 space-y-2">
                <label className="text-xs text-zinc-400 font-semibold flex items-center gap-1.5">
                  <LinkIcon className="w-3.5 h-3.5" /> Cloudflare Worker Proxy URL (Optional)
                </label>
                <input
                  placeholder="https://your-worker.workers.dev"
                  value={proxyUrl}
                  onChange={(e) => setProxyUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
              </div>

              {/* Add / Edit Form */}
              <form onSubmit={handleSaveMovie} className="p-5 rounded-xl bg-[#181818] border border-zinc-800 space-y-4">
                <h2 className="font-bold text-lg">{form.id ? 'Edit Movie' : 'Add New Movie / Series'}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Title"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  >
                    <option value="Movie">Movie</option>
                    <option value="Web Series">Web Series</option>
                  </select>
                  <select
                    value={form.language}
                    onChange={(e) => setForm({ ...form, language: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  >
                    {LANGUAGES.filter((l) => l !== 'All').map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                  <input
                    placeholder="Poster URL"
                    value={form.poster}
                    onChange={(e) => setForm({ ...form, poster: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                  <input
                    placeholder="Backdrop URL"
                    value={form.backdrop}
                    onChange={(e) => setForm({ ...form, backdrop: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                  <input
                    placeholder="Movie Logo URL (Optional PNG)"
                    value={form.logo || ''}
                    onChange={(e) => setForm({ ...form, logo: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                </div>
                <textarea
                  placeholder="Description"
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-400">Video Sources</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, sources: [...form.sources, { label: '', quality: '1080p', url: '' }] })}
                      className="text-xs text-[#E50914] font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Source
                    </button>
                  </div>
                  {form.sources.map((src, i) => (
                    <div key={i} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        placeholder="Label (e.g. Telugu)"
                        value={src.label}
                        onChange={(e) => {
                          const next = [...form.sources];
                          next[i] = { ...next[i], label: e.target.value };
                          setForm({ ...form, sources: next });
                        }}
                        className="sm:col-span-3 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                      />
                      <select
                        value={src.quality}
                        onChange={(e) => {
                          const next = [...form.sources];
                          next[i] = { ...next[i], quality: e.target.value };
                          setForm({ ...form, sources: next });
                        }}
                        className="sm:col-span-2 px-2 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                      >
                        {QUALITIES.map((q) => <option key={q} value={q}>{q}</option>)}
                      </select>
                      <input
                        placeholder="Direct Video URL (.mp4 / .m3u8)"
                        value={src.url}
                        onChange={(e) => {
                          const next = [...form.sources];
                          next[i] = { ...next[i], url: e.target.value };
                          setForm({ ...form, sources: next });
                        }}
                        className="sm:col-span-7 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <button type="submit" className="px-5 py-2 rounded-lg bg-[#E50914] hover:bg-red-700 font-bold text-sm">
                    {form.id ? 'Update Movie' : 'Add Movie'}
                  </button>
                  {form.id && (
                    <button type="button" onClick={() => setForm(emptyForm)} className="px-4 py-2 rounded-lg bg-zinc-800 text-sm">
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              {/* Library List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {movies.map((m) => (
                  <div key={m.id} className="p-3 rounded-xl bg-[#181818] border border-zinc-800 flex items-center gap-3">
                    <img src={m.poster || m.backdrop} alt={m.title} className="w-16 h-20 object-cover rounded bg-zinc-900" />
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-sm truncate">{m.title}</h3>
                      <p className="text-xs text-zinc-400">{m.year} • {m.language} • {m.type}</p>
                    </div>
                    <button onClick={() => setForm(m)} className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setMovies((prev) => prev.filter((item) => item.id !== m.id))}
                      className="p-2 rounded bg-zinc-800 hover:bg-[#E50914] text-zinc-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      ) : (
        <main className="pb-16">
          {/* Hero Billboard */}
          {featuredMovie && !searchQuery && (
            <section className="relative h-[70vh] sm:h-[82vh] w-full overflow-hidden">
              <img
                src={featuredMovie.backdrop || featuredMovie.poster}
                alt={featuredMovie.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#141414] via-[#141414]/60 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-transparent to-black/40" />

              <div className="relative z-10 h-full flex flex-col justify-end px-4 sm:px-12 pb-16 sm:pb-24 max-w-2xl space-y-4">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold tracking-widest uppercase text-zinc-200">
                  <span className="text-[#E50914] text-lg font-black">N</span>
                  <span>{featuredMovie.type === 'Web Series' ? 'SERIES' : 'FILM'}</span>
                </div>
                {featuredMovie.logo ? (
                  <img
                    src={featuredMovie.logo}
                    alt={featuredMovie.title}
                    className="max-h-24 sm:max-h-36 max-w-[260px] sm:max-w-[420px] object-contain drop-shadow-2xl"
                  />
                ) : (
                  <h1 className="text-4xl sm:text-6xl font-black text-white leading-tight drop-shadow-2xl">
                    {featuredMovie.title}
                  </h1>
                )}
                <div className="flex items-center gap-3 text-xs sm:text-sm text-zinc-200">
                  <span className="text-emerald-400 font-bold">{Math.round((featuredMovie.rating || 8) * 10)}% Match</span>
                  <span>{featuredMovie.year}</span>
                  <span>•</span>
                  <span>{featuredMovie.language}</span>
                  <span>•</span>
                  <span>{featuredMovie.genre}</span>
                </div>
                <p className="text-sm sm:text-base text-zinc-300 line-clamp-3">{featuredMovie.description}</p>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={() => setPlayingMovie(featuredMovie)}
                    className="px-6 py-2.5 rounded bg-white hover:bg-zinc-200 text-black font-bold flex items-center gap-2 text-sm"
                  >
                    <Play className="w-4 h-4 fill-current" /> Play
                  </button>
                  <button
                    onClick={() => setSelectedMovie(featuredMovie)}
                    className="px-6 py-2.5 rounded bg-zinc-500/50 hover:bg-zinc-500/70 text-white font-bold backdrop-blur-sm text-sm"
                  >
                    More Info
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Landscape Movie Grid */}
          <section className={`px-4 sm:px-12 ${featuredMovie && !searchQuery ? '-mt-8 relative z-20' : 'pt-24'}`}>
            <h2 className="text-lg sm:text-xl font-bold mb-4">
              {searchQuery ? `Search Results for "${searchQuery}"` : 'Trending Now'}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {filteredMovies.map((m) => (
                <div
                  key={m.id}
                  onClick={() => setSelectedMovie(m)}
                  className="group relative aspect-video rounded-md overflow-hidden bg-zinc-900 cursor-pointer transition-transform duration-300 hover:scale-105 hover:z-10 shadow-lg"
                >
                  <img
                    src={m.backdrop || m.poster}
                    alt={m.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-90 group-hover:opacity-100 transition-opacity" />
                  <div className="absolute bottom-2.5 left-3 right-3">
                    <h3 className="text-sm font-bold truncate text-white">{m.title}</h3>
                    <p className="text-[11px] text-zinc-300">{m.year} • {m.language}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </main>
      )}

      {/* Details Modal */}
      {selectedMovie && (
        <MovieDetailsModal
          movie={selectedMovie}
          onClose={() => setSelectedMovie(null)}
          onPlay={(m) => {
            setSelectedMovie(null);
            setPlayingMovie(m);
          }}
        />
      )}

      {/* Video Player Modal */}
      {playingMovie && (
        <VideoPlayerModal
          movie={playingMovie}
          proxyUrl={proxyUrl}
          onClose={() => setPlayingMovie(null)}
        />
      )}
    </div>
  );
}
