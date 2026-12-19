import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize,
  Search, Plus, Edit2, Trash2, X, ChevronLeft,
  Tv, Shield, Check, AlertCircle, ExternalLink,
  RotateCcw, RotateCw, Loader2, LogOut,
  Sparkles, TrendingUp, Calendar, Globe, Link as LinkIcon,
  Copy, RefreshCw
} from 'lucide-react';

const LANGUAGES = ['Telugu', 'Tamil', 'Hindi', 'Malayalam', 'Kannada', 'English'];
const GENRES = ['Action', 'Drama', 'Sci-Fi', 'Thriller', 'Romance', 'Comedy', 'Horror', 'Adventure', 'Crime'];
const QUALITIES = ['360p', '480p', '720p', '1080p', '4K'];

const detectFormat = (url = '') => {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.m3u8')) return 'HLS';
  if (clean.endsWith('.mpd')) return 'DASH';
  if (clean.endsWith('.webm')) return 'WEBM';
  if (clean.endsWith('.mkv')) return 'MKV';
  if (clean.endsWith('.mov') || clean.endsWith('.m4v') || clean.endsWith('.mp4')) return 'MP4';
  return 'DIRECT';
};

const SAMPLE_MOVIES = [
  {
    "id": "m_1797597565746",
    "title": "ENE Repeat",
    "type": "Movie",
    "description": "The gang from Ee Nagaraniki Emaindi is back with Part 2, bringing the same chaos, friendships, and unfiltered love for life, but this time with plenty of unfinished business. As old bonds are tested and new adventures unfold, another unforgettable ride filled with fun, madness, and heartfelt moments begins.",
    "poster": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTB_e5P9PSzCkY2xw60-i0EptCE3dfUax62YaMbXe23Vw&s=10",
    "backdrop": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTB_e5P9PSzCkY2xw60-i0EptCE3dfUax62YaMbXe23Vw&s=10",
    "trailerUrl": "",
    "year": 2026,
    "language": "Telugu",
    "genre": "Comedy",
    "rating": 8,
    "cast": "",
    "featured": true,
    "trending": false,
    "enabled": true,
    "sources": [
      {
        "label": "Mirror",
        "quality": "1080p",
        "url": "https://rd8.seedr.cc/ff_get/1421649/6043919340/www.5MovieRulz.company%20-%20ENE%20Repeat%20%282026%29%201080p%20Telugu%20HQ%20HDRip%20-%20HEVC%20-%20x265%20-%20%28DD%2B5.1%20-%20192Kbps%20%26%20AAC%29%20-%201.5GB%20-%20ESub.mp4?st=dyw2NWb6uBkj5zut5ierVw&e=1797688313"
      },
      {
        "label": "Mirror",
        "quality": "720p",
        "url": "https://rd3.seedr.cc/ff_get/1421649/6043919675/www.5MovieRulz.company%20-%20ENE%20Repeat%20%282026%29%20Telugu%20HQ%20HDRip%20-%20x264%20-%20AAC%20-%20700MB%20-%20ESub.mkv?st=PX13kdCFww_9aOvH8wZW5Q&e=1797683890"
      }
    ],
    "subtitles": [],
    "seasons": [],
    "logo": "https://cdn.shopify.com/s/files/1/0723/6884/8953/files/p_ene_title_1.png?v=1794083187"
  },
  {
    "id": "m_1797595286336",
    "title": "Orijinal",
    "type": "Movie",
    "description": "Orijinal is a time-travel story that blends humour, fantasy, thriller, and emotion. At its heart is the unusual bond between two versions of the same person from different timelines, whose unexpected encounter leads to a unique journey of friendship, identity, and fate.",
    "poster": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRLjr4v5nc7WMsfRN6yT_izSuykgwyKPYKuGeBCaVz1TA&s=10",
    "backdrop": "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRLjr4v5nc7WMsfRN6yT_izSuykgwyKPYKuGeBCaVz1TA&s=10",
    "trailerUrl": "",
    "year": 2026,
    "language": "Telugu",
    "genre": "Drama",
    "rating": 8,
    "cast": "",
    "featured": false,
    "trending": false,
    "enabled": true,
    "sources": [
      {
        "label": "Direct HD",
        "quality": "1080p",
        "url": "https://nw35.seedr.cc/ff_get/1421649/6043437882/Mouni%20-%20Orijinal.mp4?st=t2oIsvG8snB89xwgHk-HgQ&e=1797676633"
      }
    ],
    "subtitles": [],
    "seasons": []
  }
];

const VideoPlayerModal = ({ movie, initialEpisode, onClose, proxyUrl }) => {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const [currentEp] = useState(initialEpisode || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [videoError, setVideoError] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [audioTracks, setAudioTracks] = useState([]);
  const [activeAudioIdx, setActiveAudioIdx] = useState(0);
  const [showAudioMenu, setShowAudioMenu] = useState(false);
  const [activeSourceIdx, setActiveSourceIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))
  );

  const allSources = currentEp
    ? [{ label: `S${currentEp.season}E${currentEp.number}`, quality: currentEp.quality || 'HD', url: currentEp.url }]
    : movie.sources || [];
  const activeSource = allSources[activeSourceIdx] || allSources[0];
  const rawUrl = activeSource?.url || '';
  const finalUrl =
    proxyUrl && rawUrl && !rawUrl.startsWith(proxyUrl)
      ? `${proxyUrl.replace(/\/$/, '')}/?url=${encodeURIComponent(rawUrl)}`
      : rawUrl;
  const progressKey = `cineplay_progress_${movie.id}_${
    currentEp ? `s${currentEp.season}e${currentEp.number}` : 'main'
  }`;

  const fmtTime = (sec) => {
    if (!sec || isNaN(sec) || sec < 0) return '0:00';
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const secs = Math.floor(sec % 60);
    if (hrs > 0) return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const remainingTime = Math.max(0, (duration || 0) - currentTime);

  const skipTime = (seconds) => {
    const v = videoRef.current;
    if (!v) return;
    const dur = isNaN(v.duration) ? Infinity : v.duration;
    v.currentTime = Math.max(0, Math.min(dur, v.currentTime + seconds));
    handleMouseMove();
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    handleMouseMove();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (v) v.muted = nextMuted;
    handleMouseMove();
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    setIsMuted(val === 0);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
    handleMouseMove();
  };

  const handleSpeedChange = (rate) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
    setShowSpeedMenu(false);
    handleMouseMove();
  };

  const syncAudioTracks = () => {
    const v = videoRef.current;
    if (!v || !v.audioTracks || v.audioTracks.length === 0) return;
    const tracks = Array.from(v.audioTracks).map((t, idx) => ({
      id: idx,
      label: t.label || t.language || `Audio ${idx + 1}`
    }));
    setAudioTracks(tracks);
    const enabledIdx = Array.from(v.audioTracks).findIndex((t) => t.enabled);
    setActiveAudioIdx(enabledIdx >= 0 ? enabledIdx : 0);
  };

  const handleSelectAudioTrack = (idx) => {
    setActiveAudioIdx(idx);
    if (videoRef.current?.audioTracks) {
      Array.from(videoRef.current.audioTracks).forEach((t, i) => {
        t.enabled = i === idx;
      });
    }
    setShowAudioMenu(false);
    handleMouseMove();
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    const vid = videoRef.current;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (el?.requestFullscreen) {
        el.requestFullscreen()
          .then(() => {
            screen.orientation?.lock?.('landscape').catch(() => {});
          })
          .catch(() => {
            vid?.webkitEnterFullscreen?.();
          });
      } else if (el?.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      } else if (vid?.webkitEnterFullscreen) {
        vid.webkitEnterFullscreen();
      }
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
      screen.orientation?.unlock?.();
      setIsFullscreen(false);
    }
    handleMouseMove();
  };

  const handleMouseMove = () => {
    setShowControls(true);
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (isPlaying) setShowControls(false);
    }, 3000);
  };

  useEffect(() => {
    const onResize = () =>
      setIsMobile(window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    window.addEventListener('resize', onResize);
    const onFsChange = () =>
      setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    setVideoError('');
    setIsLoading(false);

    if (!isMobile && videoRef.current) {
      videoRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setShowControls(true);
        });
    }

    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      clearTimeout(hideTimerRef.current);
    };
  }, [finalUrl, isMobile]);

  if (isMobile) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between select-none">
        <div className="flex items-center justify-between px-3 py-3 bg-gradient-to-b from-black to-transparent">
          <div className="flex items-center gap-2.5 min-w-0">
            <button onClick={onClose} className="p-2 rounded-full bg-white/10 text-white shrink-0">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              {movie.logo ? (
                <img src={movie.logo} alt={movie.title} className="h-7 max-w-[140px] object-contain" />
              ) : (
                <h2 className="text-white text-sm font-semibold truncate">{movie.title}</h2>
              )}
              <p className="text-[11px] text-[#E50914]">
                {activeSource?.quality || 'HD'} • {detectFormat(rawUrl)}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-white/10 text-white shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative flex-1 min-h-[240px] flex items-center justify-center bg-black px-2">
          {videoError && (
            <div className="absolute top-3 inset-x-3 z-20 p-3 rounded-xl bg-red-950/90 border border-red-700 text-xs text-red-100 space-y-2">
              <p>{videoError}</p>
              {rawUrl && (
                <a
                  href={rawUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline font-semibold text-white"
                >
                  Open video link directly <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
          <video
            key={finalUrl}
            ref={videoRef}
            src={finalUrl}
            controls
            playsInline
            preload="metadata"
            onPlay={() => {
              setIsPlaying(true);
              setVideoError('');
            }}
            onPause={(e) => {
              setIsPlaying(false);
              if (e.currentTarget.currentTime > 2) {
                localStorage.setItem(progressKey, String(e.currentTarget.currentTime));
              }
            }}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration || 0;
              setDuration(dur);
              const saved = parseFloat(localStorage.getItem(progressKey) || '0');
              if (saved > 2 && (!dur || saved < dur - 5)) {
                e.currentTarget.currentTime = saved;
              }
            }}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime || 0;
              if (t > 2) localStorage.setItem(progressKey, String(t));
            }}
            onError={(e) => {
              const code = e.currentTarget.error?.code;
              setVideoError(
                `Unable to play this video on mobile (Error code: ${code || 'unknown'}). Note: .mkv / x265 files often require MP4 or VLC on mobile.`
              );
            }}
            onEnded={() => localStorage.removeItem(progressKey)}
            className="w-full max-h-[75vh] object-contain bg-black rounded-lg"
          />
        </div>

        <div className="p-3 bg-zinc-950 border-t border-white/10 flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
              <button
                key={rate}
                onClick={() => handleSpeedChange(rate)}
                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  playbackRate === rate ? 'bg-[#E50914] text-white' : 'bg-white/10 text-zinc-300'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>
          {allSources.length > 1 && (
            <select
              value={activeSourceIdx}
              onChange={(e) => setActiveSourceIdx(Number(e.target.value))}
              className="bg-zinc-900 border border-zinc-700 text-xs text-white rounded-lg px-2 py-1"
            >
              {allSources.map((s, i) => (
                <option key={i} value={i}>
                  {s.label || s.quality}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onTouchStart={handleMouseMove}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-center items-center select-none"
    >
      <div
        className={`absolute top-0 inset-x-0 z-30 flex items-center justify-between p-4 bg-gradient-to-b from-black/90 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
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
            <p className="text-xs text-[#E50914]">
              {activeSource?.quality || 'HD'} • {detectFormat(rawUrl)}
            </p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-[#E50914] text-white">
          <X className="w-5 h-5" />
        </button>
      </div>

      <video
        key={finalUrl}
        ref={videoRef}
        src={finalUrl}
        autoPlay
        playsInline
        onClick={() => {
          setShowSpeedMenu(false);
          setShowAudioMenu(false);
          togglePlay();
        }}
        onPlay={() => {
          setIsPlaying(true);
          setIsLoading(false);
          setVideoError('');
        }}
        onPause={(e) => {
          setIsPlaying(false);
          setShowControls(true);
          if (e.currentTarget.currentTime > 2) {
            localStorage.setItem(progressKey, String(e.currentTarget.currentTime));
          }
        }}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration || 0;
          setDuration(dur);
          const saved = parseFloat(localStorage.getItem(progressKey) || '0');
          if (saved > 2 && (!dur || saved < dur - 5)) {
            e.currentTarget.currentTime = saved;
            setCurrentTime(saved);
          }
          syncAudioTracks();
        }}
        onCanPlay={syncAudioTracks}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime || 0;
          setCurrentTime(t);
          if (t > 2) localStorage.setItem(progressKey, String(t));
        }}
        onEnded={() => localStorage.removeItem(progressKey)}
        onError={() => setVideoError('Unable to load this video URL. Check format or proxy.')}
        className="w-full h-full object-contain cursor-pointer"
      />

      {isLoading && !videoError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <Loader2 className="w-10 h-10 text-[#E50914] animate-spin" />
        </div>
      )}

      {videoError && (
        <div className="absolute top-20 z-30 max-w-md mx-4 p-4 rounded-xl bg-red-950/90 border border-red-700 text-xs text-red-100 text-center space-y-2">
          <p>{videoError}</p>
          {rawUrl && (
            <a
              href={rawUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline font-semibold text-white"
            >
              Open video link directly <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Netflix-style Pause Info Overlay */}
      {!isPlaying && !isLoading && !videoError && currentTime > 0 && (
        <div
          onClick={togglePlay}
          className="absolute inset-0 z-10 bg-gradient-to-r from-black/85 via-black/50 to-transparent flex items-center px-6 sm:px-14 transition-opacity duration-500 cursor-pointer"
        >
          <div className="max-w-lg space-y-3 sm:space-y-4 pointer-events-none mb-20">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">
              You&apos;re watching
            </p>
            {movie.logo ? (
              <img
                src={movie.logo}
                alt={movie.title}
                className="max-h-16 sm:max-h-24 max-w-[220px] sm:max-w-[320px] object-contain drop-shadow-2xl"
              />
            ) : (
              <h2 className="text-3xl sm:text-5xl font-black text-white leading-tight drop-shadow-lg">
                {movie.title}
              </h2>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-200">
              <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30">
                ★ {movie.rating || 8.0}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/10">{movie.year}</span>
              <span className="px-2 py-0.5 rounded bg-white/10">{movie.language}</span>
              <span className="px-2 py-0.5 rounded bg-white/10">{movie.genre}</span>
              <span className="px-2 py-0.5 rounded bg-[#E50914] text-white font-semibold">
                {currentEp ? `S${currentEp.season} E${currentEp.number}` : 'Paused'}
              </span>
            </div>
            {movie.description && (
              <p className="text-xs sm:text-sm text-zinc-200/90 leading-relaxed line-clamp-3">
                {movie.description}
              </p>
            )}
            {movie.cast && (
              <p className="text-[11px] text-zinc-400">
                <span className="text-zinc-200 font-semibold">Cast:</span> {movie.cast}
              </p>
            )}
          </div>
        </div>
      )}

      <div
        className={`absolute inset-0 z-20 flex items-center justify-center gap-8 sm:gap-16 pointer-events-none transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            skipTime(-10);
          }}
          className="pointer-events-auto flex flex-col items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-sm border border-white/20 transition transform hover:scale-110 active:scale-95 shadow-2xl"
          title="Backward 10s"
        >
          <RotateCcw className="w-6 h-6 sm:w-7 sm:h-7" />
          <span className="text-[10px] font-bold leading-none mt-0.5">-10s</span>
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          className="pointer-events-auto flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#E50914]/90 hover:bg-[#E50914] text-white transition transform hover:scale-110 active:scale-95 shadow-2xl"
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? (
            <Pause className="w-8 h-8 sm:w-9 sm:h-9 fill-current" />
          ) : (
            <Play className="w-8 h-8 sm:w-9 sm:h-9 fill-current ml-1" />
          )}
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            skipTime(10);
          }}
          className="pointer-events-auto flex flex-col items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-sm border border-white/20 transition transform hover:scale-110 active:scale-95 shadow-2xl"
          title="Forward 10s"
        >
          <RotateCw className="w-6 h-6 sm:w-7 sm:h-7" />
          <span className="text-[10px] font-bold leading-none mt-0.5">+10s</span>
        </button>
      </div>

      <div
        className={`absolute bottom-0 inset-x-0 z-30 px-4 sm:px-6 pb-4 pt-12 bg-gradient-to-t from-black/95 via-black/75 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs text-zinc-300 font-mono shrink-0">{fmtTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = val;
              setCurrentTime(val);
            }}
            className="flex-1 h-1.5 accent-[#E50914] bg-zinc-700 rounded-lg cursor-pointer"
          />
          <span className="text-xs text-white font-mono font-semibold shrink-0" title="Time Remaining">
            -{fmtTime(remainingTime)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={toggleMute}
              className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition"
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              className="w-20 sm:w-28 h-1 accent-[#E50914] bg-zinc-600 rounded-lg cursor-pointer"
              title="Volume"
            />
          </div>

          <div className="flex items-center gap-2 sm:gap-3 relative">
            <div className="relative">
              <button
                onClick={() => {
                  setShowSpeedMenu((s) => !s);
                  setShowAudioMenu(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
                title="Playback Speed"
              >
                {playbackRate}x
              </button>
              {showSpeedMenu && (
                <div className="absolute bottom-11 right-0 bg-zinc-900/95 border border-zinc-700 rounded-xl p-2 shadow-2xl min-w-[90px] space-y-1">
                  <p className="text-[10px] text-zinc-400 px-2 pb-1 font-semibold uppercase">Speed</p>
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                    <button
                      key={rate}
                      onClick={() => handleSpeedChange(rate)}
                      className={`w-full text-left px-2.5 py-1 rounded-lg text-xs transition ${
                        playbackRate === rate ? 'bg-[#E50914] text-white font-bold' : 'text-zinc-200 hover:bg-zinc-800'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => {
                  setShowAudioMenu((a) => !a);
                  setShowSpeedMenu(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                title="Audio / Language"
              >
                <Globe className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {audioTracks.length > 0
                    ? audioTracks[activeAudioIdx]?.label
                    : activeSource?.label || movie.language || 'Audio'}
                </span>
              </button>
              {showAudioMenu && (
                <div className="absolute bottom-11 right-0 bg-zinc-900/95 border border-zinc-700 rounded-xl p-2 shadow-2xl min-w-[160px] space-y-1">
                  {audioTracks.length > 0 && (
                    <>
                      <p className="text-[10px] text-zinc-400 px-2 pb-1 font-semibold uppercase">Audio Tracks</p>
                      {audioTracks.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => handleSelectAudioTrack(t.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                            activeAudioIdx === t.id ? 'bg-[#E50914] text-white font-bold' : 'text-zinc-200 hover:bg-zinc-800'
                          }`}
                        >
                          <span className="truncate">{t.label}</span>
                          {activeAudioIdx === t.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                    </>
                  )}
                  {allSources.length > 1 && (
                    <>
                      <p className="text-[10px] text-zinc-400 px-2 pt-1 pb-1 font-semibold uppercase">
                        Language / Source
                      </p>
                      {allSources.map((src, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            setActiveSourceIdx(i);
                            setShowAudioMenu(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                            activeSourceIdx === i ? 'bg-[#E50914] text-white font-bold' : 'text-zinc-200 hover:bg-zinc-800'
                          }`}
                        >
                          <span className="truncate">{src.label || `Source ${i + 1}`}</span>
                          <span className="text-[10px] opacity-80">{src.quality}</span>
                        </button>
                      ))}
                    </>
                  )}
                  {audioTracks.length === 0 && allSources.length <= 1 && (
                    <p className="text-[11px] text-zinc-400 px-2 py-1">Default: {movie.language || 'Original'}</p>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition shrink-0"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const MovieDetailsModal = ({ movie, onClose, onPlay }) => {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl bg-[#181818] border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl my-auto"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/70 hover:bg-[#E50914] text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative h-56 sm:h-80">
          <img src={movie.backdrop || movie.poster} alt={movie.title} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#181818] via-[#181818]/40 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs mb-2">
                <span className="text-emerald-400 font-bold">{Math.round((movie.rating || 8) * 10)}% Match</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.year}</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.language}</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.genre}</span>
                <span className="px-2 py-0.5 rounded bg-[#E50914] text-white font-semibold">{movie.type}</span>
              </div>
              {movie.logo ? (
                <img
                  src={movie.logo}
                  alt={movie.title}
                  className="max-h-20 sm:max-h-24 max-w-[260px] object-contain drop-shadow-2xl"
                />
              ) : (
                <h2 className="text-2xl sm:text-4xl font-black text-white">{movie.title}</h2>
              )}
            </div>
            {(movie.sources?.length > 0 || movie.seasons?.[0]?.episodes?.[0]) && (
              <button
                onClick={() =>
                  onPlay(
                    movie,
                    movie.seasons?.[0]?.episodes?.[0]
                      ? { ...movie.seasons[0].episodes[0], season: movie.seasons[0].number }
                      : null
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded bg-white hover:bg-white/85 text-black font-bold transition shadow-lg"
              >
                <Play className="w-5 h-5 fill-current" /> Play
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <p className="text-zinc-200 text-sm sm:text-base leading-relaxed">{movie.description}</p>
          {movie.cast && (
            <p className="text-xs sm:text-sm text-zinc-400">
              <span className="text-zinc-200 font-semibold">Cast:</span> {movie.cast}
            </p>
          )}

          {movie.seasons?.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-zinc-800">
              <h3 className="text-white font-bold flex items-center gap-2">
                <Tv className="w-4 h-4 text-[#E50914]" /> Episodes
              </h3>
              {movie.seasons.map((s) => (
                <div key={s.number} className="space-y-2">
                  <p className="text-xs text-[#E50914] font-semibold">Season {s.number}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {s.episodes.map((ep) => (
                      <button
                        key={ep.number}
                        onClick={() => onPlay(movie, { ...ep, season: s.number })}
                        className="flex items-center justify-between p-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left transition"
                      >
                        <div>
                          <p className="text-sm text-white font-medium">
                            E{ep.number}. {ep.title}
                          </p>
                          <p className="text-xs text-zinc-400">
                            {ep.quality || 'HD'} • {detectFormat(ep.url)}
                          </p>
                        </div>
                        <Play className="w-4 h-4 text-white fill-current shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const MovieRow = ({ title, movies, onSelect, iconType, ranked = false }) => {
  if (!movies.length) return null;
  const renderIcon = () => {
    if (iconType === 'trending') return <TrendingUp className="w-4 h-4 text-[#E50914]" />;
    if (iconType === 'calendar') return <Calendar className="w-4 h-4 text-[#E50914]" />;
    if (iconType === 'tv') return <Tv className="w-4 h-4 text-[#E50914]" />;
    return null;
  };
  return (
    <section className="space-y-3 group/row">
      <h2 className="text-base sm:text-xl font-bold text-white tracking-tight flex items-center gap-2 px-1">
        {renderIcon()}
        {title}
      </h2>
      <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-4 scrollbar-thin">
        {movies.map((m, idx) => {
          const num = String(idx + 1).padStart(2, '0');
          return (
            <button
              key={m.id}
              onClick={() => onSelect(m)}
              className={`group relative shrink-0 text-left focus:outline-none ${
                ranked ? 'flex items-end w-52 sm:w-64' : 'w-44 sm:w-56 md:w-60'
              }`}
            >
              {ranked && (
                <span
                  className="text-6xl sm:text-7xl font-black leading-none select-none -mr-3 z-10 text-[#0a0a0c]"
                  style={{ WebkitTextStroke: '2px rgba(255,255,255,0.45)' }}
                >
                  {idx + 1}
                </span>
              )}
              <div className="w-full space-y-2">
                <div className="relative aspect-video rounded-xl overflow-hidden bg-zinc-900 border border-white/5 group-hover:border-white/25 group-hover:scale-[1.03] transition-all duration-300 shadow-lg">
                  <img
                    src={m.backdrop || m.poster}
                    alt={m.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
                  <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur text-[10px] font-bold text-zinc-200 font-mono">
                    {num}
                  </div>
                  {m.year >= 2025 && (
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-white text-black text-[9px] font-bold tracking-wide">
                      New release
                    </div>
                  )}
                </div>
                <div className="px-0.5 space-y-0.5">
                  <p className="text-white text-xs sm:text-sm font-semibold truncate group-hover:text-[#E50914] transition">
                    {m.title}
                  </p>
                  <p className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                    <span className="text-amber-400 font-semibold">★ {m.rating || 8.0}</span>
                    <span>·</span>
                    <span>{m.year}</span>
                    <span>·</span>
                    <span>{m.type === 'Web Series' ? 'Show' : 'Movie'}</span>
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default function App() {
  const [movies, setMovies] = useState(() => {
    try {
      const currentHash = JSON.stringify(SAMPLE_MOVIES);
      const savedHash = localStorage.getItem('cineplay_catalog_hash');
      const saved = localStorage.getItem('cineplay_movies');
      if (savedHash !== currentHash || !saved) {
        localStorage.setItem('cineplay_catalog_hash', currentHash);
        localStorage.setItem('cineplay_movies', currentHash);
        return SAMPLE_MOVIES;
      }
      return JSON.parse(saved);
    } catch {
      return SAMPLE_MOVIES;
    }
  });
  const [proxyUrl, setProxyUrl] = useState(() => localStorage.getItem('cineplay_proxy') || '');
  const [view, setView] = useState('home');
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [playingData, setPlayingData] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterLang, setFilterLang] = useState('All');
  const [filterGenre, setFilterGenre] = useState('All');
  const [filterYear, setFilterYear] = useState('All');
  const [sortBy, setSortBy] = useState('latest');

  const emptyForm = {
    id: '',
    title: '',
    type: 'Movie',
    description: '',
    poster: '',
    backdrop: '',
    logo: '',
    trailerUrl: '',
    year: 2025,
    language: 'Telugu',
    genre: 'Action',
    rating: 8.0,
    cast: '',
    featured: false,
    trending: false,
    enabled: true,
    sources: [{ label: 'Direct HD', quality: '1080p', url: '' }],
    subtitles: [],
    seasons: []
  };
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    localStorage.setItem('cineplay_movies', JSON.stringify(movies));
  }, [movies]);

  useEffect(() => {
    localStorage.setItem('cineplay_proxy', proxyUrl);
  }, [proxyUrl]);

  const activeMovies = useMemo(() => movies.filter((m) => m.enabled), [movies]);
  const featuredMovie = activeMovies.find((m) => m.featured) || activeMovies[0];

  const years = useMemo(() => {
    const s = new Set(activeMovies.map((m) => String(m.year)));
    return ['All', ...Array.from(s).sort((a, b) => Number(b) - Number(a))];
  }, [activeMovies]);

  const filteredMovies = useMemo(() => {
    let list = [...activeMovies];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (m) => m.title.toLowerCase().includes(q) || (m.cast || '').toLowerCase().includes(q)
      );
    }
    if (filterLang !== 'All') list = list.filter((m) => m.language === filterLang);
    if (filterGenre !== 'All') list = list.filter((m) => m.genre === filterGenre);
    if (filterYear !== 'All') list = list.filter((m) => String(m.year) === filterYear);
    if (sortBy === 'rating') list.sort((a, b) => b.rating - a.rating);
    else list.sort((a, b) => b.year - a.year);
    return list;
  }, [activeMovies, searchQuery, filterLang, filterGenre, filterYear, sortBy]);

  const isFiltering =
    searchQuery.trim() || filterLang !== 'All' || filterGenre !== 'All' || filterYear !== 'All';

  const handleSaveMovie = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const cleanSources = form.sources.filter((s) => s.url.trim());
    const payload = {
      ...form,
      id: editingId || `m_${Date.now()}`,
      year: Number(form.year) || 2025,
      rating: Number(form.rating) || 8.0,
      sources: cleanSources
    };
    if (editingId) {
      setMovies((prev) => prev.map((m) => (m.id === editingId ? payload : m)));
    } else {
      setMovies((prev) => [payload, ...prev]);
    }
    setForm(emptyForm);
    setEditingId(null);
  };

  const handleDeleteMovie = (id) => {
    setMovies((prev) => prev.filter((m) => m.id !== id));
  };

  const handleCopyCatalog = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(movies, null, 2));
      setCopiedMsg('Copied!');
      setTimeout(() => setCopiedMsg(''), 2500);
    } catch {
      setCopiedMsg('Copy failed');
      setTimeout(() => setCopiedMsg(''), 2500);
    }
  };

  const handleResetCatalog = () => {
    localStorage.removeItem('cineplay_movies');
    setMovies(SAMPLE_MOVIES);
  };

  const handleUnlockAdmin = (e) => {
    e.preventDefault();
    if (pinInput === '6808') {
      setAdminUnlocked(true);
      setPinError('');
    } else {
      setPinError('Invalid PIN.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100 font-sans">
      <header className="sticky top-0 z-30 bg-[#0a0a0c]/80 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 sm:gap-10">
            <button
              onClick={() => {
                setView('home');
                setSearchQuery('');
                setFilterLang('All');
                setFilterGenre('All');
                setFilterYear('All');
              }}
              className="flex items-center gap-1.5"
            >
              <span className="w-7 h-7 rounded-lg bg-[#E50914] flex items-center justify-center text-white font-black text-sm">
                C
              </span>
              <span className="text-lg sm:text-xl font-black tracking-tight text-white">CinePlay</span>
            </button>
            <nav className="hidden md:flex items-center gap-1 text-sm font-medium bg-white/5 rounded-full p-1 border border-white/5">
              <button
                onClick={() => {
                  setView('home');
                  setSearchQuery('');
                  setFilterLang('All');
                  setFilterGenre('All');
                  setFilterYear('All');
                }}
                className={`px-3.5 py-1 rounded-full transition ${
                  view === 'home' && filterLang === 'All'
                    ? 'bg-white text-black font-semibold'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Home
              </button>
              <button
                onClick={() => {
                  setView('home');
                  setFilterLang('Telugu');
                }}
                className={`px-3.5 py-1 rounded-full transition ${
                  filterLang === 'Telugu' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
                }`}
              >
                Movies
              </button>
              <button
                onClick={() => {
                  setView('home');
                  setFilterLang('Hindi');
                }}
                className={`px-3.5 py-1 rounded-full transition ${
                  filterLang === 'Hindi' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
                }`}
              >
                TV
              </button>
              <button
                onClick={() => {
                  setView('home');
                  setFilterLang('English');
                }}
                className={`px-3.5 py-1 rounded-full transition ${
                  filterLang === 'English' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
                }`}
              >
                Discover
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative hidden sm:block w-52 lg:w-64">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setView('home');
                }}
                placeholder="Search movies & shows..."
                className="w-full pl-9 pr-4 py-1.5 rounded-full bg-white/5 border border-white/10 focus:border-white/40 text-sm text-white placeholder-zinc-400 outline-none transition"
              />
            </div>
            <button
              onClick={() => setView('admin')}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
                view === 'admin' ? 'bg-[#E50914] text-white' : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <Shield className="w-4 h-4" /> Admin
            </button>
          </div>
        </div>
      </header>

      {view === 'home' && (
        <main className="pb-20">
          {!isFiltering && featuredMovie && (
            <section className="relative h-[68vh] sm:h-[82vh] w-full overflow-hidden -mt-16">
              <img
                src={featuredMovie.backdrop || featuredMovie.poster}
                alt={featuredMovie.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0c] via-[#0a0a0c]/65 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0c] via-transparent to-black/50" />
              <div className="absolute bottom-20 sm:bottom-28 left-4 sm:left-12 max-w-2xl space-y-4 sm:space-y-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur border border-white/15 text-xs font-semibold text-white">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>#1 in movies</span>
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
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-zinc-200">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30">
                    ★ {featuredMovie.rating || 8.0}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-100">
                    {featuredMovie.year}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-100">
                    {featuredMovie.type === 'Web Series' ? 'Show' : 'Movie'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-100">
                    {featuredMovie.language}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-100">
                    {featuredMovie.genre}
                  </span>
                </div>
                <p className="text-zinc-200 text-sm sm:text-base line-clamp-3 drop-shadow">
                  {featuredMovie.description}
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    onClick={() =>
                      setPlayingData({
                        movie: featuredMovie,
                        episode: featuredMovie.seasons?.[0]?.episodes?.[0]
                          ? { ...featuredMovie.seasons[0].episodes[0], season: featuredMovie.seasons[0].number }
                          : null
                      })
                    }
                    className="px-7 py-2.5 sm:py-3 rounded-full bg-white hover:bg-zinc-200 text-black font-bold text-sm sm:text-base flex items-center gap-2 transition shadow-lg"
                  >
                    <Play className="w-5 h-5 fill-current" /> Play
                  </button>
                  <button
                    onClick={() => setSelectedMovie(featuredMovie)}
                    className="px-7 py-2.5 sm:py-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white font-semibold text-sm sm:text-base flex items-center gap-2 transition backdrop-blur-md"
                  >
                    <AlertCircle className="w-5 h-5" /> More info
                  </button>
                </div>
              </div>
            </section>
          )}

          <div
            className={`max-w-[1600px] mx-auto px-4 sm:px-8 space-y-10 relative z-10 ${
              !isFiltering ? '-mt-10 sm:-mt-14' : 'mt-6'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 bg-white/[0.04] backdrop-blur-xl border border-white/10 p-3 rounded-2xl">
              <div className="sm:hidden w-full relative mb-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search movies..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-sm text-white outline-none"
                />
              </div>
              <select
                value={filterLang}
                onChange={(e) => setFilterLang(e.target.value)}
                className="bg-black/70 border border-white/10 rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-zinc-200"
              >
                <option value="All">All Languages</option>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <select
                value={filterGenre}
                onChange={(e) => setFilterGenre(e.target.value)}
                className="bg-black/70 border border-white/10 rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-zinc-200"
              >
                <option value="All">All Genres</option>
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="bg-black/70 border border-white/10 rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-zinc-200"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y === 'All' ? 'All Years' : y}
                  </option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-black/70 border border-white/10 rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-zinc-200"
              >
                <option value="latest">Latest First</option>
                <option value="rating">Top Rated</option>
              </select>
              {isFiltering && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setFilterLang('All');
                    setFilterGenre('All');
                    setFilterYear('All');
                  }}
                  className="ml-auto text-xs text-[#E50914] font-semibold hover:underline px-2"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {isFiltering ? (
              <div>
                <h2 className="text-lg font-bold text-white mb-4">Results ({filteredMovies.length})</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {filteredMovies.map((m, idx) => (
                    <button key={m.id} onClick={() => setSelectedMovie(m)} className="text-left group space-y-2">
                      <div className="relative aspect-video rounded-xl overflow-hidden bg-zinc-900 border border-white/5 group-hover:border-white/25 group-hover:scale-[1.03] transition duration-300 shadow-lg">
                        <img
                          src={m.backdrop || m.poster}
                          alt={m.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-zinc-200 font-mono">
                          {String(idx + 1).padStart(2, '0')}
                        </div>
                      </div>
                      <div className="px-0.5">
                        <p className="text-white text-sm font-semibold truncate">{m.title}</p>
                        <p className="text-[11px] text-zinc-400">
                          <span className="text-amber-400 font-semibold">★ {m.rating || 8.0}</span> · {m.year} ·{' '}
                          {m.type === 'Web Series' ? 'Show' : 'Movie'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <MovieRow
                  title="Top 10 today"
                  movies={[...activeMovies].sort((a, b) => b.rating - a.rating).slice(0, 10)}
                  onSelect={setSelectedMovie}
                  ranked
                />
                <MovieRow
                  title="Trending now"
                  iconType="trending"
                  movies={activeMovies.filter((m) => m.trending)}
                  onSelect={setSelectedMovie}
                />
                <MovieRow
                  title="New releases"
                  iconType="calendar"
                  movies={[...activeMovies].sort((a, b) => b.year - a.year)}
                  onSelect={setSelectedMovie}
                />
                <MovieRow
                  title="New seasons & shows"
                  iconType="tv"
                  movies={activeMovies.filter((m) => m.type === 'Web Series')}
                  onSelect={setSelectedMovie}
                />
                {LANGUAGES.map((lang) => (
                  <MovieRow
                    key={lang}
                    title={`${lang} Movies`}
                    movies={activeMovies.filter((m) => m.language === lang && m.type === 'Movie')}
                    onSelect={setSelectedMovie}
                  />
                ))}
              </>
            )}
          </div>
        </main>
      )}

      {view === 'admin' && (
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          {!adminUnlocked ? (
            <form
              onSubmit={handleUnlockAdmin}
              className="max-w-sm mx-auto mt-16 bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-center space-y-4"
            >
              <Shield className="w-10 h-10 text-amber-400 mx-auto" />
              <h2 className="text-xl font-bold text-white">Admin Dashboard</h2>
              <p className="text-xs text-zinc-400">Enter PIN to manage movies & streams</p>
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter PIN"
                className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-center text-white tracking-widest outline-none focus:border-amber-500"
              />
              {pinError && <p className="text-xs text-red-400">{pinError}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold"
              >
                Unlock Admin
              </button>
            </form>
          ) : (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
                  <p className="text-xs text-zinc-400">
                    Add direct MP4, HLS (.m3u8), MPEG-DASH (.mpd) or direct download URLs.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleCopyCatalog}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> {copiedMsg || 'Copy Catalog JSON'}
                  </button>
                  <button
                    onClick={handleResetCatalog}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reset to Default
                  </button>
                  <button
                    onClick={() => setAdminUnlocked(false)}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs flex items-center gap-1.5"
                  >
                    <LogOut className="w-4 h-4" /> Lock
                  </button>
                </div>
              </div>

              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-2">
                <label className="text-xs font-semibold text-[#E50914] flex items-center gap-1.5">
                  <LinkIcon className="w-3.5 h-3.5" /> Optional Cloudflare Worker Streaming Proxy URL
                </label>
                <input
                  type="url"
                  value={proxyUrl}
                  onChange={(e) => setProxyUrl(e.target.value)}
                  placeholder="https://your-worker.your-subdomain.workers.dev"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-[#E50914]"
                />
                <p className="text-[11px] text-zinc-500">
                  Leave blank to play direct URLs normally, or paste your deployed worker URL to wrap all streams automatically.
                </p>
              </div>

              <form
                onSubmit={handleSaveMovie}
                className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <h2 className="text-lg font-bold text-white">
                  {editingId ? 'Edit Movie' : 'Add New Movie / Series'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <input
                    required
                    placeholder="Movie Title"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-[#E50914]"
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
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <select
                    value={form.genre}
                    onChange={(e) => setForm({ ...form, genre: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  >
                    {GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="Year"
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="IMDb Rating"
                    value={form.rating}
                    onChange={(e) => setForm({ ...form, rating: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                  <input
                    placeholder="Poster URL"
                    value={form.poster}
                    onChange={(e) => setForm({ ...form, poster: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white sm:col-span-2"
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
                    className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white sm:col-span-2 lg:col-span-3"
                  />
                </div>
                <textarea
                  placeholder="Description"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-zinc-300">
                      Video Sources (MP4 / M3U8 / MPD / Direct Download)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          sources: [...form.sources, { label: 'Mirror', quality: '720p', url: '' }]
                        })
                      }
                      className="text-xs text-[#E50914] hover:underline flex items-center gap-1 font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Source
                    </button>
                  </div>
                  {form.sources.map((src, i) => (
                    <div key={i} className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={src.quality}
                        onChange={(e) => {
                          const s = [...form.sources];
                          s[i].quality = e.target.value;
                          setForm({ ...form, sources: s });
                        }}
                        className="px-2 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                      >
                        {QUALITIES.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                      </select>
                      <input
                        placeholder="https://example.com/movie.mp4 or .m3u8"
                        value={src.url}
                        onChange={(e) => {
                          const s = [...form.sources];
                          s[i].url = e.target.value;
                          setForm({ ...form, sources: s });
                        }}
                        className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                      />
                      {form.sources.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm({ ...form, sources: form.sources.filter((_, idx) => idx !== i) })
                          }
                          className="p-2 rounded-lg bg-zinc-900 text-red-400 hover:bg-red-950"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                      className="accent-[#E50914]"
                    />{' '}
                    Featured
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.trending}
                      onChange={(e) => setForm({ ...form, trending: e.target.checked })}
                      className="accent-[#E50914]"
                    />{' '}
                    Trending
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.enabled}
                      onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                      className="accent-[#E50914]"
                    />{' '}
                    Enabled
                  </label>
                </div>

                <div className="flex gap-3">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#E50914] hover:bg-red-700 text-white font-bold text-sm transition"
                  >
                    {editingId ? 'Update Movie' : 'Add Movie'}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm(emptyForm);
                        setEditingId(null);
                      }}
                      className="px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
                  <h3 className="font-bold text-white">Library ({movies.length})</h3>
                </div>
                <div className="divide-y divide-zinc-900">
                  {movies.map((m) => (
                    <div key={m.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={m.backdrop || m.poster}
                          alt={m.title}
                          className="w-16 h-10 rounded object-cover bg-zinc-800 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{m.title}</p>
                          <p className="text-xs text-zinc-400">
                            {m.year} • {m.language} • {m.genre} • {m.rating} ★
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            setForm(m);
                            setEditingId(m.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteMovie(m.id)}
                          className="p-2 rounded-lg bg-zinc-800 hover:bg-red-900 text-red-400"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {selectedMovie && (
        <MovieDetailsModal
          movie={selectedMovie}
          onClose={() => setSelectedMovie(null)}
          onPlay={(movie, ep) => {
            setSelectedMovie(null);
            setPlayingData({ movie, episode: ep });
          }}
        />
      )}
      {playingData && (
        <VideoPlayerModal
          movie={playingData.movie}
          initialEpisode={playingData.episode}
          proxyUrl={proxyUrl}
          onClose={() => setPlayingData(null)}
        />
      )}
    </div>
  );
}
