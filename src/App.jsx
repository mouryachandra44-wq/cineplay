import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize, Settings,
  Search, Plus, Edit2, Trash2, X, ChevronLeft, ChevronRight,
  Star, Clock, Film, Tv, Shield, Check, AlertCircle, ExternalLink,
  Subtitles, RotateCcw, RotateCw, Loader2, LogOut, Eye, EyeOff,
  SlidersHorizontal, Sparkles, TrendingUp, Calendar, Globe, Link as LinkIcon,
  Copy, RefreshCw
} from 'lucide-react';

/**
 * Helper: Dynamically load external scripts (HLS.js, DASH.js)
 */
const loadScript = (src, id) =>
  new Promise((resolve, reject) => {
    if (document.getElementById(id)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.id = id;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });

/**
 * Helper: Detect video format from URL (supports MP4, M3U8, MPD, and direct download links)
 */
const detectFormat = (url = '') => {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.m3u8')) return 'HLS';
  if (clean.endsWith('.mpd')) return 'DASH';
  if (clean.endsWith('.webm')) return 'WEBM';
  if (clean.endsWith('.mkv')) return 'MKV';
  if (clean.endsWith('.mov') || clean.endsWith('.m4v') || clean.endsWith('.mp4')) return 'MP4';
  return 'DIRECT';
};

/**
 * Helper: Convert SRT subtitle text to VTT blob URL
 */
const srtToVttUrl = (srtText) => {
  const vtt = 'WEBVTT\n\n' + srtText.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
};

const LANGUAGES = ['Telugu', 'Tamil', 'Hindi', 'Malayalam', 'Kannada', 'English'];
const GENRES = ['Action', 'Drama', 'Sci-Fi', 'Thriller', 'Romance', 'Comedy', 'Horror', 'Adventure', 'Crime'];
const QUALITIES = ['360p', '480p', '720p', '1080p', '4K'];

/**
 * Default catalog shown to everyone.
 * Use "Copy Catalog JSON" in Admin and paste it here on GitHub so all users see the same movies.
 */
const CATALOG_VERSION = 'v2';
const SAMPLE_MOVIES = [
  {
    id: 'm1',
    title: 'Big Buck Bunny',
    type: 'Movie',
    description: 'A giant rabbit with a heart bigger than himself decides to teach three bullying rodents a lesson they will never forget.',
    poster: 'https://peach.blender.org/wp-content/uploads/title_anouncement.jpg?x11217',
    backdrop: 'https://peach.blender.org/wp-content/uploads/bbb-splash.png',
    trailerUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    year: 2024,
    language: 'English',
    genre: 'Adventure',
    rating: 8.4,
    cast: 'Sacha Goedegebure, Frank, Rinky',
    featured: true,
    trending: true,
    enabled: true,
    sources: [
      { label: 'Big Buck Bunny MP4', quality: '1080p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4' },
      { label: 'Big Buck Bunny HLS', quality: '720p', url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' }
    ],
    subtitles: [],
    seasons: []
  },
  {
    id: 'm2',
    title: 'Sintel: The Dragon Quest',
    type: 'Movie',
    description: 'A lonely young woman travels across treacherous lands in search of her lost baby dragon.',
    poster: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Sintel_poster.jpg/640px-Sintel_poster.jpg',
    backdrop: 'https://durian.blender.org/wp-content/uploads/2010/06/05.8b_comp_000272.jpg',
    trailerUrl: '',
    year: 2025,
    language: 'Telugu',
    genre: 'Action',
    rating: 8.9,
    cast: 'Halina Reijn, Thom Hoffman',
    featured: true,
    trending: true,
    enabled: true,
    sources: [
      { label: 'Sintel Direct MP4', quality: '1080p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4' }
    ],
    subtitles: [],
    seasons: []
  },
  {
    id: 'm3',
    title: 'Tears of Steel',
    type: 'Web Series',
    description: 'In a dystopian Amsterdam, a group of scientists and soldiers fight to save humanity from rogue machines.',
    poster: 'https://mango.blender.org/wp-content/uploads/2013/05/01_thom_celia_bridge.jpg',
    backdrop: 'https://mango.blender.org/wp-content/uploads/2012/09/03_robot_closeup.jpg',
    trailerUrl: '',
    year: 2025,
    language: 'Hindi',
    genre: 'Sci-Fi',
    rating: 8.6,
    cast: 'Derek de Lint, Sergio Hasselbaink',
    featured: false,
    trending: true,
    enabled: true,
    sources: [],
    subtitles: [],
    seasons: [
      {
        number: 1,
        episodes: [
          { number: 1, title: 'The Bridge', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4', quality: '1080p' },
          { number: 2, title: 'Memories of Fire', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', quality: '720p' }
        ]
      }
    ]
  },
  {
    id: 'm4',
    title: 'Vikram Chronicles',
    type: 'Movie',
    description: 'An intense high-octane thriller following a former agent dragged back into a covert war.',
    poster: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&q=80',
    backdrop: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1400&q=80',
    trailerUrl: '',
    year: 2024,
    language: 'Tamil',
    genre: 'Thriller',
    rating: 8.7,
    cast: 'Arjun V, Priya S',
    featured: false,
    trending: true,
    enabled: true,
    sources: [
      { label: 'Main Stream', quality: '1080p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4' }
    ],
    subtitles: [],
    seasons: []
  },
  {
    id: 'm5',
    title: 'Malabar Nights',
    type: 'Movie',
    description: 'A heartfelt drama set along the misty backwaters of Kerala about family, secrets, and redemption.',
    poster: 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=600&q=80',
    backdrop: 'https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=1400&q=80',
    trailerUrl: '',
    year: 2025,
    language: 'Malayalam',
    genre: 'Drama',
    rating: 8.5,
    cast: 'Karthik M, Ananya R',
    featured: false,
    trending: false,
    enabled: true,
    sources: [
      { label: 'HD Stream', quality: '1080p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4' }
    ],
    subtitles: [],
    seasons: []
  },
  {
    id: 'm6',
    title: 'Kaveri Rising',
    type: 'Movie',
    description: 'A gritty crime saga unfolding across the neon streets of Bengaluru.',
    poster: 'https://images.unsplash.com/photo-1542204165-65bf26472b9b?w=600&q=80',
    backdrop: 'https://images.unsplash.com/photo-1440404653325-ab127d49abc1?w=1400&q=80',
    trailerUrl: '',
    year: 2024,
    language: 'Kannada',
    genre: 'Crime',
    rating: 8.2,
    cast: 'Rohan K, Meera N',
    featured: false,
    trending: false,
    enabled: true,
    sources: [
      { label: 'HD Stream', quality: '720p', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4' }
    ],
    subtitles: [],
    seasons: []
  }
];

/**
 * Custom Video Player Modal (MP4 / HLS / MPEG-DASH / Direct Download Links)
 */
const VideoPlayerModal = ({ movie, initialEpisode, onClose, proxyUrl }) => {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const dashRef = useRef(null);
  const containerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const bufferTimerRef = useRef(null);

  const [currentEp, setCurrentEp] = useState(initialEpisode || null);
  const allSources = useMemo(() => {
    if (currentEp) {
      return [{ label: `S${currentEp.season}E${currentEp.number}: ${currentEp.title}`, quality: currentEp.quality || 'HD', url: currentEp.url }];
    }
    return movie.sources || [];
  }, [movie, currentEp]);

  const [activeSourceIdx, setActiveSourceIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [bufferWarning, setBufferWarning] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [activeSubIdx, setActiveSubIdx] = useState(-1);
  const [useCors, setUseCors] = useState(true);
  const [retryCount, setRetryCount] = useState(0);
  const [subBlobUrls, setSubBlobUrls] = useState([]);
  const [audioTracks, setAudioTracks] = useState([]);
  const [activeAudioIdx, setActiveAudioIdx] = useState(0);

  const activeSource = allSources[activeSourceIdx];
  const rawUrl = activeSource?.url || '';
  const finalUrl = proxyUrl && rawUrl && !rawUrl.startsWith(proxyUrl)
    ? `${proxyUrl.replace(/\/$/, '')}/?url=${encodeURIComponent(rawUrl)}`
    : rawUrl;
  const format = detectFormat(rawUrl);
  const storageKey = `cineplay_progress_${movie.id}_${currentEp ? `s${currentEp.season}e${currentEp.number}` : 'main'}`;

  // Prepare subtitles
  useEffect(() => {
    let urls = [];
    const loadSubs = async () => {
      const result = [];
      for (const sub of movie.subtitles || []) {
        if (sub.url?.toLowerCase().endsWith('.srt')) {
          try {
            const res = await fetch(sub.url);
            const text = await res.text();
            const blobUrl = srtToVttUrl(text);
            urls.push(blobUrl);
            result.push({ ...sub, resolvedUrl: blobUrl });
          } catch {
            result.push({ ...sub, resolvedUrl: sub.url });
          }
        } else {
          result.push({ ...sub, resolvedUrl: sub.url });
        }
      }
      setSubBlobUrls(result);
    };
    loadSubs();
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [movie.subtitles]);

  // Initialize playback engine
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !finalUrl) {
      setErrorMsg('No playable video URL found.');
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setErrorMsg('');
    setBufferWarning(false);
    setAudioTracks([]);
    setActiveAudioIdx(0);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (dashRef.current) {
      dashRef.current.reset();
      dashRef.current = null;
    }

    clearTimeout(bufferTimerRef.current);
    bufferTimerRef.current = setTimeout(() => {
      if (!cancelled) setBufferWarning(true);
    }, 15000);

    const startPlayback = async () => {
      try {
        if (format === 'HLS') {
          await loadScript('https://cdn.jsdelivr.net/npm/hls.js@latest', 'hls-js-cdn');
          if (cancelled) return;
          if (window.Hls && window.Hls.isSupported()) {
            const hls = new window.Hls({ maxBufferLength: 60, maxMaxBufferLength: 120 });
            hlsRef.current = hls;
            hls.loadSource(finalUrl);
            hls.attachMedia(video);
            hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
              if (hls.audioTracks && hls.audioTracks.length > 0) {
                setAudioTracks(
                  hls.audioTracks.map((t, idx) => ({
                    id: idx,
                    label: t.name || t.lang || `Audio ${idx + 1}`,
                  }))
                );
                setActiveAudioIdx(hls.audioTrack >= 0 ? hls.audioTrack : 0);
              }
              video.play().catch(() => {});
            });
            hls.on(window.Hls.Events.AUDIO_TRACKS_UPDATED, () => {
              if (hls.audioTracks && hls.audioTracks.length > 0) {
                setAudioTracks(
                  hls.audioTracks.map((t, idx) => ({
                    id: idx,
                    label: t.name || t.lang || `Audio ${idx + 1}`,
                  }))
                );
              }
            });
            hls.on(window.Hls.Events.ERROR, (_, data) => {
              if (data.fatal) {
                setErrorMsg(`HLS playback error: ${data.details || 'Unable to stream source.'}`);
                setIsLoading(false);
              }
            });
          } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = finalUrl;
            video.play().catch(() => {});
          }
        } else if (format === 'DASH') {
          await loadScript('https://cdn.dashjs.org/latest/dash.all.min.js', 'dash-js-cdn');
          if (cancelled) return;
          const player = window.dashjs.MediaPlayer().create();
          dashRef.current = player;
          player.initialize(video, finalUrl, true);
          player.on(window.dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
            const tracks = player.getTracksFor('audio') || [];
            if (tracks.length > 0) {
              setAudioTracks(
                tracks.map((t, idx) => ({
                  id: idx,
                  label: t.labels?.[0]?.text || t.lang || `Audio ${idx + 1}`,
                  raw: t,
                }))
              );
              const current = player.getCurrentTrackFor('audio');
              const activeIdx = tracks.findIndex((t) => t === current);
              setActiveAudioIdx(activeIdx >= 0 ? activeIdx : 0);
            }
          });
        } else {
          video.src = finalUrl;
          video.play().catch(() => {});
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err.message || 'Failed to initialize video player.');
          setIsLoading(false);
        }
      }
    };

    startPlayback();

    return () => {
      cancelled = true;
      clearTimeout(bufferTimerRef.current);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (dashRef.current) {
        dashRef.current.reset();
        dashRef.current = null;
      }
    };
  }, [finalUrl, format, useCors, retryCount]);

  const syncNativeAudioTracks = () => {
    const v = videoRef.current;
    if (!v || format === 'HLS' || format === 'DASH') return;
    if (v.audioTracks && v.audioTracks.length > 0) {
      const list = Array.from(v.audioTracks).map((t, idx) => ({
        id: idx,
        label: t.label || t.language || `Audio ${idx + 1}`,
      }));
      setAudioTracks(list);
      const enabledIdx = Array.from(v.audioTracks).findIndex((t) => t.enabled);
      setActiveAudioIdx(enabledIdx >= 0 ? enabledIdx : 0);
    }
  };

  const handleLoadedMetadata = () => {
    setIsLoading(false);
    clearTimeout(bufferTimerRef.current);
    syncNativeAudioTracks();
    const v = videoRef.current;
    const saved = parseFloat(localStorage.getItem(storageKey) || '0');
    if (v && saved > 5 && saved < (v.duration || Infinity) - 10) {
      v.currentTime = saved;
    }
    setDuration(v?.duration || 0);
  };

  const handleSelectAudioTrack = (idx) => {
    setActiveAudioIdx(idx);
    if (hlsRef.current && format === 'HLS') {
      hlsRef.current.audioTrack = idx;
    } else if (dashRef.current && format === 'DASH') {
      const track = audioTracks[idx]?.raw;
      if (track) dashRef.current.setCurrentTrack(track);
    } else if (videoRef.current?.audioTracks) {
      Array.from(videoRef.current.audioTracks).forEach((t, i) => {
        t.enabled = i === idx;
      });
    }
    setShowSettings(false);
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const t = videoRef.current.currentTime;
    setCurrentTime(t);
    if (t > 5) localStorage.setItem(storageKey, String(t));
  };

  const handleVideoError = () => {
    if (useCors && format !== 'HLS' && format !== 'DASH') {
      setUseCors(false);
      return;
    }
    setIsLoading(false);
    setErrorMsg('Video could not be played. The link may be invalid, blocked by CORS, or require a streaming proxy.');
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  const skip = (sec) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, Math.min(duration, videoRef.current.currentTime + sec));
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const handleMouseMove = () => {
    setShowControls(true);
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (isPlaying && !showSettings) setShowControls(false);
    }, 3000);
  };

  const getNextEpisode = () => {
    if (!currentEp || !movie.seasons?.length) return null;
    const s = movie.seasons.find((x) => x.number === currentEp.season);
    if (!s) return null;
    const idx = s.episodes.findIndex((e) => e.number === currentEp.number);
    if (idx >= 0 && idx < s.episodes.length - 1) {
      return { ...s.episodes[idx + 1], season: s.number };
    }
    return null;
  };
  const nextEp = getNextEpisode();

  const fmtTime = (sec) => {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-center items-center select-none"
    >
      {/* Top Bar */}
      <div className={`absolute top-0 inset-x-0 z-30 flex items-center justify-between p-4 sm:p-6 bg-gradient-to-b from-black/90 to-transparent transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-white font-semibold text-base sm:text-lg truncate">{movie.title}</h2>
            <p className="text-xs text-amber-400 flex items-center gap-2">
              <span>{currentEp ? `S${currentEp.season} E${currentEp.number}: ${currentEp.title}` : activeSource?.quality}</span>
              <span className="px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">{format}</span>
              {proxyUrl && <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Proxy ON</span>}
            </p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-red-600 text-white transition">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Video Element */}
      <video
        ref={videoRef}
        crossOrigin={useCors ? 'anonymous' : undefined}
        preload="metadata"
        playsInline
        onClick={togglePlay}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsLoading(true)}
        onLoadedMetadata={handleLoadedMetadata}
        onLoadedData={() => { setIsLoading(false); clearTimeout(bufferTimerRef.current); setBufferWarning(false); syncNativeAudioTracks(); }}
        onCanPlay={() => { setIsLoading(false); clearTimeout(bufferTimerRef.current); setBufferWarning(false); syncNativeAudioTracks(); }}
        onPlaying={() => { setIsLoading(false); clearTimeout(bufferTimerRef.current); setBufferWarning(false); }}
        onTimeUpdate={handleTimeUpdate}
        onError={handleVideoError}
        onEnded={() => { if (nextEp) setCurrentEp(nextEp); }}
        className="w-full h-full object-contain cursor-pointer"
      >
        {subBlobUrls.map((sub, i) => (
          <track
            key={i}
            kind="subtitles"
            src={sub.resolvedUrl}
            label={sub.label || `Sub ${i + 1}`}
            default={i === activeSubIdx}
          />
        ))}
      </video>

      {/* Loading Spinner */}
      {isLoading && !errorMsg && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/50 pointer-events-none px-4 text-center">
          <Loader2 className="w-12 h-12 text-amber-400 animate-spin mb-3" />
          <p className="text-white text-sm font-medium">Loading stream...</p>
          {bufferWarning && (
            <div className="mt-4 max-w-md bg-zinc-900/95 border border-amber-500/40 rounded-xl p-4 pointer-events-auto">
              <p className="text-xs text-zinc-300 mb-3">
                This direct link is taking longer than usual. Some download servers require a streaming proxy or block seeking.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold"
                >
                  Retry
                </button>
                <a
                  href={rawUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs flex items-center gap-1"
                >
                  Open Direct Link <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Error Overlay */}
      {errorMsg && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/85 p-4">
          <div className="max-w-md w-full bg-zinc-900 border border-red-500/40 rounded-2xl p-6 text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
            <h3 className="text-white font-semibold text-lg mb-2">Playback Error</h3>
            <p className="text-zinc-400 text-sm mb-5">{errorMsg}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => { setUseCors(false); setRetryCount((c) => c + 1); }}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm"
              >
                Retry Without CORS
              </button>
              <a
                href={rawUrl}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm flex items-center gap-1.5"
              >
                Open Link <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className={`absolute bottom-0 inset-x-0 z-30 px-4 sm:px-6 pb-4 sm:pb-6 pt-12 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {/* Progress bar */}
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs text-zinc-300 w-10 text-right">{fmtTime(currentTime)}</span>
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
            className="flex-1 h-1.5 accent-amber-500 bg-zinc-700 rounded-lg cursor-pointer"
          />
          <span className="text-xs text-zinc-300 w-10">{fmtTime(duration)}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-4">
            <button onClick={togglePlay} className="p-2 rounded-full bg-amber-500 hover:bg-amber-400 text-black transition">
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
            </button>
            <button onClick={() => skip(-10)} className="p-2 text-zinc-300 hover:text-white transition" title="-10s">
              <RotateCcw className="w-5 h-5" />
            </button>
            <button onClick={() => skip(10)} className="p-2 text-zinc-300 hover:text-white transition" title="+10s">
              <RotateCw className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <button
                onClick={() => {
                  const m = !isMuted;
                  setIsMuted(m);
                  if (videoRef.current) videoRef.current.muted = m;
                }}
                className="text-zinc-300 hover:text-white"
              >
                {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setVolume(v);
                  setIsMuted(v === 0);
                  if (videoRef.current) {
                    videoRef.current.volume = v;
                    videoRef.current.muted = v === 0;
                  }
                }}
                className="w-20 accent-amber-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 relative">
            {nextEp && (
              <button
                onClick={() => setCurrentEp(nextEp)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium"
              >
                Next Ep →
              </button>
            )}
            <button
              onClick={() => setShowSettings((s) => !s)}
              className="p-2 text-zinc-300 hover:text-white rounded-lg hover:bg-white/10"
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-2 text-zinc-300 hover:text-white rounded-lg hover:bg-white/10"
              title="Fullscreen"
            >
              {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
            </button>

            {showSettings && (
              <div className="absolute bottom-12 right-0 w-60 bg-zinc-900/95 border border-zinc-700 rounded-xl p-3 text-xs space-y-3 shadow-2xl">
                <div>
                  <p className="text-zinc-400 mb-1.5 font-medium">Speed</p>
                  <div className="flex flex-wrap gap-1">
                    {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                      <button
                        key={r}
                        onClick={() => {
                          setPlaybackRate(r);
                          if (videoRef.current) videoRef.current.playbackRate = r;
                        }}
                        className={`px-2 py-1 rounded ${playbackRate === r ? 'bg-amber-500 text-black font-semibold' : 'bg-zinc-800 text-zinc-300'}`}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>
                </div>
                {allSources.length > 1 && (
                  <div>
                    <p className="text-zinc-400 mb-1.5 font-medium">Quality / Source</p>
                    <div className="space-y-1">
                      {allSources.map((src, i) => (
                        <button
                          key={i}
                          onClick={() => { setActiveSourceIdx(i); setShowSettings(false); }}
                          className={`w-full text-left px-2 py-1.5 rounded flex justify-between ${activeSourceIdx === i ? 'bg-amber-500 text-black font-semibold' : 'bg-zinc-800 text-zinc-300'}`}
                        >
                          <span>{src.label || src.quality}</span>
                          <span>{src.quality}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {audioTracks.length > 1 ? (
                  <div>
                    <p className="text-zinc-400 mb-1.5 font-medium">Audio Track</p>
                    <div className="space-y-1">
                      {audioTracks.map((track) => (
                        <button
                          key={track.id}
                          onClick={() => handleSelectAudioTrack(track.id)}
                          className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between ${activeAudioIdx === track.id ? 'bg-amber-500 text-black font-semibold' : 'bg-zinc-800 text-zinc-300'}`}
                        >
                          <span className="truncate">{track.label}</span>
                          {activeAudioIdx === track.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-zinc-400 mb-1 font-medium">Audio Track</p>
                    <p className="text-[11px] text-zinc-500 bg-zinc-800/70 rounded px-2 py-1.5">
                      {audioTracks.length === 1
                        ? audioTracks[0].label
                        : 'Default (Browser hides extra MP4 tracks)'}
                    </p>
                  </div>
                )}
                {subBlobUrls.length > 0 && (
                  <div>
                    <p className="text-zinc-400 mb-1.5 font-medium">Subtitles</p>
                    <button
                      onClick={() => setActiveSubIdx(-1)}
                      className={`w-full text-left px-2 py-1 rounded mb-1 ${activeSubIdx === -1 ? 'bg-amber-500 text-black font-semibold' : 'bg-zinc-800 text-zinc-300'}`}
                    >
                      Off
                    </button>
                    {subBlobUrls.map((sub, i) => (
                      <button
                        key={i}
                        onClick={() => setActiveSubIdx(i)}
                        className={`w-full text-left px-2 py-1 rounded ${activeSubIdx === i ? 'bg-amber-500 text-black font-semibold' : 'bg-zinc-800 text-zinc-300'}`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Movie Details Modal
 */
const MovieDetailsModal = ({ movie, onClose, onPlay }) => {
  return (
    <div className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl my-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/60 hover:bg-red-600 text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Backdrop */}
        <div className="relative h-56 sm:h-80">
          <img src={movie.backdrop || movie.poster} alt={movie.title} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/50 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs mb-2">
                <span className="px-2 py-0.5 rounded bg-amber-500 text-black font-bold">{movie.rating} ★</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.year}</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.language}</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.genre}</span>
                <span className="px-2 py-0.5 rounded bg-red-600/80 text-white">{movie.type}</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-bold text-white">{movie.title}</h2>
            </div>
            {(movie.sources?.length > 0 || movie.seasons?.[0]?.episodes?.[0]) && (
              <button
                onClick={() => onPlay(movie, movie.seasons?.[0]?.episodes?.[0] ? { ...movie.seasons[0].episodes[0], season: movie.seasons[0].number } : null)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold transition shadow-lg"
              >
                <Play className="w-5 h-5 fill-current" /> Watch Now
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <p className="text-zinc-300 text-sm sm:text-base leading-relaxed">{movie.description}</p>
          {movie.cast && (
            <p className="text-xs sm:text-sm text-zinc-400">
              <span className="text-zinc-200 font-semibold">Cast & Crew:</span> {movie.cast}
            </p>
          )}

          {movie.seasons?.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-zinc-800">
              <h3 className="text-white font-semibold flex items-center gap-2">
                <Tv className="w-4 h-4 text-amber-400" /> Episodes
              </h3>
              {movie.seasons.map((s) => (
                <div key={s.number} className="space-y-2">
                  <p className="text-xs text-amber-400 font-semibold">Season {s.number}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {s.episodes.map((ep) => (
                      <button
                        key={ep.number}
                        onClick={() => onPlay(movie, { ...ep, season: s.number })}
                        className="flex items-center justify-between p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left transition"
                      >
                        <div>
                          <p className="text-sm text-white font-medium">E{ep.number}. {ep.title}</p>
                          <p className="text-xs text-zinc-400">{ep.quality || 'HD'} • {detectFormat(ep.url)}</p>
                        </div>
                        <Play className="w-4 h-4 text-amber-400 fill-current shrink-0" />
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

/**
 * Horizontal Movie Row
 */
const MovieRow = ({ title, movies, onSelect, icon }) => {
  if (!movies.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2 px-1">
        {icon}
        {title}
      </h2>
      <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-3 scrollbar-thin">
        {movies.map((m) => (
          <button
            key={m.id}
            onClick={() => onSelect(m)}
            className="group relative shrink-0 w-36 sm:w-44 md:w-48 text-left focus:outline-none"
          >
            <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 group-hover:border-amber-500/70 transition-all duration-300 shadow-lg">
              <img
                src={m.poster}
                alt={m.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent opacity-80 group-hover:opacity-100 transition-opacity" />
              <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-amber-400 text-[10px] font-bold flex items-center gap-0.5">
                <Star className="w-2.5 h-2.5 fill-current" /> {m.rating}
              </div>
              <div className="absolute bottom-2 left-2 right-2">
                <p className="text-white text-xs sm:text-sm font-semibold truncate">{m.title}</p>
                <p className="text-[10px] text-zinc-400 truncate">{m.year} • {m.language}</p>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

/**
 * Main App Component
 */
export default function App() {
  const [movies, setMovies] = useState(() => {
    try {
      const savedVersion = localStorage.getItem('cineplay_catalog_version');
      const saved = localStorage.getItem('cineplay_movies');
      if (saved && savedVersion === CATALOG_VERSION) {
        return JSON.parse(saved);
      }
      localStorage.setItem('cineplay_catalog_version', CATALOG_VERSION);
      localStorage.setItem('cineplay_movies', JSON.stringify(SAMPLE_MOVIES));
      return SAMPLE_MOVIES;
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
      list = list.filter((m) => m.title.toLowerCase().includes(q) || (m.cast || '').toLowerCase().includes(q));
    }
    if (filterLang !== 'All') list = list.filter((m) => m.language === filterLang);
    if (filterGenre !== 'All') list = list.filter((m) => m.genre === filterGenre);
    if (filterYear !== 'All') list = list.filter((m) => String(m.year) === filterYear);
    if (sortBy === 'rating') list.sort((a, b) => b.rating - a.rating);
    else list.sort((a, b) => b.year - a.year);
    return list;
  }, [activeMovies, searchQuery, filterLang, filterGenre, filterYear, sortBy]);

  const isFiltering = searchQuery.trim() || filterLang !== 'All' || filterGenre !== 'All' || filterYear !== 'All';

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
    <div className="min-h-screen bg-black text-zinc-100 font-sans">
      {/* Navbar */}
      <header className="sticky top-0 z-30 bg-black/85 backdrop-blur-md border-b border-zinc-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button onClick={() => setView('home')} className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-red-600 flex items-center justify-center shadow-lg">
              <Play className="w-4 h-4 text-black fill-current ml-0.5" />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-white">
              Cine<span className="text-amber-400">Play</span>
            </span>
          </button>

          <div className="flex-1 max-w-md hidden sm:block">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setView('home'); }}
                placeholder="Search movies, series, cast..."
                className="w-full pl-9 pr-4 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 focus:border-amber-500 text-sm text-white placeholder-zinc-500 outline-none"
              />
            </div>
          </div>

          <nav className="flex items-center gap-2">
            <button
              onClick={() => setView('home')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${view === 'home' ? 'bg-amber-500 text-black' : 'text-zinc-300 hover:bg-zinc-900'}`}
            >
              Browse
            </button>
            <button
              onClick={() => setView('admin')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition ${view === 'admin' ? 'bg-red-600 text-white' : 'text-zinc-300 hover:bg-zinc-900'}`}
            >
              <Shield className="w-4 h-4" /> Admin
            </button>
          </nav>
        </div>
      </header>

      {/* HOME VIEW */}
      {view === 'home' && (
        <main className="pb-16">
          {!isFiltering && featuredMovie && (
            <section className="relative h-[60vh] sm:h-[70vh] w-full overflow-hidden">
              <img
                src={featuredMovie.backdrop || featuredMovie.poster}
                alt={featuredMovie.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black via-black/70 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/30" />
              <div className="absolute bottom-10 left-4 sm:left-10 max-w-2xl space-y-4">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-red-600 text-white font-bold uppercase tracking-wider">Featured</span>
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-black font-bold">{featuredMovie.rating} ★</span>
                  <span className="text-zinc-300">{featuredMovie.year} • {featuredMovie.language} • {featuredMovie.genre}</span>
                </div>
                <h1 className="text-3xl sm:text-5xl font-black text-white leading-tight">{featuredMovie.title}</h1>
                <p className="text-zinc-300 text-sm sm:text-base line-clamp-3">{featuredMovie.description}</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    onClick={() => setPlayingData({ movie: featuredMovie, episode: featuredMovie.seasons?.[0]?.episodes?.[0] ? { ...featuredMovie.seasons[0].episodes[0], season: featuredMovie.seasons[0].number } : null })}
                    className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold flex items-center gap-2 transition shadow-lg"
                  >
                    <Play className="w-5 h-5 fill-current" /> Watch Now
                  </button>
                  <button
                    onClick={() => setSelectedMovie(featuredMovie)}
                    className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition backdrop-blur-sm"
                  >
                    More Info
                  </button>
                </div>
              </div>
            </section>
          )}

          <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-6 space-y-8">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 bg-zinc-950 border border-zinc-900 p-3 rounded-xl">
              <div className="sm:hidden w-full relative mb-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search movies..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none"
                />
              </div>
              <select value={filterLang} onChange={(e) => setFilterLang(e.target.value)} className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-zinc-200">
                <option value="All">All Languages</option>
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <select value={filterGenre} onChange={(e) => setFilterGenre(e.target.value)} className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-zinc-200">
                <option value="All">All Genres</option>
                {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <select value={filterYear} onChange={(e) => setFilterYear(e.target.value)} className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-zinc-200">
                {years.map((y) => <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>)}
              </select>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-zinc-200">
                <option value="latest">Latest First</option>
                <option value="rating">Top Rated</option>
              </select>
              {isFiltering && (
                <button
                  onClick={() => { setSearchQuery(''); setFilterLang('All'); setFilterGenre('All'); setFilterYear('All'); }}
                  className="ml-auto text-xs text-amber-400 hover:underline"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {isFiltering ? (
              <div>
                <h2 className="text-lg font-bold text-white mb-4">Results ({filteredMovies.length})</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {filteredMovies.map((m) => (
                    <button key={m.id} onClick={() => setSelectedMovie(m)} className="text-left group">
                      <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 group-hover:border-amber-500 transition">
                        <img src={m.poster} alt={m.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                        <div className="absolute bottom-0 inset-x-0 p-2 bg-gradient-to-t from-black to-transparent">
                          <p className="text-white text-sm font-semibold truncate">{m.title}</p>
                          <p className="text-[11px] text-zinc-400">{m.year} • {m.language}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <MovieRow title="Trending Now" icon={<TrendingUp className="w-5 h-5 text-red-500" />} movies={activeMovies.filter((m) => m.trending)} onSelect={setSelectedMovie} />
                <MovieRow title="Latest Releases" icon={<Calendar className="w-5 h-5 text-amber-400" />} movies={[...activeMovies].sort((a, b) => b.year - a.year)} onSelect={setSelectedMovie} />
                <MovieRow title="Web Series" icon={<Tv className="w-5 h-5 text-amber-400" />} movies={activeMovies.filter((m) => m.type === 'Web Series')} onSelect={setSelectedMovie} />
                {LANGUAGES.map((lang) => (
                  <MovieRow key={lang} title={`${lang} Movies`} movies={activeMovies.filter((m) => m.language === lang && m.type === 'Movie')} onSelect={setSelectedMovie} />
                ))}
              </>
            )}
          </div>
        </main>
      )}

      {/* ADMIN VIEW */}
      {view === 'admin' && (
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          {!adminUnlocked ? (
            <form onSubmit={handleUnlockAdmin} className="max-w-sm mx-auto mt-16 bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-center space-y-4">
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
              <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold">
                Unlock Admin
              </button>
            </form>
          ) : (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
                  <p className="text-xs text-zinc-400">Add direct MP4, HLS (.m3u8), MPEG-DASH (.mpd) or direct download URLs.</p>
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

              {/* Optional Streaming Proxy URL */}
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-2">
                <label className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                  <LinkIcon className="w-3.5 h-3.5" /> Optional Cloudflare Worker Streaming Proxy URL
                </label>
                <input
                  type="url"
                  value={proxyUrl}
                  onChange={(e) => setProxyUrl(e.target.value)}
                  placeholder="https://your-worker.your-subdomain.workers.dev"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-amber-500"
                />
                <p className="text-[11px] text-zinc-500">Leave blank to play direct URLs normally, or paste your deployed worker URL to wrap all streams automatically.</p>
              </div>

              {/* Add / Edit Form */}
              <form onSubmit={handleSaveMovie} className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
                <h2 className="text-lg font-bold text-white">{editingId ? 'Edit Movie' : 'Add New Movie / Series'}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <input required placeholder="Movie Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                  <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white">
                    <option value="Movie">Movie</option>
                    <option value="Web Series">Web Series</option>
                  </select>
                  <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white">
                    {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                  <select value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white">
                    {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <input type="number" placeholder="Year" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                  <input type="number" step="0.1" placeholder="IMDb Rating" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                  <input placeholder="Poster URL" value={form.poster} onChange={(e) => setForm({ ...form, poster: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white sm:col-span-2" />
                  <input placeholder="Backdrop URL" value={form.backdrop} onChange={(e) => setForm({ ...form, backdrop: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                </div>
                <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-zinc-300">Video Sources (MP4 / M3U8 / MPD / Direct Download)</label>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, sources: [...form.sources, { label: 'Mirror', quality: '720p', url: '' }] })}
                      className="text-xs text-amber-400 hover:underline flex items-center gap-1"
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
                        {QUALITIES.map((q) => <option key={q} value={q}>{q}</option>)}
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
                          onClick={() => setForm({ ...form, sources: form.sources.filter((_, idx) => idx !== i) })}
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
                    <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} className="accent-amber-500" /> Featured
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.trending} onChange={(e) => setForm({ ...form, trending: e.target.checked })} className="accent-amber-500" /> Trending
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="accent-amber-500" /> Enabled
                  </label>
                </div>

                <div className="flex gap-3">
                  <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm">
                    {editingId ? 'Update Movie' : 'Add Movie'}
                  </button>
                  {editingId && (
                    <button type="button" onClick={() => { setForm(emptyForm); setEditingId(null); }} className="px-4 py-2.5 rounded-xl bg-zinc-800 text-white text-sm">
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              {/* Catalog List */}
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
                  <h3 className="font-bold text-white">Library ({movies.length})</h3>
                </div>
                <div className="divide-y divide-zinc-900">
                  {movies.map((m) => (
                    <div key={m.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <img src={m.poster} alt={m.title} className="w-10 h-14 rounded object-cover bg-zinc-800 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{m.title}</p>
                          <p className="text-xs text-zinc-400">{m.year} • {m.language} • {m.genre} • {m.rating} ★</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => setMovies((prev) => prev.map((x) => (x.id === m.id ? { ...x, enabled: !x.enabled } : x)))}
                          className={`p-2 rounded-lg text-xs ${m.enabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-zinc-800 text-zinc-500'}`}
                          title={m.enabled ? 'Enabled' : 'Disabled'}
                        >
                          {m.enabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => { setForm(m); setEditingId(m.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                          className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-400"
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

      {/* Modals */}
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
