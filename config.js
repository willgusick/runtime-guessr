// ============================================================
// RUNTIME GUESSER — CONFIG
// This is the only file you should need to touch to customize the game.
// ============================================================

// 1) TMDb API KEY
// -------------------------------------------------------------
// Get a free key at https://www.themoviedb.org/settings/api
// (sign up -> Settings -> API -> "Create" -> choose "Developer" ->
// copy the "API Key (v3 auth)" value, NOT the "API Read Access Token")
// Paste it below between the quotes.
const TMDB_API_KEY = "14f7ab60fc8bd14ed718ec536e45e0a3";


// 2) SCORING
// -------------------------------------------------------------
// MAX_POINTS is what you get for a dead-on guess.
// POINTS_LOST_PER_MINUTE is how many points you lose for each minute
// you're off, in either direction. Score never goes below 0 for a round.
//
// HINT_COSTS applies in Hard mode only: the points deducted for each
// hint you reveal (1st hint costs the first number, 2nd costs the
// second, etc). If you reveal more hints than there are numbers here,
// the last value repeats.
const SCORING = {
  MAX_POINTS: 5000,
  POINTS_LOST_PER_MINUTE: 90,
  HINT_COSTS: [200, 400, 600, 800],
};


// 3) MOVIE POOL
// -------------------------------------------------------------
// Each round picks random movies from this list. Add or remove titles
// freely — just use "Title (Year)" exactly as it appears on TMDb/IMDB
// to make sure the right movie/version gets matched. Year is optional
// but strongly recommended (avoids remakes/sequels matching wrong).
//
// The game looks each title up on TMDb the first time you play, then
// caches the result in your browser (localStorage) so future games
// load instantly and don't re-hit the API.
const MOVIE_POOL = [
  "The Shawshank Redemption (1994)",
  "The Godfather (1972)",
  "The Dark Knight (2008)",
  "Pulp Fiction (1994)",
  "Forrest Gump (1994)",
  "Inception (2010)",
  "Fight Club (1999)",
  "The Matrix (1999)",
  "Goodfellas (1990)",
  "The Lord of the Rings: The Fellowship of the Ring (2001)",
  "The Lord of the Rings: The Return of the King (2003)",
  "Se7en (1995)",
  "The Silence of the Lambs (1991)",
  "Saving Private Ryan (1998)",
  "The Green Mile (1999)",
  "Interstellar (2014)",
  "The Prestige (2006)",
  "Gladiator (2000)",
  "The Departed (2006)",
  "Whiplash (2014)",
  "Parasite (2019)",
  "Joker (2019)",
  "Django Unchained (2012)",
  "The Wolf of Wall Street (2013)",
  "Titanic (1997)",
  "Avatar (2009)",
  "Jurassic Park (1993)",
  "Star Wars (1977)",
  "The Empire Strikes Back (1980)",
  "Back to the Future (1985)",
  "Raiders of the Lost Ark (1981)",
  "E.T. the Extra-Terrestrial (1982)",
  "Jaws (1975)",
  "Rocky (1976)",
  "Alien (1979)",
  "Aliens (1986)",
  "Terminator 2: Judgment Day (1991)",
  "Die Hard (1988)",
  "The Shining (1980)",
  "Casablanca (1942)",
  "Psycho (1960)",
  "Toy Story (1995)",
  "Finding Nemo (2003)",
  "The Lion King (1994)",
  "Up (2009)",
  "WALL-E (2008)",
  "Spirited Away (2001)",
  "Coco (2017)",
  "Frozen (2013)",
  "Shrek (2001)",
  "The Avengers (2012)",
  "Avengers: Endgame (2019)",
  "Iron Man (2008)",
  "Black Panther (2018)",
  "Spider-Man: Into the Spider-Verse (2018)",
  "Guardians of the Galaxy (2014)",
  "Deadpool (2016)",
  "Mad Max: Fury Road (2015)",
  "John Wick (2014)",
  "Knives Out (2019)",
  "The Grand Budapest Hotel (2014)",
  "Her (2013)",
  "Ex Machina (2014)",
  "Arrival (2016)",
  "Dune (2021)",
  "Everything Everywhere All at Once (2022)",
  "Oppenheimer (2023)",
  "Barbie (2023)",
  "The Social Network (2010)",
  "No Country for Old Men (2007)",
  "There Will Be Blood (2007)",
  "Inglourious Basterds (2009)",
  "Once Upon a Time in Hollywood (2019)",
  "Napoleon Dynamite (2004)",
  "Superbad (2007)",
  "Bridesmaids (2011)",
  "Anchorman: The Legend of Ron Burgundy (2004)",
  "The Hangover (2009)",
  "Legally Blonde (2001)",
  "Mean Girls (2004)",
  "Notting Hill (1999)",
  "The Princess Bride (1987)",
"Get Out (2017)",
"Hereditary (2018)",
"A Quiet Place (2018)",
"The Exorcist (1973)",
"Halloween (1978)",
"Apocalypse Now (1979)",
"Full Metal Jacket (1987)",
"Schindler's List (1993)",
"Braveheart (1995)",
"1917 (2019)",
"Dunkirk (2017)",
"Chicago (2002)",
"La La Land (2016)",
"Singin' in the Rain (1952)",
"Rocky IV (1985)",
"Moneyball (2011)",
"Rudy (1993)",
"Parasite (2019)",
"Amélie (2001)",
"Oldboy (2003)",
"City of God (2002)",
"Pan's Labyrinth (2006)",
"Life Is Beautiful (1997)",
"Some Like It Hot (1959)",
"12 Angry Men (1957)",
"To Kill a Mockingbird (1962)",
"Good Will Hunting (1997)",
"A Beautiful Mind (2001)",
"The Truman Show (1998)",
"Eternal Sunshine of the Spotless Mind (2004)",
"The Sixth Sense (1999)",
"Memento (2000)",
"The Usual Suspects (1995)",
"American Beauty (1999)",
"Fargo (1996)",
"Trainspotting (1996)",
"The Big Lebowski (1998)",
"Reservoir Dogs (1992)",
"Kill Bill: Vol. 1 (2003)",
"Green Book (2018)",
"Moonlight (2016)",
"Spotlight (2015)",
"Argo (2012)",
"The King's Speech (2010)",
"Slumdog Millionaire (2008)",
"The Pianist (2002)",
"Amadeus (1984)",
"Citizen Kane (1941)",
"Vertigo (1958)",
"Rear Window (1954)",
"2001: A Space Odyssey (1968)",
"Blade Runner (1982)",
"Blade Runner 2049 (2017)",
"Men in Black (1997)",
"Independence Day (1996)",
"Ghostbusters (1984)",
"Edward Scissorhands (1990)",
"Harry Potter and the Sorcerer's Stone (2001)",
"Inside Out (2015)",
"The Incredibles (2004)",
];


// 4) ROUND LENGTH
// -------------------------------------------------------------
const ROUND_LENGTH = 5;
