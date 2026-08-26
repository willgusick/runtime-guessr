// ============================================================
// RUNTIME GUESSER — GAME LOGIC
// You shouldn't need to edit this file to customize the game —
// see config.js for API key, scoring, hint costs, and the movie pool.
// ============================================================

const TMDB_BASE = "https://api.themoviedb.org/3";
const POSTER_BASE = "https://image.tmdb.org/t/p/w500";
const CACHE_KEY = "runtimeGuesserCache_v2"; // bumped: now includes director/cast/genres/tagline

const IDLE_SHUFFLE_INTERVAL_MS = 3000;
const WHEEL_SPIN_DURATION_MS = 1500;
const CURTAIN_DURATION_MS = 1100;
const CURTAIN_PAUSE_MS = 700; // beat while fully closed before reopening
const STAGE_FADE_MS = 400;

// Self-contained fallback (no network request) used whenever a poster is
// missing or fails to load, so we never depend on a third-party image host.
const POSTER_PLACEHOLDER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="330">
      <rect width="220" height="330" fill="#12141c"/>
      <text x="50%" y="50%" fill="#5a5f70" font-family="sans-serif" font-size="16" text-anchor="middle" dy=".3em">No poster</text>
    </svg>`
  );

// ---------- DOM refs ----------
const stages = {
  home: document.getElementById("home-content"),
  round: document.getElementById("round-content"),
  final: document.getElementById("final-content"),
};

const el = {
  posterFrame: document.getElementById("poster-frame"),
  posterCurrent: document.getElementById("poster-current"),
  posterNext: document.getElementById("poster-next"),
  curtainLeft: document.getElementById("curtain-left"),
  curtainRight: document.getElementById("curtain-right"),

  diffBtns: document.querySelectorAll(".diff-btn"),
  difficultyHint: document.getElementById("difficulty-hint"),
  startBtn: document.getElementById("btn-start"),
  homeError: document.getElementById("home-error"),
  homeLoading: document.getElementById("home-loading"),

  roundProgress: document.getElementById("round-progress"),
  roundTotalScore: document.getElementById("round-total-score"),

  infoLine: document.getElementById("info-line"),
  infoCast: document.getElementById("info-cast"),

  hintPanel: document.getElementById("hint-panel"),
  hintRevealed: document.getElementById("hint-revealed"),
  hintBtn: document.getElementById("btn-hint"),

  guessArea: document.getElementById("guess-area"),
  modeBtns: document.querySelectorAll(".mode-btn"),
  guessInputsMinutes: document.getElementById("guess-inputs-minutes"),
  guessInputsHm: document.getElementById("guess-inputs-hm"),
  guessInputMinutes: document.getElementById("guess-input-minutes"),
  guessInputHours: document.getElementById("guess-input-hours"),
  guessInputMins: document.getElementById("guess-input-mins"),
  guessBtn: document.getElementById("btn-guess"),

  revealArea: document.getElementById("reveal-area"),
  revealTitle: document.getElementById("reveal-title"),
  revealGuess: document.getElementById("reveal-guess"),
  revealActual: document.getElementById("reveal-actual"),
  revealDiff: document.getElementById("reveal-diff"),
  revealPoints: document.getElementById("reveal-points"),
  nextBtn: document.getElementById("btn-next"),

  finalScore: document.getElementById("final-score"),
  finalTableBody: document.getElementById("final-table-body"),
  playAgainBtn: document.getElementById("btn-play-again"),
};

const DIFFICULTY_HINTS = {
  easy: "Poster, year, director, and lead actors shown up front.",
  hard: "Only year and director shown. Reveal more — genre, tagline, cast — at the cost of points.",
};

// ---------- Game state ----------
let difficulty = "easy"; // "easy" or "hard"
let guessMode = "minutes"; // "minutes" or "hm"

let state = {
  movies: [],
  currentIndex: 0,
  totalScore: 0,
  results: [],
  hintQueue: [],
  hintsRevealedThisMovie: 0,
  hintDeduction: 0,
};

let currentStage = null;
let idleShuffleTimer = null;
let idleShufflePosters = [];
let idleShuffleIndex = 0;

// ============================================================
// Stage transitions (home / round / final) — fade one out, then
// fade the next in. The poster frame itself never unmounts.
// ============================================================

function showStage(name) {
  const target = stages[name];
  const current = currentStage ? stages[currentStage] : null;

  if (current === target) return;

  if (current) {
    current.classList.add("fade-out");
    setTimeout(() => {
      current.hidden = true;
      current.classList.remove("fade-out");
      revealStage(target);
    }, STAGE_FADE_MS);
  } else {
    revealStage(target);
  }

  currentStage = name;
}

function revealStage(target) {
  target.hidden = false;
  target.classList.add("fade-out");
  void target.offsetWidth;
  target.classList.remove("fade-out");
}

// ============================================================
// TMDb lookup + cache
// ============================================================

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveCache(cache) {
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
}

// Parses "Title (Year)" -> { title, year }. Year is optional.
function parsePoolEntry(entry) {
  const match = entry.match(/^(.*)\s\((\d{4})\)$/);
  if (match) {
    return { title: match[1].trim(), year: match[2] };
  }
  return { title: entry.trim(), year: null };
}

async function resolveMovie(poolEntry) {
  const cache = loadCache();
  if (cache[poolEntry]) return cache[poolEntry];

  const { title, year } = parsePoolEntry(poolEntry);
  const searchUrl = new URL(`${TMDB_BASE}/search/movie`);
  searchUrl.searchParams.set("api_key", TMDB_API_KEY);
  searchUrl.searchParams.set("query", title);
  if (year) searchUrl.searchParams.set("year", year);

  const searchRes = await fetch(searchUrl);
  if (!searchRes.ok) throw new Error(`TMDb search failed (${searchRes.status})`);
  const searchData = await searchRes.json();
  const match = searchData.results && searchData.results[0];
  if (!match) {
    console.warn(`No TMDb match for "${poolEntry}" — skipping.`);
    return null;
  }

  const detailsUrl = new URL(`${TMDB_BASE}/movie/${match.id}`);
  detailsUrl.searchParams.set("api_key", TMDB_API_KEY);
  const detailsRes = await fetch(detailsUrl);
  if (!detailsRes.ok) throw new Error(`TMDb details failed (${detailsRes.status})`);
  const details = await detailsRes.json();

  if (!details.runtime) {
    console.warn(`"${poolEntry}" has no runtime data on TMDb — skipping.`);
    return null;
  }

  let director = "";
  let cast = [];
  try {
    const creditsUrl = new URL(`${TMDB_BASE}/movie/${match.id}/credits`);
    creditsUrl.searchParams.set("api_key", TMDB_API_KEY);
    const creditsRes = await fetch(creditsUrl);
    if (creditsRes.ok) {
      const credits = await creditsRes.json();
      const directorEntry = (credits.crew || []).find(c => c.job === "Director");
      director = directorEntry ? directorEntry.name : "";
      cast = (credits.cast || []).slice(0, 5).map(c => c.name);
    }
  } catch (err) {
    // Non-fatal — the round still works with just year/runtime/poster.
    console.warn(`Couldn't load credits for "${poolEntry}": ${err.message}`);
  }

  const movie = {
    title: details.title,
    year: (details.release_date || "").slice(0, 4),
    runtime: details.runtime,
    posterPath: details.poster_path,
    genres: (details.genres || []).map(g => g.name),
    tagline: details.tagline || "",
    director,
    cast,
  };

  cache[poolEntry] = movie;
  saveCache(cache);
  return movie;
}

function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Picks `count` distinct resolved movies from the pool, skipping any that
// fail to resolve (bad title, no TMDb match, missing runtime, etc).
async function pickMovies(count) {
  const shuffledPool = shuffle(MOVIE_POOL);
  const picked = [];

  for (const entry of shuffledPool) {
    if (picked.length >= count) break;
    try {
      const movie = await resolveMovie(entry);
      if (movie) picked.push(movie);
    } catch (err) {
      console.warn(`Skipping "${entry}": ${err.message}`);
    }
  }

  return picked;
}

function posterUrl(movie) {
  return movie && movie.posterPath ? `${POSTER_BASE}${movie.posterPath}` : POSTER_PLACEHOLDER;
}

// ============================================================
// Poster animations
// ============================================================

function resetPosterLayers() {
  el.posterCurrent.style.transition = "none";
  el.posterNext.style.transition = "none";
  el.posterCurrent.style.transform = "translateY(0%)";
  el.posterNext.style.transform = "translateY(-100%)";
  void el.posterCurrent.offsetWidth;
}

// Vertical "wheel" spin used for idle shuffling on the home screen.
function wheelSpinTo(src) {
  return new Promise(resolve => {
    resetPosterLayers();
    el.posterNext.src = src;
    el.posterNext.onerror = () => { el.posterNext.src = POSTER_PLACEHOLDER; };

    requestAnimationFrame(() => {
      el.posterCurrent.style.transition = `transform ${WHEEL_SPIN_DURATION_MS}ms ease`;
      el.posterNext.style.transition = `transform ${WHEEL_SPIN_DURATION_MS}ms ease`;
      el.posterCurrent.style.transform = "translateY(100%)";
      el.posterNext.style.transform = "translateY(0%)";
    });

    setTimeout(() => {
      el.posterCurrent.src = src;
      el.posterCurrent.onerror = () => { el.posterCurrent.src = POSTER_PLACEHOLDER; };
      resetPosterLayers();
      resolve();
    }, WHEEL_SPIN_DURATION_MS);
  });
}

function closeCurtains() {
  return new Promise(resolve => {
    el.curtainLeft.style.transform = "translateX(0%)";
    el.curtainRight.style.transform = "translateX(0%)";
    setTimeout(resolve, CURTAIN_DURATION_MS);
  });
}

function openCurtains() {
  return new Promise(resolve => {
    el.curtainLeft.style.transform = "translateX(-100%)";
    el.curtainRight.style.transform = "translateX(100%)";
    setTimeout(resolve, CURTAIN_DURATION_MS);
  });
}

function resetCurtainsInstant() {
  el.curtainLeft.style.transition = "none";
  el.curtainRight.style.transition = "none";
  el.curtainLeft.style.transform = "translateX(-100%)";
  el.curtainRight.style.transform = "translateX(100%)";
  void el.curtainLeft.offsetWidth;
  el.curtainLeft.style.transition = "";
  el.curtainRight.style.transition = "";
}

function hidePosterFrame() {
  el.posterFrame.classList.add("stage-hidden");
  setTimeout(() => {
    if (el.posterFrame.classList.contains("stage-hidden")) {
      el.posterFrame.style.display = "none";
    }
  }, STAGE_FADE_MS);
}

function showPosterFrame() {
  el.posterFrame.style.display = "";
  void el.posterFrame.offsetWidth;
  el.posterFrame.classList.remove("stage-hidden");
}

// Swaps the poster behind closed curtains, then opens them — with a
// beat of stillness while fully closed, like a real curtain change.
// In hard mode the poster stays blurred until the player guesses.
async function revealMovieBehindCurtain(movie) {
  await closeCurtains();
  el.posterCurrent.src = posterUrl(movie);
  el.posterCurrent.onerror = () => { el.posterCurrent.src = POSTER_PLACEHOLDER; };
  resetPosterLayers();
  el.posterCurrent.classList.toggle("poster-blurred", difficulty === "hard");
  await new Promise(resolve => setTimeout(resolve, CURTAIN_PAUSE_MS));
  await openCurtains();
}

// ============================================================
// Home screen idle shuffle
// ============================================================

async function startIdleShuffle() {
  stopIdleShuffle();
  el.posterCurrent.classList.remove("poster-blurred");

  const candidates = shuffle(MOVIE_POOL);
  idleShufflePosters = [];

  for (const entry of candidates) {
    if (idleShufflePosters.length >= 8) break;
    try {
      const movie = await resolveMovie(entry);
      if (movie) idleShufflePosters.push(movie);
    } catch (err) {
      // Decorative only — ignore failures here.
    }
  }

  if (idleShufflePosters.length === 0) return;

  el.posterCurrent.src = posterUrl(idleShufflePosters[0]);
  el.posterCurrent.onerror = () => { el.posterCurrent.src = POSTER_PLACEHOLDER; };
  idleShuffleIndex = 0;

  idleShuffleTimer = setInterval(() => {
    idleShuffleIndex = (idleShuffleIndex + 1) % idleShufflePosters.length;
    wheelSpinTo(posterUrl(idleShufflePosters[idleShuffleIndex]));
  }, IDLE_SHUFFLE_INTERVAL_MS);
}

function stopIdleShuffle() {
  if (idleShuffleTimer) {
    clearInterval(idleShuffleTimer);
    idleShuffleTimer = null;
  }
}

// ============================================================
// Scoring
// ============================================================

function scoreGuess(guess, actual) {
  const diff = Math.abs(guess - actual);
  const points = Math.max(0, Math.round(SCORING.MAX_POINTS - diff * SCORING.POINTS_LOST_PER_MINUTE));
  return { diff, points };
}

function formatMinutes(total) {
  if (guessMode === "hm") {
    const hours = Math.floor(total / 60);
    const mins = total % 60;
    if (hours === 0) return `${mins} min`;
    if (mins === 0) return `${hours}h`;
    return `${hours}h ${mins}m`;
  }
  return `${total} min`;
}

// ============================================================
// Hints (Hard mode)
// ============================================================

// Builds the ordered hint queue for a movie, skipping any hint type the
// movie doesn't actually have data for (e.g. no tagline on TMDb).
function buildHintQueue(movie) {
  const queue = [];

  if (movie.genres && movie.genres.length) {
    queue.push({ label: "Genre", value: movie.genres.slice(0, 2).join(", ") });
  }
  if (movie.tagline) {
    queue.push({ label: "Tagline", value: `"${movie.tagline}"` });
  }
  if (movie.cast && movie.cast[0]) {
    queue.push({ label: "Lead actor", value: movie.cast[0] });
  }
  if (movie.cast && movie.cast.length > 1) {
    queue.push({ label: "More cast", value: movie.cast.slice(1, 4).join(", ") });
  }

  return queue;
}

function nextHintCost() {
  const idx = Math.min(state.hintsRevealedThisMovie, SCORING.HINT_COSTS.length - 1);
  return SCORING.HINT_COSTS[idx];
}

function updateHintButton() {
  if (state.hintQueue.length === 0) {
    el.hintBtn.disabled = true;
    el.hintBtn.textContent = "No more hints";
    return;
  }
  el.hintBtn.disabled = false;
  el.hintBtn.textContent = `Reveal hint · −${nextHintCost()} pts`;
}

function revealHint() {
  if (state.hintQueue.length === 0) return;

  const cost = nextHintCost();
  const hint = state.hintQueue.shift();
  state.hintsRevealedThisMovie += 1;
  state.hintDeduction += cost;

  const p = document.createElement("p");
  p.innerHTML = `<strong>${hint.label}:</strong> ${hint.value}`;
  el.hintRevealed.appendChild(p);

  updateHintButton();
}

// ============================================================
// Round rendering
// ============================================================

function renderMovie(index) {
  const movie = state.movies[index];

  el.roundProgress.textContent = `Movie ${index + 1} of ${state.movies.length}`;
  el.roundTotalScore.textContent = `Score: ${state.totalScore}`;

  const directorText = movie.director ? `Directed by ${movie.director}` : "Director unknown";
  el.infoLine.textContent = movie.year ? `${movie.year} · ${directorText}` : directorText;

  if (difficulty === "easy") {
    el.infoCast.hidden = false;
    el.infoCast.textContent = movie.cast.length ? `Starring ${movie.cast.slice(0, 2).join(", ")}` : "";
    el.hintPanel.hidden = true;
  } else {
    el.infoCast.hidden = true;
    el.hintPanel.hidden = false;
    state.hintQueue = buildHintQueue(movie);
    state.hintsRevealedThisMovie = 0;
    state.hintDeduction = 0;
    el.hintRevealed.innerHTML = "";
    updateHintButton();
  }

  el.guessInputMinutes.value = "";
  el.guessInputHours.value = "";
  el.guessInputMins.value = "";
  el.guessArea.hidden = false;
  el.revealArea.hidden = true;
  el.revealArea.classList.remove("anim-good", "anim-bad", "anim-exact");

  if (guessMode === "minutes") {
    el.guessInputMinutes.focus();
  } else {
    el.guessInputHours.focus();
  }
}

// Reads the current guess (in total minutes) from whichever input mode
// is active. Returns null if the input isn't valid yet.
function readGuessMinutes() {
  if (guessMode === "minutes") {
    const raw = el.guessInputMinutes.value;
    const guess = Number(raw);
    if (!raw || Number.isNaN(guess) || guess <= 0) return null;
    return guess;
  }

  const hoursRaw = el.guessInputHours.value;
  const minsRaw = el.guessInputMins.value;
  if (!hoursRaw && !minsRaw) return null;
  const hours = Number(hoursRaw || 0);
  const mins = Number(minsRaw || 0);
  if (Number.isNaN(hours) || Number.isNaN(mins)) return null;
  const total = hours * 60 + mins;
  return total > 0 ? total : null;
}

function submitGuess() {
  const guess = readGuessMinutes();
  if (guess === null) {
    (guessMode === "minutes" ? el.guessInputMinutes : el.guessInputHours).focus();
    return;
  }

  const movie = state.movies[state.currentIndex];
  const { diff, points: basePoints } = scoreGuess(guess, movie.runtime);
  const points = Math.max(0, basePoints - state.hintDeduction);
  state.totalScore += points;
  state.results.push({
    title: movie.title,
    actual: movie.runtime,
    guess,
    diff,
    points,
  });

  el.posterCurrent.classList.remove("poster-blurred");

  el.revealTitle.textContent = `${movie.title}${movie.year ? ` (${movie.year})` : ""}`;
  el.revealGuess.textContent = `Your guess: ${formatMinutes(guess)}`;
  el.revealActual.textContent = `Actual runtime: ${formatMinutes(movie.runtime)}`;
  el.revealDiff.textContent =
    diff === 0
      ? "Exact match!"
      : `${guess > movie.runtime ? "Too high" : "Too low"} by ${diff} minute${diff === 1 ? "" : "s"}`;
  el.revealPoints.textContent = `+${points} points`;
  el.roundTotalScore.textContent = `Score: ${state.totalScore}`;

  el.revealArea.classList.remove("anim-good", "anim-bad", "anim-exact");
  void el.revealArea.offsetWidth;
  if (diff === 0) {
    el.revealArea.classList.add("anim-exact");
  } else if (diff <= 5) {
    el.revealArea.classList.add("anim-good");
  } else if (diff >= 20) {
    el.revealArea.classList.add("anim-bad");
  }

  el.guessArea.hidden = true;
  el.revealArea.hidden = false;
}

async function nextMovie() {
  state.currentIndex += 1;
  el.nextBtn.disabled = true;

  if (state.currentIndex < state.movies.length) {
    const movie = state.movies[state.currentIndex];
    await revealMovieBehindCurtain(movie);
    renderMovie(state.currentIndex);
  } else {
    await closeCurtains();
    showFinalScreen();
  }

  el.nextBtn.disabled = false;
}

// ============================================================
// Final screen
// ============================================================

function showFinalScreen() {
  el.finalScore.textContent = `${state.totalScore} / ${state.movies.length * SCORING.MAX_POINTS}`;
  el.finalTableBody.innerHTML = "";

  state.results.forEach((r, i) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${i + 1}</td>
      <td>${r.title}</td>
      <td>${r.actual} min</td>
      <td>${r.guess} min</td>
      <td>${r.diff} min</td>
      <td>${r.points}</td>
    `;
    el.finalTableBody.appendChild(row);
  });

  hidePosterFrame();
  showStage("final");
}

// ============================================================
// Game start / reset
// ============================================================

async function startGame() {
  el.homeError.textContent = "";
  el.homeLoading.hidden = false;
  el.startBtn.disabled = true;

  try {
    const movies = await pickMovies(ROUND_LENGTH);
    if (movies.length < ROUND_LENGTH) {
      throw new Error(
        `Only found ${movies.length}/${ROUND_LENGTH} movies. ` +
        `Check your TMDb API key in config.js, or add more titles to MOVIE_POOL.`
      );
    }

    state = {
      movies,
      currentIndex: 0,
      totalScore: 0,
      results: [],
      hintQueue: [],
      hintsRevealedThisMovie: 0,
      hintDeduction: 0,
    };

    stopIdleShuffle();
    showStage("round");
    await revealMovieBehindCurtain(movies[0]);
    renderMovie(0);
  } catch (err) {
    el.homeError.textContent = err.message;
  } finally {
    el.homeLoading.hidden = true;
    el.startBtn.disabled = false;
  }
}

function resetToHome() {
  resetCurtainsInstant();
  showPosterFrame();
  showStage("home");
  startIdleShuffle();
}

// ============================================================
// Event listeners
// ============================================================

el.diffBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    el.diffBtns.forEach(b => b.classList.remove("selected"));
    btn.classList.add("selected");
    difficulty = btn.dataset.difficulty;
    el.difficultyHint.textContent = DIFFICULTY_HINTS[difficulty];
  });
});

el.modeBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    el.modeBtns.forEach(b => b.classList.remove("selected"));
    btn.classList.add("selected");
    guessMode = btn.dataset.mode;

    el.guessInputsMinutes.hidden = guessMode !== "minutes";
    el.guessInputsHm.hidden = guessMode !== "hm";
    el.guessInputMinutes.value = "";
    el.guessInputHours.value = "";
    el.guessInputMins.value = "";

    if (guessMode === "minutes") {
      el.guessInputMinutes.focus();
    } else {
      el.guessInputHours.focus();
    }
  });
});

el.startBtn.addEventListener("click", startGame);
el.hintBtn.addEventListener("click", revealHint);
el.guessBtn.addEventListener("click", submitGuess);
[el.guessInputMinutes, el.guessInputHours, el.guessInputMins].forEach(input => {
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") submitGuess();
  });
});
el.nextBtn.addEventListener("click", nextMovie);
el.playAgainBtn.addEventListener("click", resetToHome);

// ============================================================
// Startup
// ============================================================

currentStage = "home";

if (!TMDB_API_KEY || TMDB_API_KEY === "PASTE_YOUR_TMDB_API_KEY_HERE") {
  el.homeError.textContent = "Add your TMDb API key to config.js before playing.";
  el.startBtn.disabled = true;
} else {
  startIdleShuffle();
}
