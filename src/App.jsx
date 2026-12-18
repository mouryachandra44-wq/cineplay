// ... existing code ...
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
// ... existing code ...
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
            {(movie.sources?.length > 0 || movie.seasons?.[0]?.episodes?.[0]) && (
  // Admin form
  const emptyForm = {
    id: '',
    title: '',
    logo: '',
    type: 'Movie',
    description: '',
    poster: '',
    backdrop: '',
    logo: '',
    trailerUrl: '',
    year: 2025,
// ... existing code ...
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
// ... existing code ...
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
