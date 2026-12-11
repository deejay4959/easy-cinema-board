/* Easy Cinema Board — custom:easy-cinema-board
 * A movie-theater style poster board for Home Assistant dashboards and wall displays.
 *   - Poster slideshow: Now Available / Just Added / Coming Soon (from a feed sensor: Plex and/or Radarr)
 *   - Movie / TV Now Playing (any media_player, e.g. Plex), including streaming apps such as
 *     YouTube TV or Netflix on a Chromecast / Google TV, with the poster looked up on TMDB
 *   - Music Now Playing (any media_player, e.g. Music Assistant)
 *   - Game Day live scoreboard (Team Tracker sensors) while a game is on in the room
 * The marquee header and footers are drawn by the card from your theater name.
 * Built by a non-developer with help from Claude (Anthropic). Provided as-is under the MIT license.
 */
const ECB_VERSION = '1.3.3';

(() => {
  if (customElements.get('easy-cinema-board')) return;

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const fdate = (s) => { const p = String(s).split('-').map(Number); return MONTHS[p[1] - 1] + ' ' + p[2]; };
  const shuffle = (a) => { a = (a || []).slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  // Players that already send real posters. Everything else (Cast, Google TV, Apple TV, Roku...)
  // is treated as a streaming player: shown only when it reports a video title.
  const LIBRARY = ['plex', 'jellyfin', 'emby', 'kodi'];
  const NOT_VIDEO = ['music', 'podcast', 'app', 'image', 'playlist'];
  const norm = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
  const TMDB_IMG = 'https://image.tmdb.org/t/p/original';
  // TMDB poster links saved by older versions (or sent by Radarr) ask for a smaller size: use the full-size poster.
  const tmdbFull = (u) => String(u || '').replace(/^(https:\/\/image\.tmdb\.org\/t\/p\/)w\d+\//, '$1original/');
  // Live TV titles that aren't a movie or show, so a TMDB search would only find an unrelated poster:
  // games, sports shows and channels, news and weather. These show the title card instead.
  const GENERIC_SPORT = /^(?:(?:ncaa|ncaaf|ncaab|college|nfl|nba|wnba|mlb|nhl|mls|nwsl|pga|lpga|liv golf|nascar|indycar|ufc|wwe|aew|f1|formula 1|premier league|serie a|la liga|bundesliga|uefa|fifa|champions league|world cup|olympics?|winter olympics|summer olympics|sec|acc|big ten|big 12|pac 12|march madness|final four|super bowl|world series|stanley cup|monday night|thursday night|sunday night|saturday night football)\b.*|.*\b(?:football|basketball|baseball|hockey|soccer|golf|tennis|boxing|wrestling|softball|volleyball|lacrosse|racing|motorsports?)(?: (?:game|games|live|tonight|countdown|championship|championships|playoffs?|bowl|night|primetime|today|central|highlights))?|sportscenter.*|.*\b(?:pregame|postgame|pre game|post game|halftime|kickoff|tip off|countdown|gameday|game day|highlights)\b.*|.+\s@\s.+)$/i;
  const GENERIC_NEWS = /^(?:.*\bnews(?:\s+(?:at|tonight|live|now|today|this morning|this evening|\d).*)?|live|live:.*|breaking news.*|good morning america|the today show|today with .*|cbs mornings|cbs this morning|cbs evening news|nbc nightly news.*|abc world news tonight.*|world news tonight.*|meet the press|face the nation|this week with .*|fox (?:and|&) friends.*|morning joe|the five|the view|anderson cooper 360|ac360|cnn newsroom.*|cnn this morning|hannity|gutfeld!?|the ingraham angle|special report.*|the situation room.*|weather|.*\bweather\b.*|local news|press conference|.*\bdebate\b.*|election (?:night|day|coverage).*|.*\b(?:presidential|state of the union)\b.*)$/i;
  const GENERIC_CHANNEL = /^(?:espn|espn2|espnu|espnews|fs1|fs2|fox sports 1|fox sports 2|sec network|acc network|big ten network|btn|nfl network|nfl redzone|redzone|nba tv|mlb network|nhl network|golf channel|tennis channel|cbs sports network|cnn|hln|fox news|fox news channel|fox business|msnbc|cnbc|newsnation|abc|cbs|nbc|fox|pbs|the weather channel|weather channel|c span|c span2|youtube tv)$/i;
  const genericLive = (t) => { t = String(t || '').replace(/\s*\(\d{4}\)\s*$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(); return !!t && (GENERIC_SPORT.test(t) || GENERIC_NEWS.test(t) || GENERIC_CHANNEL.test(t)); };
  /* Sharper album art, the same way MA Easy Player does it: when a song's art is narrower than
   * min_poster_width, look the song up on Apple's iTunes Search (no key), then MusicBrainz / Cover Art
   * Archive, and use that copy only when the artist matches. Results are kept per song. */
  const ECB_ART = new Map();
  const artNorm = (x) => String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+-\s+.*$/, '').replace(/&/g, 'and').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const artFirst = (a) => String(a || '').split(/,|&|\/|\s+feat\.?\s+|\s+ft\.?\s+|\s+featuring\s+|\s+with\s+|\s+x\s+/i)[0].trim();
  const artSame = (a, b) => { a = artNorm(a); b = artNorm(b); return !!a && !!b && (a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ')); };
  const artSize = (url) => new Promise((res) => {
    const im = new Image(); let done = false;
    const fin = (w) => { if (!done) { done = true; res(w); } };
    im.onload = () => fin(im.naturalWidth || 0); im.onerror = () => fin(-1);
    setTimeout(() => fin(-1), 8000); im.src = url;
  });
  const artItunes = async (artist, title) => {
    const r = await fetch('https://itunes.apple.com/search?media=music&entity=song&limit=25&term=' + encodeURIComponent(artFirst(artist) + ' ' + artNorm(title)));
    if (!r.ok) return null;
    const list = ((await r.json()) || {}).results || [];
    const t = artNorm(title);
    const ok = list.filter((x) => x.artworkUrl100 && artSame(x.artistName, artFirst(artist)));
    const exact = ok.filter((x) => artNorm(x.trackName) === t);
    const cands = exact.length ? exact : ok.filter((x) => artNorm(x.trackName).startsWith(t) || t.startsWith(artNorm(x.trackName)));
    /* Prefer the original album: skip greatest-hits, live and soundtrack albums when another copy exists, then take the earliest release. */
    const comp = (x) => /\b(greatest|essential|best of|hits|collection|anthology|gold|definitive|ultimate|live|soundtrack|karaoke|tribute|now that|playlist|years|edition 2)\b/i.test(x.collectionName || '') || x.collectionArtistName === 'Various Artists' ? 1 : 0;
    cands.sort((a, b) => comp(a) - comp(b) || String(a.releaseDate || '9').localeCompare(String(b.releaseDate || '9')));
    const hit = cands[0];
    return hit ? hit.artworkUrl100.replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/1200x1200bb.jpg') : null;
  };
  const artMusicBrainz = async (artist, title) => {
    const q = 'recording:"' + artNorm(title).replace(/"/g, '') + '" AND artist:"' + artFirst(artist).replace(/"/g, '') + '"';
    const r = await fetch('https://musicbrainz.org/ws/2/recording?fmt=json&limit=5&query=' + encodeURIComponent(q));
    if (!r.ok) return null;
    const recs = ((await r.json()) || {}).recordings || [];
    for (const rec of recs) {
      const who = (rec['artist-credit'] || []).map((c) => c.name).join(' ');
      if (!artSame(who, artFirst(artist)) && !artSame(artFirst(who), artFirst(artist))) continue;
      const rels = (rec.releases || []).filter((x) => x.status !== 'Bootleg' && !(((x['release-group'] || {})['secondary-types']) || []).some((y) => /compilation|live|soundtrack/i.test(y)));
      rels.sort((a, b) => (((b['release-group'] || {})['primary-type'] === 'Album') - ((a['release-group'] || {})['primary-type'] === 'Album')));
      for (const rel of rels.slice(0, 3)) {
        const url = 'https://coverartarchive.org/release/' + rel.id + '/front-1200';
        if ((await artSize(url)) > 0) return url;
      }
    }
    return null;
  };

  // theater_name -> [top line, big gold line]. A string puts its last word on the big line;
  // a list of two strings sets the split exactly.
  const splitName = (n) => {
    if (Array.isArray(n)) { const w = n.map((x) => (x == null ? '' : String(x))); return w.length > 1 ? [w[0], w[1]] : ['', w[0] || '']; }
    const w = String(n || '').trim().split(/\s+/).filter(Boolean);
    const main = w.pop() || '';
    return [w.join(' '), main];
  };

  // Holiday footers. Each shows between its start and end date (MM-DD, every year).
  // Thanksgiving's empty end means Thanksgiving Day (the 4th Thursday of November).
  // When dates overlap, the first holiday in HOLIDAY_ORDER wins.
  const HOLIDAYS = {
    new_year: { name: "New Year's", start: '12-27', end: '01-01' },
    valentines: { name: "Valentine's Day", start: '02-07', end: '02-14' },
    july4: { name: 'July 4th', start: '07-01', end: '07-04' },
    halloween: { name: 'Halloween', start: '10-24', end: '10-31' },
    thanksgiving: { name: 'Thanksgiving', start: '11-22', end: '' },
    christmas: { name: 'Christmas', start: '12-15', end: '12-26' },
  };
  const HOLIDAY_ORDER = ['christmas', 'new_year', 'thanksgiving', 'halloween', 'july4', 'valentines'];
  const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // 'MM-DD' (also M/D) -> month*100 + day, or null if it isn't a real date
  const md = (v) => {
    const m = String(v == null ? '' : v).trim().match(/^(\d{1,2})[-/.](\d{1,2})$/);
    if (!m) return null;
    const mo = +m[1], d = +m[2];
    return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? mo * 100 + d : null;
  };
  const thanksgivingDay = (y) => { const w = new Date(y, 10, 1).getDay(); return 1 + ((4 - w + 7) % 7) + 21; };
  const holidayRange = (key, opt, y) => {
    const h = HOLIDAYS[key], o = opt || {};
    const s = md(o.start) || md(h.start);
    let e = md(o.end) || md(h.end);
    if (!e && key === 'thanksgiving') e = 1100 + thanksgivingDay(y);
    return [s, e];
  };
  const holiday = (opts, now) => {
    const d = now || new Date(), today = (d.getMonth() + 1) * 100 + d.getDate();
    for (const k of HOLIDAY_ORDER) {
      const o = (opts || {})[k] || {};
      if (o.show === false) continue;
      const [s, e] = holidayRange(k, o, d.getFullYear());
      if (!s || !e) continue;
      if (s <= e ? today >= s && today <= e : today >= s || today <= e) return k;
    }
    return null;
  };
  const mdText = (n) => (n ? MON3[Math.floor(n / 100) - 1] + ' ' + (n % 100) : '');

  const DEFAULT_LABELS = {
    now_available: 'Now Available', just_added: 'Just Added', coming_soon: 'Coming Soon', now_playing: 'Now Playing',
    thanksgiving: 'Happy Thanksgiving', christmas: 'Merry Christmas',
    new_year: 'Happy New Year', valentines: "Happy Valentine's Day", july4: 'Happy 4th of July', halloween: 'Happy Halloween',
    in_theaters: 'In Theaters', on_digital: 'On Digital', on_disc: 'On Disc', paused: 'Paused', music: 'Music',
    waiting: 'Waiting for the poster feed',
    game_day: 'Game Day', final: 'Final', touchdown: 'Touchdown!', field_goal: 'Field Goal!', safety: 'Safety!',
    extra_point: 'Extra Point', goal: 'Goal!', score: 'Score!', win_probability: 'Win Probability',
  };

  // ---------- marquee artwork (2160 x 300) ----------
  let BULBS = '';
  for (let x = 60; x <= 2100; x += 60) for (const y of [26, 274]) BULBS += `<circle cx="${x}" cy="${y}" r="6"/>`;

  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="ecb-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A3"/><stop offset=".5" stop-color="#F2B640"/><stop offset="1" stop-color="#B9761A"/></linearGradient>
    <linearGradient id="ecb-autumn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD98A"/><stop offset=".5" stop-color="#F59E0B"/><stop offset="1" stop-color="#C2410C"/></linearGradient>
    <linearGradient id="ecb-xred" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A8A"/><stop offset=".5" stop-color="#E11D2E"/><stop offset="1" stop-color="#991B1B"/></linearGradient>
    <linearGradient id="ecb-water" x1="0" x2="1"><stop offset="0" stop-color="#38BDF8" stop-opacity="0"/><stop offset=".25" stop-color="#38BDF8"/><stop offset="1" stop-color="#7DD3FC"/></linearGradient>
    <linearGradient id="ecb-water2" x1="1" x2="0"><stop offset="0" stop-color="#38BDF8" stop-opacity="0"/><stop offset=".25" stop-color="#38BDF8"/><stop offset="1" stop-color="#7DD3FC"/></linearGradient>
    <radialGradient id="ecb-starglow"><stop offset="0" stop-color="#FFFBE6" stop-opacity=".95"/><stop offset=".35" stop-color="#FDE68A" stop-opacity=".45"/><stop offset="1" stop-color="#FDE68A" stop-opacity="0"/></radialGradient>
    <filter id="ecb-glow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <clipPath id="ecb-inner"><rect x="34" y="40" width="2092" height="220"/></clipPath>
    <g id="ecb-turkey"><g transform="translate(0,-10)"><g><ellipse cx="0" cy="-55" rx="22" ry="62" fill="#B91C1C" transform="rotate(-75)"/><ellipse cx="0" cy="-55" rx="22" ry="62" fill="#EA580C" transform="rotate(-50)"/><ellipse cx="0" cy="-55" rx="22" ry="62" fill="#F59E0B" transform="rotate(-25)"/><ellipse cx="0" cy="-58" rx="22" ry="64" fill="#B91C1C" transform="rotate(0)"/><ellipse cx="0" cy="-55" rx="22" ry="62" fill="#F59E0B" transform="rotate(25)"/><ellipse cx="0" cy="-55" rx="22" ry="62" fill="#EA580C" transform="rotate(50)"/><ellipse cx="0" cy="-55" rx="22" ry="62" fill="#B91C1C" transform="rotate(75)"/><g fill="#FCD34D" opacity=".9"><ellipse cx="0" cy="-100" rx="9" ry="14" transform="rotate(-75)"/><ellipse cx="0" cy="-100" rx="9" ry="14" transform="rotate(-50)"/><ellipse cx="0" cy="-100" rx="9" ry="14" transform="rotate(-25)"/><ellipse cx="0" cy="-104" rx="9" ry="14"/><ellipse cx="0" cy="-100" rx="9" ry="14" transform="rotate(25)"/><ellipse cx="0" cy="-100" rx="9" ry="14" transform="rotate(50)"/><ellipse cx="0" cy="-100" rx="9" ry="14" transform="rotate(75)"/></g></g><ellipse cx="0" cy="28" rx="46" ry="50" fill="#7C4A21"/><ellipse cx="0" cy="38" rx="30" ry="34" fill="#9A5B2A"/><circle cx="0" cy="-22" r="27" fill="#8B5530"/><circle cx="-10" cy="-28" r="6" fill="#fff"/><circle cx="10" cy="-28" r="6" fill="#fff"/><circle cx="-9" cy="-27" r="3" fill="#111"/><circle cx="11" cy="-27" r="3" fill="#111"/><path d="M-8 -16 L8 -16 L0 -2 Z" fill="#F59E0B"/><path d="M3 -8 C 12 0, 10 14, 3 16 C -2 10, -1 0, 3 -8 Z" fill="#DC2626"/><path d="M-18 76 l0 14 m0 0 l-9 8 m9 -8 l0 10 m0 -10 l9 8" stroke="#F59E0B" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M18 76 l0 14 m0 0 l-9 8 m9 -8 l0 10 m0 -10 l9 8" stroke="#F59E0B" stroke-width="5" stroke-linecap="round" fill="none"/></g></g>
<g id="ecb-star"><circle r="95" fill="url(#ecb-starglow)"/><path d="M0 -95 L12 -12 L80 0 L12 12 L0 110 L-12 12 L-80 0 L-12 -12 Z" fill="#FFF7D1" filter="url(#ecb-glow)"/><path d="M0 -50 L6 -6 L42 0 L6 6 L0 58 L-6 6 L-42 0 L-6 -6 Z" fill="#FDE68A" transform="rotate(45)" opacity=".85"/><circle r="12" fill="#FFFFFF"/><g fill="#FFF3C4"><path d="M-110 -60 l3 -9 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3 z"/><path d="M95 -70 l2 -7 l2 7 l7 2 l-7 2 l-2 7 l-2 -7 l-7 -2 z"/><path d="M105 55 l2 -6 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 z"/></g></g>
<g id="ecb-presents"><rect x="-105" y="-10" width="120" height="100" rx="6" fill="#DC2626"/><rect x="-53" y="-10" width="18" height="100" fill="#FCD34D"/><rect x="-105" y="30" width="120" height="16" fill="#FCD34D"/><path d="M-44 -10 C -70 -45, -95 -20, -44 -10 C -18 -45, 8 -20, -44 -10 Z" fill="#FCD34D" stroke="#B45309" stroke-width="2"/><rect x="20" y="20" width="90" height="70" rx="6" fill="#15803D"/><rect x="57" y="20" width="14" height="70" fill="#F8FAFC"/><rect x="20" y="48" width="90" height="13" fill="#F8FAFC"/><path d="M64 20 C 44 -6, 24 12, 64 20 C 84 -6, 104 12, 64 20 Z" fill="#F8FAFC" stroke="#94A3B8" stroke-width="2"/><rect x="-70" y="-62" width="64" height="52" rx="5" fill="#F2B640"/><rect x="-44" y="-62" width="12" height="52" fill="#DC2626"/><rect x="-70" y="-42" width="64" height="11" fill="#DC2626"/><path d="M-38 -62 C -54 -84, -70 -70, -38 -62 C -22 -84, -6 -70, -38 -62 Z" fill="#DC2626"/></g>

<linearGradient id="ecb-pink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC6DA"/><stop offset=".5" stop-color="#F43F75"/><stop offset="1" stop-color="#9F1239"/></linearGradient>
<linearGradient id="ecb-champ" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#FDE68A"/><stop offset="1" stop-color="#D4A017"/></linearGradient>
<linearGradient id="ecb-usa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#DBEAFE"/><stop offset="1" stop-color="#60A5FA"/></linearGradient>
<g id="ecb-burst" stroke-width="7" stroke-linecap="round" filter="url(#ecb-glow)"><line x1="22" y1="0" x2="76" y2="0"/><circle cx="92" cy="0" r="6" stroke="none"/><line x1="20" y1="8" x2="70" y2="29"/><circle cx="85" cy="35" r="6" stroke="none"/><line x1="16" y1="16" x2="54" y2="54"/><circle cx="65" cy="65" r="6" stroke="none"/><line x1="8" y1="20" x2="29" y2="70"/><circle cx="35" cy="85" r="6" stroke="none"/><line x1="0" y1="22" x2="0" y2="76"/><circle cx="0" cy="92" r="6" stroke="none"/><line x1="-8" y1="20" x2="-29" y2="70"/><circle cx="-35" cy="85" r="6" stroke="none"/><line x1="-16" y1="16" x2="-54" y2="54"/><circle cx="-65" cy="65" r="6" stroke="none"/><line x1="-20" y1="8" x2="-70" y2="29"/><circle cx="-85" cy="35" r="6" stroke="none"/><line x1="-22" y1="0" x2="-76" y2="0"/><circle cx="-92" cy="0" r="6" stroke="none"/><line x1="-20" y1="-8" x2="-70" y2="-29"/><circle cx="-85" cy="-35" r="6" stroke="none"/><line x1="-16" y1="-16" x2="-54" y2="-54"/><circle cx="-65" cy="-65" r="6" stroke="none"/><line x1="-8" y1="-20" x2="-29" y2="-70"/><circle cx="-35" cy="-85" r="6" stroke="none"/><line x1="-0" y1="-22" x2="-0" y2="-76"/><circle cx="-0" cy="-92" r="6" stroke="none"/><line x1="8" y1="-20" x2="29" y2="-70"/><circle cx="35" cy="-85" r="6" stroke="none"/><line x1="16" y1="-16" x2="54" y2="-54"/><circle cx="65" cy="-65" r="6" stroke="none"/><line x1="20" y1="-8" x2="70" y2="-29"/><circle cx="85" cy="-35" r="6" stroke="none"/><circle r="9" stroke="none"/></g>
<g id="ecb-flute"><path d="M-22 -92 L22 -92 L13 -12 Q0 4 -13 -12 Z" fill="#FDE68A" fill-opacity=".85" stroke="#F8FAFC" stroke-width="3"/><g fill="#FFFBEB"><circle cx="-5" cy="-30" r="3"/><circle cx="6" cy="-50" r="2.5"/><circle cx="-3" cy="-66" r="2"/></g><rect x="-3" y="-6" width="6" height="72" fill="#E5E7EB"/><ellipse cx="0" cy="68" rx="26" ry="7" fill="#E5E7EB"/></g>
<g id="ecb-cheers"><use href="#ecb-flute" transform="translate(-34,8) rotate(-14)"/><use href="#ecb-flute" transform="translate(34,8) rotate(14)"/><path d="M0 -122 l5 -14 l5 14 l14 5 l-14 5 l-5 14 l-5 -14 l-14 -5 z" fill="#FFF7D1" filter="url(#ecb-glow)" transform="translate(-5,6)"/></g>
<path id="ecb-heart" d="M0 36 C -62 0, -46 -56, 0 -24 C 46 -56, 62 0, 0 36 Z"/>
<g id="ecb-hearts"><use href="#ecb-heart" fill="#F9A8D4" transform="translate(-78,-48) rotate(-18) scale(.8)"/><use href="#ecb-heart" fill="#E11D48" stroke="#FFE4E6" stroke-width="3" transform="scale(1.55)"/><use href="#ecb-heart" fill="#FB7185" transform="translate(84,40) rotate(16) scale(.75)"/></g>
<g id="ecb-flag" transform="skewY(-5)"><rect x="-150" y="-112" width="8" height="226" rx="4" fill="#D6D3D1"/><circle cx="-146" cy="-116" r="9" fill="#F2B640"/><rect x="-140" y="-100.0" width="240" height="11.5" fill="#DC2626"/><rect x="-140" y="-88.5" width="240" height="11.5" fill="#F8FAFC"/><rect x="-140" y="-76.9" width="240" height="11.5" fill="#DC2626"/><rect x="-140" y="-65.4" width="240" height="11.5" fill="#F8FAFC"/><rect x="-140" y="-53.8" width="240" height="11.5" fill="#DC2626"/><rect x="-140" y="-42.3" width="240" height="11.5" fill="#F8FAFC"/><rect x="-140" y="-30.8" width="240" height="11.5" fill="#DC2626"/><rect x="-140" y="-19.2" width="240" height="11.5" fill="#F8FAFC"/><rect x="-140" y="-7.7" width="240" height="11.5" fill="#DC2626"/><rect x="-140" y="3.8" width="240" height="11.5" fill="#F8FAFC"/><rect x="-140" y="15.4" width="240" height="11.5" fill="#DC2626"/><rect x="-140" y="26.9" width="240" height="11.5" fill="#F8FAFC"/><rect x="-140" y="38.5" width="240" height="11.5" fill="#DC2626"/><rect x="-140" y="-100" width="100" height="81" fill="#1E3A8A"/><g fill="#F8FAFC"><circle cx="-128" cy="-90" r="3.4"/><circle cx="-109" cy="-90" r="3.4"/><circle cx="-90" cy="-90" r="3.4"/><circle cx="-71" cy="-90" r="3.4"/><circle cx="-52" cy="-90" r="3.4"/><circle cx="-128" cy="-74" r="3.4"/><circle cx="-109" cy="-74" r="3.4"/><circle cx="-90" cy="-74" r="3.4"/><circle cx="-71" cy="-74" r="3.4"/><circle cx="-52" cy="-74" r="3.4"/><circle cx="-128" cy="-58" r="3.4"/><circle cx="-109" cy="-58" r="3.4"/><circle cx="-90" cy="-58" r="3.4"/><circle cx="-71" cy="-58" r="3.4"/><circle cx="-52" cy="-58" r="3.4"/><circle cx="-128" cy="-42" r="3.4"/><circle cx="-109" cy="-42" r="3.4"/><circle cx="-90" cy="-42" r="3.4"/><circle cx="-71" cy="-42" r="3.4"/><circle cx="-52" cy="-42" r="3.4"/><circle cx="-128" cy="-26" r="3.4"/><circle cx="-109" cy="-26" r="3.4"/><circle cx="-90" cy="-26" r="3.4"/><circle cx="-71" cy="-26" r="3.4"/><circle cx="-52" cy="-26" r="3.4"/></g></g>
<g id="ecb-pumpkin"><rect x="-8" y="-104" width="16" height="30" rx="5" fill="#65A30D" transform="rotate(10)"/><ellipse cx="-40" cy="0" rx="58" ry="78" fill="#C2410C"/><ellipse cx="40" cy="0" rx="58" ry="78" fill="#C2410C"/><ellipse cx="0" cy="0" rx="62" ry="84" fill="#F97316"/><g fill="#FDE68A" filter="url(#ecb-glow)"><path d="M-48 -26 L-18 -26 L-33 -52 Z"/><path d="M18 -26 L48 -26 L33 -52 Z"/><path d="M-6 -6 L6 -6 L0 -20 Z"/><path d="M-56 16 L56 16 Q44 54 0 58 Q-44 54 -56 16 Z M-30 16 L-20 30 L-10 16 Z M10 16 L20 30 L30 16 Z"/></g></g>
<path id="ecb-bat" d="M0 0 C -15 -18 -40 -20 -60 -8 C -48 -4 -44 4 -46 12 C -36 4 -26 6 -20 14 C -14 6 -6 6 0 10 C 6 6 14 6 20 14 C 26 6 36 4 46 12 C 44 4 48 -4 60 -8 C 40 -20 15 -18 0 0 Z M-6 -2 L-8 -14 L-2 -6 Z M6 -2 L8 -14 L2 -6 Z" fill="#1E1033" stroke="#C4B5FD" stroke-width="3"/>
<g id="ecb-moonbats"><circle r="80" fill="#FDE68A" filter="url(#ecb-glow)"/><circle cx="26" cy="-14" r="70" fill="#0A0F1F"/><use href="#ecb-bat" transform="translate(-30,15) scale(1.7)"/><use href="#ecb-bat" transform="translate(-150,-55) scale(1.05)"/><use href="#ecb-bat" transform="translate(110,60) scale(.95)"/></g>
  </defs></svg>`;

  const frame = (inner) => `<svg viewBox="0 0 2160 300" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
    <rect width="2160" height="300" rx="28" fill="#0A0F1F"/>
    <rect x="3" y="3" width="2154" height="294" rx="26" fill="none" stroke="url(#ecb-gold)" stroke-width="6"/>
    <g fill="#FFF3C4" filter="url(#ecb-glow)">${BULBS}</g>${inner}</svg>`;

  // wave flourish whose right end sits at x = 0 (left side); mirrored for the right side
  const WAVE = `<path d="M-630 0 C -560 -30, -490 30, -420 0 S -280 -30, -210 0 S -70 30, 0 0" fill="none" stroke-width="10" stroke-linecap="round"/>
    <path d="M-580 24 C -510 -4, -440 52, -370 24 S -230 -4, -160 24 S -50 42, 10 28" fill="none" stroke-width="5" stroke-linecap="round" opacity=".7"/>`;
  const FOOT_WAVES = `<path d="M50 160 C 120 130, 190 190, 260 160 S 400 130, 470 160" fill="none" stroke="url(#ecb-water)" stroke-width="10" stroke-linecap="round"/>
    <path d="M90 186 C 160 158, 230 214, 300 186 S 430 168, 480 184" fill="none" stroke="url(#ecb-water)" stroke-width="5" stroke-linecap="round" opacity=".7"/>
    <path d="M2110 160 C 2040 130, 1970 190, 1900 160 S 1760 130, 1690 160" fill="none" stroke="url(#ecb-water2)" stroke-width="10" stroke-linecap="round"/>
    <path d="M2070 186 C 2000 158, 1930 214, 1860 186 S 1730 168, 1680 184" fill="none" stroke="url(#ecb-water2)" stroke-width="5" stroke-linecap="round" opacity=".7"/>`;

  const headerSvg = (top, main) => frame(top
    ? `<text class="fit" data-max="1660" transform="translate(1080,122) scale(1.14,1)" x="0" y="0" text-anchor="middle" font-family="Anton,Impact,sans-serif" font-size="76" letter-spacing="24" fill="#F5EFE0" stroke="#F5EFE0" stroke-width="2.5" stroke-linejoin="round">${esc(top.toUpperCase())}</text>
       <text class="fit hmain" data-max="1500" x="1080" y="232" text-anchor="middle" font-family="Limelight,serif" font-size="118" letter-spacing="10" fill="url(#ecb-gold)" stroke="#5A3A08" stroke-width="2">${esc(main.toUpperCase())}</text>
       <g clip-path="url(#ecb-inner)"><g class="wl" stroke="url(#ecb-water)" transform="translate(790,190)">${WAVE}</g><g class="wr" stroke="url(#ecb-water2)" transform="translate(1370,190) scale(-1,1)">${WAVE}</g></g>`
    : `<text class="fit hmain" data-max="1500" x="1080" y="196" text-anchor="middle" font-family="Limelight,serif" font-size="128" letter-spacing="10" fill="url(#ecb-gold)" stroke="#5A3A08" stroke-width="2">${esc(main.toUpperCase())}</text>
       <g clip-path="url(#ecb-inner)"><g class="wl" stroke="url(#ecb-water)" transform="translate(760,160)">${WAVE}</g><g class="wr" stroke="url(#ecb-water2)" transform="translate(1400,160) scale(-1,1)">${WAVE}</g></g>`);

  const footerSvg = (kind, L) => {
    if (kind === 'thanksgiving') return frame(`<text class="fit" data-max="1340" x="1080" y="192" text-anchor="middle" font-family="Limelight,serif" font-size="112" letter-spacing="6" fill="url(#ecb-autumn)" stroke="#5A2A08" stroke-width="2">${esc(L.thanksgiving)}</text>
      <use href="#ecb-turkey" transform="translate(205,165) scale(.8)"/><use href="#ecb-turkey" transform="translate(1955,165) scale(-.8,.8)"/>`);
    if (kind === 'christmas') return frame(`<text class="fit" data-max="1340" x="1080" y="196" text-anchor="middle" font-family="Limelight,serif" font-size="124" letter-spacing="8" fill="url(#ecb-xred)" stroke="#F2B640" stroke-width="2.5">${esc(L.christmas)}</text>
      <use href="#ecb-star" transform="translate(240,140) scale(.95)"/><use href="#ecb-presents" transform="translate(1925,140) scale(1.2)"/>`);
    if (kind === 'new_year') return frame(`<text class="fit" data-max="1300" x="1080" y="196" text-anchor="middle" font-family="Limelight,serif" font-size="124" letter-spacing="8" fill="url(#ecb-champ)" stroke="#7A5A10" stroke-width="2">${esc(L.new_year)}</text>
      <use href="#ecb-burst" fill="#FDE68A" stroke="#FDE68A" transform="translate(180,130) scale(.85)"/><use href="#ecb-burst" fill="#7DD3FC" stroke="#7DD3FC" transform="translate(370,110) scale(.5)"/><use href="#ecb-cheers" transform="translate(1960,158) scale(.95)"/><use href="#ecb-burst" fill="#F9A8D4" stroke="#F9A8D4" transform="translate(1780,100) scale(.45)"/>`);
    if (kind === 'valentines') return frame(`<text class="fit" data-max="1340" x="1080" y="194" text-anchor="middle" font-family="Limelight,serif" font-size="112" letter-spacing="6" fill="url(#ecb-pink)" stroke="#FFE4E6" stroke-width="2">${esc(L.valentines)}</text>
      <use href="#ecb-hearts" transform="translate(230,160)"/><use href="#ecb-hearts" transform="translate(1930,160) scale(-1,1)"/>`);
    if (kind === 'july4') return frame(`<text class="fit" data-max="1300" x="1080" y="196" text-anchor="middle" font-family="Limelight,serif" font-size="118" letter-spacing="6" fill="url(#ecb-usa)" stroke="#B91C1C" stroke-width="3">${esc(L.july4)}</text>
      <use href="#ecb-flag" transform="translate(250,158) scale(.82)"/><use href="#ecb-burst" fill="#F8FAFC" stroke="#EF4444" transform="translate(1900,125) scale(.75)"/><use href="#ecb-burst" fill="#93C5FD" stroke="#3B82F6" transform="translate(2040,205) scale(.38)"/><use href="#ecb-burst" fill="#FCA5A5" stroke="#F8FAFC" transform="translate(1740,200) scale(.32)"/>`);
    if (kind === 'halloween') return frame(`<text class="fit" data-max="1340" x="1080" y="196" text-anchor="middle" font-family="Limelight,serif" font-size="120" letter-spacing="8" fill="url(#ecb-autumn)" stroke="#3B0764" stroke-width="3">${esc(L.halloween)}</text>
      <use href="#ecb-pumpkin" transform="translate(220,160) scale(.95)"/><use href="#ecb-moonbats" transform="translate(1950,150)"/>`);
    const label = { available: L.now_available, recent: L.just_added, coming: L.coming_soon, playing: L.now_playing, game: L.game_day }[kind] || '';
    return frame(`<text class="fit" data-max="1120" x="1080" y="196" text-anchor="middle" font-family="Limelight,serif" font-size="122" letter-spacing="8" fill="url(#ecb-gold)" stroke="#5A3A08" stroke-width="2">${esc(label)}</text>${FOOT_WAVES}`);
  };

  const NOTE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/></svg>';
  const BALL = '<svg viewBox="0 0 64 40"><ellipse cx="32" cy="20" rx="30" ry="18" fill="#8B4513" stroke="#5a2c0c" stroke-width="2"/><path d="M20 20h24" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><path d="M25 16v8M30 16v8M35 16v8M40 16v8" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M6 12q6 8 0 16M58 12q-6 8 0 16" stroke="#fff" stroke-width="2" fill="none"/></svg>';
  const HEX = /^#[0-9a-f]{3,8}$/i;
  const tcolor = (c, d) => (HEX.test(String(c || '')) && !/^#(fff|ffffff|000|000000)$/i.test(c) ? c : d);

  const CSS = `
    :host{display:block}
    :host(.pv) .ov{position:relative;inset:auto;z-index:auto;width:100%;max-width:360px;margin:0 auto;aspect-ratio:9/16;container-type:size;border-radius:12px}
    :host(.pv) .fr,:host(.pv) .fr.rot,:host(.pv) .fr.land{position:absolute;inset:0;left:0;width:100%;height:100%;transform:none;--u:1cqw}
    .ov{position:fixed;inset:0;background:#000;z-index:10;overflow:hidden}
    .fr{position:absolute;top:0;left:0;width:100vw;height:100vh;--u:1vw;overflow:hidden;background:#05070d}
    .fr.rot{width:100vh;height:100vw;left:100vw;transform:rotate(90deg);transform-origin:top left;--u:1vh}
    .fr.land{--u:calc(100vh / 177.78)}
    .fr.rot.land{--u:calc(100vw / 177.78)}
    .col{position:relative;height:100%;width:calc(var(--u)*100);max-width:100%;margin:0 auto;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--u)*.6) 0;box-sizing:border-box}
    .bg{position:absolute;inset:-12%;background-size:cover;background-position:center;filter:blur(calc(var(--u)*7)) brightness(.3) saturate(1.25);opacity:0;transition:opacity 1.4s ease}
    .bg.on{opacity:1}
    .hd,.ftw{position:relative;width:100%;aspect-ratio:2160/300;flex:none}
    .hd svg,.hd img,.ft svg,.ft img{position:absolute;inset:0;width:100%;height:100%;display:block}
    .ft{position:absolute;inset:0;opacity:0;transition:opacity 1s ease}
    .ft.on{opacity:1}
    .stage{position:relative;flex:1;width:100%}
    .sc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;transition:opacity .9s ease;pointer-events:none}
    .sc.on{opacity:1}
    .gold{border:calc(var(--u)*.35) solid #C9962E;border-radius:calc(var(--u)*1.6);box-shadow:0 calc(var(--u)*1.5) calc(var(--u)*6) rgba(0,0,0,.75);box-sizing:border-box;background:#0A0F1F}
    .pw{position:absolute;top:calc(var(--u)*.3);bottom:calc(var(--u)*.3);left:0;right:0;overflow:hidden;background:#000}
    .pw img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.4s ease}
    .pw img.on{opacity:1}
    .strip{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(180deg,rgba(10,15,31,.82),rgba(10,15,31,.95));border-top:calc(var(--u)*.3) solid #C9962E;box-shadow:0 calc(var(--u)*-.6) calc(var(--u)*2) rgba(0,0,0,.45)}
    .band{padding:calc(var(--u)*.9) 0 calc(var(--u)*.8);font-family:Oswald,sans-serif;font-weight:500;color:#F2B640;font-size:calc(var(--u)*3.1);letter-spacing:.16em;text-transform:uppercase;text-align:center;opacity:0;transform:translateY(100%);transition:opacity .8s ease,transform .8s ease}
    .band.on{opacity:1;transform:none}
    .empty{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;padding:0 calc(var(--u)*8);font-family:Oswald,sans-serif;color:#bdb5a4;font-size:calc(var(--u)*3.4);letter-spacing:.08em}
    .slides.none .empty{display:flex}
    .mband{padding:calc(var(--u)*1.1) calc(var(--u)*3) calc(var(--u)*1)}
    .mve{font-family:Oswald,sans-serif;font-weight:500;color:#F2B640;font-size:calc(var(--u)*2.9);letter-spacing:.12em;text-transform:uppercase;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:calc(var(--u)*.7)}
    .mve:empty{display:none}
    .prow{display:flex;align-items:center;gap:calc(var(--u)*2);font-family:Oswald,sans-serif;color:#d6cfbf;font-size:calc(var(--u)*2.7)}
    .prow .bar{flex:1}
    .hide{visibility:hidden}
    .pz{position:absolute;left:50%;bottom:calc(var(--u)*4);transform:translateX(-50%);display:none;font-family:Oswald,sans-serif;font-weight:500;letter-spacing:.3em;text-transform:uppercase;color:#0A0F1F;background:#F2B640;padding:calc(var(--u)*.8) calc(var(--u)*3) calc(var(--u)*.8) calc(var(--u)*3.3);border-radius:99px;font-size:calc(var(--u)*3)}
    .mpw .pz{bottom:calc(var(--u)*10)}
    .paused .pz{display:block}.paused img{filter:brightness(.6)}
    .mtt{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;padding:0 calc(var(--u)*7) calc(var(--u)*14);font-family:Anton,Impact,sans-serif;color:#fff;font-size:calc(var(--u)*9);line-height:1.1;letter-spacing:.02em;background:radial-gradient(circle at 50% 40%,#1b2238,#05070d 75%)}
    .mpw.noposter img{visibility:hidden}.mpw.noposter .mtt{display:flex}
    .t{font-family:Anton,Impact,sans-serif;color:#fff;font-size:calc(var(--u)*7.6);line-height:1.12;text-align:center;margin-top:calc(var(--u)*5);padding:0 calc(var(--u)*6);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;letter-spacing:.02em;text-shadow:0 calc(var(--u)*.4) calc(var(--u)*1.5) rgba(0,0,0,.6)}
    .t.long{font-size:calc(var(--u)*6)}
    .ar,.al{font-family:Oswald,sans-serif;text-align:center;max-width:88%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ar{font-weight:500;color:#F2B640;font-size:calc(var(--u)*4.8);margin-top:calc(var(--u)*1.8)}
    .al{color:#bdb5a4;font-size:calc(var(--u)*3.4);margin-top:calc(var(--u)*.8)}
    .ar:empty,.al:empty{display:none}
    .aw{position:relative;width:calc(var(--u)*84);height:calc(var(--u)*84)}
    .aw img{width:100%;height:100%;object-fit:cover;display:block}
    .ph{position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:#C9962E}
    .ph svg{width:40%;height:40%}
    .noart img{visibility:hidden}.noart .ph{display:flex}
    .pr{width:calc(var(--u)*84);margin-top:calc(var(--u)*4)}
    .bar{height:calc(var(--u)*.7);background:rgba(255,255,255,.18);border-radius:99px;overflow:hidden}
    .fill{height:100%;width:0;background:linear-gradient(90deg,#FFE7A3,#F2B640,#B9761A)}
    .tm{display:flex;justify-content:space-between;font-family:Oswald,sans-serif;color:#d6cfbf;font-size:calc(var(--u)*2.6);margin-top:calc(var(--u)*1)}
    .sc.game{justify-content:stretch}
    .gwrap{position:absolute;top:calc(var(--u)*.3);bottom:calc(var(--u)*.3);left:0;right:0;overflow:hidden;background:#05070d;display:flex;flex-direction:column;align-items:stretch;justify-content:space-evenly;padding:calc(var(--u)*2) calc(var(--u)*4);box-sizing:border-box}
    .gbg{position:absolute;inset:0;opacity:.55}
    .gwrap>*:not(.gbg):not(.gflash){position:relative}
    .gstat{align-self:center;display:flex;align-items:center;gap:calc(var(--u)*2);font-family:Oswald,sans-serif;font-weight:500;letter-spacing:.14em;text-transform:uppercase;font-size:calc(var(--u)*3.6);color:#0A0F1F;background:#F2B640;padding:calc(var(--u)*.8) calc(var(--u)*3.4);border-radius:99px;box-shadow:0 calc(var(--u)*.6) calc(var(--u)*2) rgba(0,0,0,.5)}
    .gstat.live:before{content:'';width:calc(var(--u)*1.6);height:calc(var(--u)*1.6);border-radius:50%;background:#DC2626;animation:gblink 1.4s infinite}
    @keyframes gblink{50%{opacity:.25}}
    .gtv{align-self:center;font-family:Oswald,sans-serif;color:#d6cfbf;font-size:calc(var(--u)*2.8);letter-spacing:.1em;text-transform:uppercase;margin-top:calc(var(--u)*-1)}
    .gt{display:grid;grid-template-columns:calc(var(--u)*22) 1fr calc(var(--u)*7) auto;align-items:center;column-gap:calc(var(--u)*2.5);padding:calc(var(--u)*2.2) calc(var(--u)*3);border-radius:calc(var(--u)*2.4);background:rgba(10,15,31,.7);background:linear-gradient(90deg,color-mix(in srgb,var(--tc) 55%,transparent),rgba(10,15,31,.7) 70%);border-left:calc(var(--u)*1.2) solid var(--tc);box-shadow:0 calc(var(--u)*1) calc(var(--u)*4) rgba(0,0,0,.5)}
    .gl img{width:100%;aspect-ratio:1;object-fit:contain;display:block;filter:drop-shadow(0 calc(var(--u)*.5) calc(var(--u)*1) rgba(0,0,0,.6))}
    .gn{min-width:0}
    .gname{font-family:Anton,Impact,sans-serif;color:#fff;font-size:calc(var(--u)*6.4);line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.02em}
    .grank{color:#F2B640;font-size:.62em;margin-right:.25em;vertical-align:.18em}
    .gsub{font-family:Oswald,sans-serif;color:#d6cfbf;font-size:calc(var(--u)*3);margin-top:calc(var(--u)*.6)}
    .gto{display:flex;gap:calc(var(--u)*1);margin-top:calc(var(--u)*1.2)}
    .gto i{width:calc(var(--u)*3.2);height:calc(var(--u)*.8);border-radius:99px;background:#F2B640}
    .gto i.u{background:rgba(255,255,255,.2)}
    .gpos svg{width:100%;display:block}
    .gs{font-family:Anton,Impact,sans-serif;color:#fff;font-size:calc(var(--u)*17);line-height:1;min-width:calc(var(--u)*16);text-align:right;text-shadow:0 calc(var(--u)*.5) calc(var(--u)*2) rgba(0,0,0,.6)}
    .gs.lead{color:#F2B640}
    .gdd{align-self:center;text-align:center;font-family:Oswald,sans-serif;font-weight:500;color:#F2B640;font-size:calc(var(--u)*4.4);letter-spacing:.08em;text-transform:uppercase}
    .gdd:empty,.glp:empty{display:none}
    .glp{font-family:Oswald,sans-serif;color:#e8e2d4;font-size:calc(var(--u)*3.2);line-height:1.35;text-align:center;padding:calc(var(--u)*1.8) calc(var(--u)*3);background:rgba(10,15,31,.7);border-top:calc(var(--u)*.3) solid #C9962E;border-bottom:calc(var(--u)*.3) solid #C9962E;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .gwp .gwl{display:flex;justify-content:space-between;font-family:Oswald,sans-serif;color:#d6cfbf;font-size:calc(var(--u)*2.8);letter-spacing:.06em;margin-bottom:calc(var(--u)*.8)}
    .gwp .gwl b{color:#fff;font-weight:500}
    .gwb{display:flex;height:calc(var(--u)*1.4);border-radius:99px;overflow:hidden;background:rgba(255,255,255,.15)}
    .gwb div{height:100%;transition:width 1.2s ease}
    .gwp.hide{display:none}
    .gflash{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:calc(var(--u)*3);background:radial-gradient(circle at 50% 45%,var(--fc) 0%,rgba(5,7,13,.92) 72%);z-index:3}
    .gflash.on{display:flex;animation:gfl 7s ease forwards}
    .gflash img{width:calc(var(--u)*44);aspect-ratio:1;object-fit:contain;animation:gpop 1.2s ease infinite alternate}
    .gflash div{font-family:Anton,Impact,sans-serif;color:#fff;font-size:calc(var(--u)*12);letter-spacing:.04em;text-transform:uppercase;-webkit-text-stroke:calc(var(--u)*.25) #F2B640;text-shadow:0 0 calc(var(--u)*4) var(--fc);text-align:center;line-height:1}
    @keyframes gfl{0%{opacity:0;transform:scale(.8)}8%{opacity:1;transform:scale(1.04)}14%{transform:scale(1)}88%{opacity:1}100%{opacity:0}}
    @keyframes gpop{to{transform:scale(1.08)}}
  `;

  class EasyCinemaBoard extends HTMLElement {
    static getConfigElement() { return document.createElement('easy-cinema-board-editor'); }

    /* Starting config when added from the card picker: the feed sensor plus the first
     * Plex player and the first Music Assistant player found (if any). */
    static getStubConfig(hass) {
      const st = (hass && hass.states) || {}, ents = (hass && hass.entities) || {};
      const mps = Object.keys(st).filter((k) => k.startsWith('media_player.'));
      const live = (k) => st[k].state !== 'unavailable';
      const plex = mps.filter((k) => ents[k] && ents[k].platform === 'plex');
      const ma = mps.filter((k) => st[k].attributes.mass_player_type);
      const cfg = { theater_name: 'Home Cinema' };
      const mv = plex.find(live) || plex[0], mu = ma.find(live) || ma[0];
      if (mv) cfg.movie_entity = mv;
      if (mu) cfg.music_entity = mu;
      return cfg;
    }

    /* HA sets preview = true in the card editor and card picker. There the board is drawn
     * as a small portrait thumbnail inside the dialog instead of covering the whole screen. */
    set preview(v) { this._preview = !!v; this._applySmall(); }
    get preview() { return !!this._preview; }

    /* While the dashboard is in edit mode the board also shrinks to the small preview,
     * so the edit buttons aren't hidden behind the full-screen board. */
    _editCheck() {
      let ed = false;
      try {
        ed = new URLSearchParams(window.location.search).get('edit') === '1';
        if (!ed) {
          const main = document.querySelector('home-assistant')?.shadowRoot?.querySelector('home-assistant-main')?.shadowRoot;
          const root = main?.querySelector('ha-panel-lovelace')?.shadowRoot?.querySelector('hui-root');
          ed = !!(root && root.lovelace && root.lovelace.editMode);
        }
      } catch (e) { ed = false; }
      if (ed !== !!this._editing) { this._editing = ed; this._applySmall(); }
    }

    _applySmall() {
      this.classList.toggle('pv', !!(this._preview || this._editing));
      if (this._e) this._sizeCheck();
    }

    setConfig(c) {
      if (!c) throw new Error('Invalid configuration');
      const cfg = Object.assign({
        feed: 'sensor.cinema_board_feed', theater_name: 'Home Cinema', slide_seconds: 20, music_grace_seconds: 30,
        rotate: false, holidays: true, show_recent: true, show_coming: true, load_fonts: true,
        header_image: null, footer_images: {}, holiday_options: {},
        game_watch_entity: null, game_final_minutes: 10, game_demo: false, game_flash: true,
        tmdb_api_key: null, min_poster_width: 600,
      }, c);
      cfg.labels = Object.assign({}, DEFAULT_LABELS, c.labels || {});
      cfg.movies = list(c.movie_entity);
      cfg.musics = list(c.music_entity);
      cfg.games = list(c.games);
      this._c = cfg;
      this._mode = null; this._list = []; this._i = -1; this._musicSeen = 0; this._fails = 0; this._cur = null;
      this._ftKey = null; this._bgUrl = undefined; this._gkey = null; this._gprev = {};
      if (this._built) { this._built = false; this.shadowRoot.innerHTML = ''; if (this._h) { this._build(); this._update(); } }
    }

    set hass(h) {
      this._h = h;
      this._editCheck();
      if (!this._built) this._build();
      this._update();
    }

    _loadFonts() {
      if (!this._c.load_fonts || document.getElementById('ecb-fonts')) return;
      const l = document.createElement('link');
      l.id = 'ecb-fonts'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Anton&family=Limelight&family=Oswald:wght@400;500&display=swap';
      document.head.appendChild(l);
    }

    _build() {
      this._loadFonts();
      const c = this._c, L = c.labels;
      const r = this.shadowRoot || this.attachShadow({ mode: 'open' });
      const [top, main] = splitName(c.theater_name);
      const header = c.header_image ? `<img src="${esc(c.header_image)}" alt="">` : headerSvg(top, main);
      r.innerHTML = `<style>${CSS}</style>${DEFS}
      <div class="ov"><div class="fr${c.rotate ? ' rot' : ''}">
        <div class="bg"></div><div class="bg"></div>
        <div class="col">
          <div class="hd">${header}</div>
          <div class="stage">
            <div class="sc slides"><div class="pw"><img alt=""><img alt=""><div class="strip band"></div></div><div class="empty">${esc(L.waiting)}<br>(${esc(c.feed)})</div></div>
            <div class="sc movie"><div class="pw mpw"><img alt="" class="on"><div class="mtt"></div><div class="pz">${esc(L.paused)}</div><div class="strip mband"><div class="mve"></div><div class="prow mpr"><span></span><div class="bar"><div class="fill"></div></div><span></span></div></div></div></div>
            <div class="sc game"><div class="gwrap"><div class="gbg"></div><div class="gstat"></div><div class="gtv"></div><div class="gt gaway"></div><div class="gdd"></div><div class="gt ghome"></div><div class="glp"></div><div class="gwp"></div><div class="gflash"><img alt=""><div></div></div></div></div>
            <div class="sc music"><div class="aw gold"><img alt=""><div class="ph">${NOTE}</div><div class="pz">${esc(L.paused)}</div></div><div class="t mut"></div><div class="ar"></div><div class="al mua"></div><div class="pr upr"><div class="bar"><div class="fill"></div></div><div class="tm"><span></span><span></span></div></div></div>
          </div>
          <div class="ftw"><div class="ft"></div><div class="ft"></div></div>
        </div>
      </div></div>`;
      const q = (s) => r.querySelector(s), qa = (s) => r.querySelectorAll(s);
      this._e = {
        fr: q('.fr'), hd: q('.hd'), bgs: qa('.bg'), fts: qa('.ft'),
        sSlides: q('.slides'), sMovie: q('.movie'), sMusic: q('.music'),
        pimgs: qa('.slides .pw img'), band: q('.band'),
        mwrap: q('.mpw'), mimg: q('.mpw img'), mtt: q('.mtt'), me: q('.mve'), mpr: q('.mpr'),
        awrap: q('.aw'), aimg: q('.aw img'), ut: q('.mut'), ua: q('.ar'), ual: q('.mua'), upr: q('.upr'),
        sGame: q('.game'), gbg: q('.gbg'), gstat: q('.gstat'), gtv: q('.gtv'), gaway: q('.gaway'), ghome: q('.ghome'),
        gdd: q('.gdd'), glp: q('.glp'), gwp: q('.gwp'), gflash: q('.gflash'),
      };
      this._e.aimg.addEventListener('error', () => this._e.awrap.classList.add('noart'));
      this._e.mimg.addEventListener('error', () => this._e.mwrap.classList.add('noposter'));
      this._bgi = 0; this._fti = 0; this._pi = 0;
      this._built = true;
      this._sizeCheck();
      this._fit(this._e.hd);
      if (document.fonts) {
        document.fonts.ready.then(() => { this._fit(this._e.hd); this._e.fts.forEach((f) => this._fit(f)); });
        if (!this._fontHook) { this._fontHook = () => { if (this._e) { this._fit(this._e.hd); this._e.fts.forEach((f) => this._fit(f)); } }; document.fonts.addEventListener('loadingdone', this._fontHook); }
      }
    }

    // letterbox the 9:16 column on screens that are wider than portrait
    _sizeCheck() {
      if (this._preview || this._editing) { this._e.fr.classList.remove('land'); return; }
      const w = window.innerWidth, h = window.innerHeight;
      const pw = this._c.rotate ? h : w, ph = this._c.rotate ? w : h;
      this._e.fr.classList.toggle('land', pw / ph > 9 / 16);
    }

    // shrink marquee text that is too wide and place the header waves beside the main line
    _fit(root) {
      if (!root) return;
      root.querySelectorAll('text.fit').forEach((t) => {
        t.removeAttribute('textLength'); t.removeAttribute('lengthAdjust');
        let w = 0; try { w = t.getComputedTextLength(); } catch (e) { w = 0; }
        const max = Number(t.dataset.max) || 1500;
        if (w > max) { t.setAttribute('textLength', String(max)); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); w = max; }
        if (t.classList.contains('hmain') && w > 0) {
          const svg = t.ownerSVGElement, wl = svg.querySelector('.wl'), wr = svg.querySelector('.wr');
          const y = t.getAttribute('y') === '232' ? 190 : 160;
          if (wl) wl.setAttribute('transform', `translate(${1080 - w / 2 - 20},${y})`);
          if (wr) wr.setAttribute('transform', `translate(${1080 + w / 2 + 20},${y}) scale(-1,1)`);
        }
      });
    }

    _st(id) { return id && this._h ? this._h.states[id] : undefined; }

    _active(ids, states) {
      for (const st of states) for (const id of ids) { const s = this._st(id); if (s && s.state === st) return id; }
      return null;
    }

    _isLibrary(id) {
      const e = this._h && this._h.entities && this._h.entities[id];
      return !!(e && LIBRARY.includes(e.platform));
    }

    /* Library players (Plex, Jellyfin, Emby, Kodi) show whenever they play, as before.
     * Streaming players only count while they report a video title, so a TV sitting on
     * its home screen, an app with no details, or music doesn't take over the board. */
    _movieOk(id) {
      const s = this._st(id); if (!s) return false;
      if (this._isLibrary(id)) return true;
      const a = s.attributes || {};
      if (a.mass_player_type || NOT_VIDEO.includes(String(a.media_content_type || '').toLowerCase())) return false;
      return !!(a.media_title || a.media_series_title);
    }

    _activeMovie() {
      for (const st of ['playing', 'paused']) for (const id of this._c.movies) { const s = this._st(id); if (s && s.state === st && this._movieOk(id)) return id; }
      return null;
    }

    _decide() {
      const mv = this._activeMovie();
      // Game Day beats a streaming player (the game is usually what it's showing); Plex & co. still win
      if (mv && this._isLibrary(mv)) { this._movieId = mv; return 'movie'; }
      const g0 = this._gameActive();
      if (g0) { this._gameId = g0; return 'game'; }
      if (mv) { this._movieId = mv; return 'movie'; }
      const mu = this._active(this._c.musics, ['playing', 'paused']);
      if (mu) { this._musicId = mu; this._musicSeen = Date.now(); return 'music'; }
      if (this._musicSeen && Date.now() - this._musicSeen < this._c.music_grace_seconds * 1000) return 'music';
      const g = this._gameActive();
      if (g) { this._gameId = g; return 'game'; }
      return 'slides';
    }

    // ---------- game day ----------
    _gameActive() {
      const c = this._c;
      if (!c.games.length) return null;
      if (c.game_demo) { const d = c.games.find((id) => this._st(id)); if (d) return d; }
      const w = c.game_watch_entity ? this._st(c.game_watch_entity) : null;
      if (c.game_watch_entity && !(w && (w.state === 'playing' || w.state === 'paused'))) return null;
      /* When the TV reports a video title (a streaming app), only take over if the title names
       * one of the teams, e.g. "Big 12 Championship: Texas Tech vs. Utah". Something else playing
       * gets the normal Now Playing screen. No title: the game is assumed, as before. */
      const wa = (w && w.attributes) || {};
      const wt = w && !this._isLibrary(c.game_watch_entity) && !wa.mass_player_type && !NOT_VIDEO.includes(String(wa.media_content_type || '').toLowerCase())
        ? ' ' + [wa.media_title, wa.media_series_title].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ' : '';
      const fits = (s) => {
        if (!wt.trim()) return true;
        const a = s.attributes || {};
        return [a.team_long_name, a.team_name, a.opponent_long_name, a.opponent_name, a.team_abbr, a.opponent_abbr]
          .some((n) => { n = String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return n.length > 1 && wt.includes(' ' + n + ' '); });
      };
      for (const id of c.games) { const s = this._st(id); if (s && s.state === 'IN' && fits(s)) return id; }
      const fin = Math.max(0, Number(c.game_final_minutes) || 0) * 60000;
      for (const id of c.games) {
        const s = this._st(id);
        if (s && s.state === 'POST' && fin && Date.now() - Date.parse(s.last_changed) < fin && fits(s)) return id;
      }
      return null;
    }

    _watchScores() {
      // remember scores for every game sensor so a score is noticed even if the board switches in late
      for (const id of this._c.games) {
        const s = this._st(id); if (!s) continue;
        const a = s.attributes || {}, t = Number(a.team_score) || 0, o = Number(a.opponent_score) || 0;
        const p = this._gprev[id];
        if (p && s.state === 'IN' && this._c.game_flash && this._mode === 'game' && this._gameId === id) {
          if (t > p.t) this._flash(a, true, t - p.t);
          else if (o > p.o) this._flash(a, false, o - p.o);
        }
        this._gprev[id] = { t, o };
      }
    }

    _flash(a, mine, pts) {
      const L = this._c.labels, sport = String(a.sport || '').toLowerCase();
      let txt = L.score;
      if (sport === 'football') txt = pts >= 6 ? L.touchdown : pts === 3 ? L.field_goal : pts === 2 ? L.safety : L.extra_point;
      else if (sport === 'soccer' || sport === 'hockey') txt = L.goal;
      else if (sport === 'basketball') return;
      const f = this._e.gflash;
      f.style.setProperty('--fc', tcolor((mine ? a.team_colors : a.opponent_colors || [])[0], '#C9962E'));
      f.querySelector('img').src = (mine ? a.team_logo : a.opponent_logo) || '';
      f.querySelector('div').textContent = txt;
      f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
      clearTimeout(this._ftimer); this._ftimer = setTimeout(() => f.classList.remove('on'), 7200);
    }

    _teamRow(t, poss, live) {
      const to = Number(t.tos);
      const dots = live && Number.isFinite(to) && t.tos != null ? `<div class="gto">${[0, 1, 2].map((i) => `<i class="${i < to ? '' : 'u'}"></i>`).join('')}</div>` : '';
      return `<div class="gl">${t.logo ? `<img src="${esc(t.logo)}" alt="">` : ''}</div>
        <div class="gn"><div class="gname">${t.rank ? `<span class="grank">#${esc(t.rank)}</span>` : ''}${esc(t.name)}</div><div class="gsub">${esc(t.rec || '')}</div>${dots}</div>
        <div class="gpos">${poss ? BALL : ''}</div>
        <div class="gs${t.lead ? ' lead' : ''}">${esc(t.score)}</div>`;
    }

    _renderGame() {
      const s = this._st(this._gameId), e = this._e, L = this._c.labels;
      if (!s) return;
      const a = s.attributes || {};
      const key = JSON.stringify([s.state, a.team_score, a.opponent_score, a.clock, a.quarter, a.possession, a.down_distance_text, a.last_play, a.team_win_probability, a.team_timeouts, a.opponent_timeouts, a.team_logo]);
      if (key === this._gkey) return;
      this._gkey = key;
      const ts = Number(a.team_score) || 0, os = Number(a.opponent_score) || 0;
      const mk = (p, lead) => ({ name: a[p + '_name'] || a[p + '_abbr'] || '', rank: a[p + '_rank'], rec: a[p + '_record'], logo: a[p + '_logo'], score: a[p + '_score'] == null ? '0' : a[p + '_score'], tos: a[p + '_timeouts'], id: a[p + '_id'], color: tcolor((a[p + '_colors'] || [])[0], p === 'team' ? '#C9962E' : '#38BDF8'), wp: a[p + '_win_probability'], lead });
      const team = mk('team', ts > os), opp = mk('opponent', os > ts);
      const teamHome = a.team_homeaway === 'home';
      const away = teamHome ? opp : team, home = teamHome ? team : opp;
      const poss = a.possession != null ? String(a.possession) : '';
      e.gaway.style.setProperty('--tc', away.color); e.ghome.style.setProperty('--tc', home.color);
      const live = s.state === 'IN';
      e.gaway.innerHTML = this._teamRow(away, live && poss && poss === String(away.id), live);
      e.ghome.innerHTML = this._teamRow(home, live && poss && poss === String(home.id), live);
      e.gbg.style.background = `linear-gradient(170deg, ${away.color} 0%, transparent 42%, transparent 58%, ${home.color} 100%)`;
      e.gstat.textContent = s.state === 'POST' ? L.final : (a.clock || '');
      e.gstat.classList.toggle('live', live);
      e.gtv.textContent = [a.tv_network, a.venue].filter(Boolean).join(' \u00b7 ');
      e.gdd.textContent = live ? (a.down_distance_text || '') : '';
      e.glp.textContent = a.last_play || '';
      const wpA = Number(away.wp), wpH = Number(home.wp);
      if (Number.isFinite(wpA) && Number.isFinite(wpH) && away.wp != null && home.wp != null && s.state !== 'POST') {
        const pa = Math.round(wpA * 100), ph = 100 - pa;
        e.gwp.classList.remove('hide');
        e.gwp.innerHTML = `<div class="gwl"><span><b>${esc(away.name)}</b> ${pa}%</span><span>${esc(L.win_probability)}</span><span>${ph}% <b>${esc(home.name)}</b></span></div><div class="gwb"><div style="width:${pa}%;background:${away.color}"></div><div style="width:${ph}%;background:${home.color}"></div></div>`;
      } else { e.gwp.classList.add('hide'); e.gwp.innerHTML = ''; }
    }

    _update() {
      if (!this._e) return;
      const mode = this._decide();
      if (mode !== this._mode) this._setMode(mode);
      if (mode === 'movie') this._renderMovie();
      if (mode === 'music') this._renderMusic();
      if (mode === 'game') this._renderGame();
      this._watchScores();
      if (mode === 'slides' && !this._cur && !this._timer) this._next();
      this._tick();
    }

    _setMode(mode) {
      const e = this._e, prev = this._mode;
      this._mode = mode;
      e.sSlides.classList.toggle('on', mode === 'slides');
      e.sMovie.classList.toggle('on', mode === 'movie');
      e.sMusic.classList.toggle('on', mode === 'music');
      e.sGame.classList.toggle('on', mode === 'game');
      clearTimeout(this._timer); this._timer = null;
      if (mode === 'slides') {
        if (prev === null || !this._cur) this._next(); else { this._chrome(); this._schedule(); }
      } else if (mode === 'game') {
        this._gkey = null;
        this._bg('');
        this._footer('game');
      } else {
        this._mkey = null; this._ukey = null;
        this._footer('playing');
      }
    }

    // ---------- slideshow ----------
    _feed() {
      const f = this._st(this._c.feed);
      const a = (f && f.attributes) || {};
      this._srv = a.server || this._srv || '';
      return {
        avail: Array.isArray(a.available) ? a.available : [],
        recent: this._c.show_recent && Array.isArray(a.recent) ? a.recent : [],
        coming: this._c.show_coming && Array.isArray(a.coming) ? a.coming : [],
      };
    }

    _buildList() {
      const f = this._feed();
      const A = shuffle(f.avail).map((x) => Object.assign({ k: 'available' }, x));
      const R = shuffle(f.recent).map((x) => Object.assign({ k: 'recent' }, x));
      const C = shuffle(f.coming).map((x) => Object.assign({ k: 'coming' }, x));
      const out = []; let ri = 0, ci = 0;
      for (let i = 0; i < A.length; i++) {
        out.push(A[i]);
        if (i % 3 === 1 && R.length) out.push(R[ri++ % R.length]);
        if (i % 3 === 2 && C.length) out.push(C[ci++ % C.length]);
      }
      // small libraries: make sure Just Added and Coming Soon still get a turn
      if (R.length && ri === 0) R.forEach((x) => out.push(x));
      if (C.length && ci === 0) C.forEach((x) => out.push(x));
      this._list = out.filter((x) => x && (x.p || x.r)); this._i = -1;
    }

    _next() {
      clearTimeout(this._timer); this._timer = null;
      if (this._mode !== 'slides') return;
      this._i++;
      if (this._i >= this._list.length) this._buildList(), this._i = 0;
      const it = this._list[this._i];
      this._e.sSlides.classList.toggle('none', !it && !this._cur);
      if (!it) { if (!this._cur) this._footer(this._availKind()); this._timer = setTimeout(() => this._next(), 10000); return; }
      this._tryPoster(it, -1);
    }

    /* Load a slide's poster, trying each source in turn until one works:
     *   -1 the source that worked for this movie last time (remembered per movie)
     *    0 the feed's own link (p): a poster saved on the Home Assistant server by the feed,
     *      or a public TMDB link (Radarr / Coming Soon)
     *    1 Home Assistant's Plex image relay (Plex items, by Plex id)
     *    2 TMDB, looked up by title and year (only when a tmdb_api_key is set)
     * A poster narrower than min_poster_width counts as low resolution: the board keeps it in
     * reserve and tries the next source, and shows the sharpest one it found if nothing better
     * turns up. A movie with no working poster at all is skipped. */
    _tryPoster(it, step, tried, spare) {
      tried = tried || {};
      const key = it.r ? 'r:' + it.r : 't:' + norm(it.t || '') + ':' + (it.y || '');
      this._good = this._good || {};
      const use = (u) => { this._fails = 0; this._good[key] = u; it.u = u; if (this._mode === 'slides') this._show(it); };
      if (step > 2) {
        if (spare) { use(spare.u); return; }
        this._fails++; this._timer = setTimeout(() => this._next(), this._fails > 5 ? 10000 : 300); return;
      }
      const src = step < 0 ? Promise.resolve(this._good[key] || '') : this._posterFrom(it, step);
      src.then((u) => {
        if (!u || tried[u]) { this._tryPoster(it, step + 1, tried, spare); return; }
        tried[u] = 1;
        const pre = new Image();
        pre.onload = () => {
          const min = Number(this._c.min_poster_width) || 0, w = pre.naturalWidth || 0;
          // the remembered choice was already the best available, so it isn't checked again
          if (step < 0 || !min || !w || w >= min) { use(u); return; }
          if (step === 0) console.info('Easy Cinema Board: low-resolution poster (' + w + ' px wide) for ' + (it.t || it.r) + (it.y ? ' (' + it.y + ')' : '') + ', looking for a sharper one');
          if (!spare || w > spare.w) spare = { u, w };
          this._tryPoster(it, step + 1, tried, spare);
        };
        pre.onerror = () => {
          if (this._good[key] === u) delete this._good[key];
          if (step === 1) this._unsign(it);
          this._tryPoster(it, step + 1, tried, spare);
        };
        pre.src = u;
      });
    }

    _posterFrom(it, step) {
      if (step === 0) return Promise.resolve(tmdbFull(it.p));
      if (step === 1) return this._plexPoster(it);
      if (step === 2) return this._tmdbMovie(it);
      return Promise.resolve('');
    }

    /* Plex poster through Home Assistant's Plex image relay, with a signed link, so the Plex token
     * never leaves Home Assistant. The relay only knows posters Home Assistant has seen since its
     * last restart, which is why the Plex feed now saves posters itself (p); this is the backup. */
    _plexPath(it) {
      return '/api/plex_image_proxy/' + encodeURIComponent(this._srv) + '/' + encodeURIComponent(it.r);
    }

    _unsign(it) {
      if (it.r && this._sig) delete this._sig[this._plexPath(it)];
    }

    _plexPoster(it) {
      if (!it.r || !this._srv || !this._h || !this._h.callWS) return Promise.resolve('');
      const path = this._plexPath(it);
      this._sig = this._sig || {};
      const c = this._sig[path];
      if (c && c.until > Date.now()) return Promise.resolve(c.url);
      return this._h.callWS({ type: 'auth/sign_path', path, expires: 86400 })
        .then((r) => { this._sig[path] = { url: r.path, until: Date.now() + 20 * 3600 * 1000 }; return r.path; })
        .catch(() => '');
    }

    _show(it) {
      const e = this._e;
      this._cur = it;
      e.sSlides.classList.remove('none');
      const n = 1 - this._pi;
      e.pimgs[n].src = it.u || it.p;
      e.pimgs[n].classList.add('on');
      e.pimgs[this._pi].classList.remove('on');
      this._pi = n;
      this._chrome();
      this._schedule();
    }

    _comingCaption(it) {
      const t = ymd(new Date()), L = this._c.labels;
      if (it.c && it.c >= t) return L.in_theaters + ' · ' + fdate(it.c);
      if (it.d && it.d >= t) return L.on_digital + ' · ' + fdate(it.d);
      if (it.h && it.h >= t) return L.on_disc + ' · ' + fdate(it.h);
      return L.coming_soon;
    }

    _availKind() { return (this._c.holidays && holiday(this._c.holiday_options)) || 'available'; }

    _chrome() {
      const it = this._cur; if (!it) return;
      const e = this._e;
      if (it.k === 'coming') { e.band.textContent = this._comingCaption(it); e.band.classList.add('on'); } else e.band.classList.remove('on');
      this._bg(it.u || it.p);
      this._footer(it.k === 'available' ? this._availKind() : it.k);
    }

    _schedule() { clearTimeout(this._timer); this._timer = setTimeout(() => this._next(), Math.max(3, Number(this._c.slide_seconds) || 20) * 1000); }

    // ---------- shared chrome ----------
    _bg(url) {
      if (url === this._bgUrl) return;
      this._bgUrl = url;
      const n = 1 - this._bgi, b = this._e.bgs;
      b[n].style.backgroundImage = url ? `url("${String(url).replace(/"/g, '%22')}")` : 'none';
      b[n].classList.add('on'); b[this._bgi].classList.remove('on');
      this._bgi = n;
    }

    _footer(kind) {
      if (kind === this._ftKey) return;
      this._ftKey = kind;
      const n = 1 - this._fti, f = this._e.fts;
      const img = (this._c.footer_images || {})[kind];
      f[n].innerHTML = img ? `<img src="${esc(img)}" alt="">` : footerSvg(kind, this._c.labels);
      this._fit(f[n]);
      f[n].classList.add('on'); f[this._fti].classList.remove('on');
      this._fti = n;
    }

    // ---------- movie / TV ----------
    _renderMovie() {
      const s = this._st(this._movieId), a = (s && s.attributes) || {}, e = this._e;
      if (!s) return;
      const key = [this._movieId, s.state, a.media_title, a.media_series_title, a.entity_picture].join('|');
      if (key === this._mkey) return;
      const lib = this._isLibrary(this._movieId), ep = a.media_series_title;
      // a streaming title already looked up: only the play/pause state changed
      const sameTitle = !lib && this._c.tmdb_api_key && this._mkey && this._mkey.split('|').filter((x, i) => i === 0 || i === 2 || i === 3).join('|') === [this._movieId, a.media_title, a.media_series_title].join('|');
      this._mkey = key;
      const app = lib ? '' : (a.app_name && !/^[a-z0-9_]+(\.[a-z0-9_]+)+$/i.test(a.app_name) ? a.app_name : '');
      e.me.textContent = ep ? [a.media_season != null ? 'S' + a.media_season : '', a.media_episode != null ? 'E' + a.media_episode : '', a.media_title || ''].filter(Boolean).join(' · ') : app;
      e.mtt.textContent = ep || a.media_title || '';
      e.mwrap.classList.toggle('paused', s.state === 'paused');
      if (sameTitle) return;
      // Library players send a real poster. Streaming apps usually send a wide thumbnail or none,
      // so their poster comes from TMDB by title (when a TMDB key is set).
      const own = a.entity_picture || '';
      const usePic = (u) => {
        e.mwrap.classList.toggle('noposter', !u);
        if (u && e.mimg.getAttribute('src') !== u) e.mimg.src = u;
        if (!u) e.mimg.removeAttribute('src');
        this._bg(u || '');
      };
      const want = this._mkey;
      if (lib && own) {
        // A library poster narrower than min_poster_width is swapped for TMDB's copy when it's sharper.
        const min = Number(this._c.min_poster_width) || 0;
        if (!min || !this._c.tmdb_api_key) { usePic(own); return; }
        const pre = new Image();
        pre.onerror = () => { if (this._mkey === want) usePic(own); };
        pre.onload = () => {
          const w = pre.naturalWidth || 0;
          if (this._mkey !== want) return;
          if (!w || w >= min) { usePic(own); return; }
          console.info('Easy Cinema Board: low-resolution Now Playing poster (' + w + ' px wide) for ' + (a.media_series_title || a.media_title || '') + ', looking for a sharper one');
          usePic(own);
          this._tmdb(a).then((u) => {
            if (!u || this._mkey !== want) return;
            const t = new Image();
            t.onload = () => { if (this._mkey === want && (t.naturalWidth || 0) > w) usePic(u); };
            t.src = u;
          });
        };
        pre.src = own;
        return;
      }
      if (!this._c.tmdb_api_key) { usePic(own); return; }
      // a game, a sports show, the news or a channel name: no poster lookup, show the title card
      if (genericLive(a.media_series_title) || genericLive(a.media_title)) { usePic(''); return; }
      this._tmdb(a).then((u) => { if (this._mkey === want) usePic(u || own); });
    }

    // ---------- TMDB poster lookup (slideshow fallback) ----------
    /* A library movie whose poster won't load: look it up on TMDB by title and year. */
    _tmdbMovie(it) {
      const t = String(it.t || '').trim(), y = String(it.y || '').trim();
      if (!this._c.tmdb_api_key || !t) return Promise.resolve('');
      const ck = 'movie:' + norm(t) + ':' + y;
      this._tm = this._tm || (() => { try { return JSON.parse(localStorage.getItem('ecb-tmdb') || '{}'); } catch (e) { return {}; } })();
      if (ck in this._tm) return Promise.resolve(tmdbFull(this._tm[ck]));
      const key = String(this._c.tmdb_api_key).trim();
      const bearer = key.length > 40;
      const url = 'https://api.themoviedb.org/3/search/movie?include_adult=false&query=' + encodeURIComponent(t) + (y ? '&year=' + encodeURIComponent(y) : '') + (bearer ? '' : '&api_key=' + encodeURIComponent(key));
      return fetch(url, bearer ? { headers: { Authorization: 'Bearer ' + key } } : undefined)
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((j) => {
          const res = (j.results || []).filter((x) => x.poster_path);
          const exact = res.filter((x) => norm(x.title) === norm(t) || norm(x.original_title) === norm(t));
          const pick = exact[0] || res[0];
          const u = pick ? TMDB_IMG + pick.poster_path : '';
          this._tm[ck] = u;
          try { const keys = Object.keys(this._tm); if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((k) => delete this._tm[k]); localStorage.setItem('ecb-tmdb', JSON.stringify(this._tm)); } catch (e) { /* ignore */ }
          return u;
        })
        .catch((err) => { console.warn('Easy Cinema Board: TMDB lookup failed', err); return ''; });
    }

    // ---------- TMDB poster lookup (streaming players) ----------
    _tmdbQuery(a) {
      const series = a.media_series_title;
      let t = String(series || a.media_title || '').trim(), year = '';
      const m = t.match(/\((\d{4})\)\s*$/); if (m) { year = m[1]; t = t.slice(0, m.index).trim(); }
      t = t.replace(/\s*\[[^\]]*\]\s*/g, ' ').replace(/\s+/g, ' ').trim();
      return { t, year, tv: !!(series || a.media_season != null || a.media_episode != null) };
    }

    _tmdb(a) {
      const q = this._tmdbQuery(a);
      if (!q.t) return Promise.resolve('');
      const ck = (q.tv ? 'tv:' : 'any:') + norm(q.t) + ':' + q.year;
      this._tm = this._tm || (() => { try { return JSON.parse(localStorage.getItem('ecb-tmdb') || '{}'); } catch (e) { return {}; } })();
      if (ck in this._tm) return Promise.resolve(tmdbFull(this._tm[ck]));
      const key = String(this._c.tmdb_api_key).trim();
      const bearer = key.length > 40; // a TMDB "read access token" instead of the short API key
      const url = 'https://api.themoviedb.org/3/search/' + (q.tv ? 'tv' : 'multi') + '?include_adult=false&query=' + encodeURIComponent(q.t) + (bearer ? '' : '&api_key=' + encodeURIComponent(key));
      return fetch(url, bearer ? { headers: { Authorization: 'Bearer ' + key } } : undefined)
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((j) => {
          const res = (j.results || []).filter((x) => x.poster_path && (q.tv || x.media_type === 'movie' || x.media_type === 'tv'));
          const year = (x) => String(x.release_date || x.first_air_date || '').slice(0, 4);
          const exact = res.filter((x) => norm(x.title || x.name) === norm(q.t) || norm(x.original_title || x.original_name) === norm(q.t));
          const pick = (q.year && exact.find((x) => year(x) === q.year)) || exact[0] || res[0];
          const u = pick ? TMDB_IMG + pick.poster_path : '';
          this._tm[ck] = u;
          try { const keys = Object.keys(this._tm); if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((k) => delete this._tm[k]); localStorage.setItem('ecb-tmdb', JSON.stringify(this._tm)); } catch (e) { /* ignore */ }
          return u;
        })
        .catch((err) => { console.warn('Easy Cinema Board: TMDB lookup failed', err); return ''; });
    }

    // ---------- music ----------
    _renderMusic() {
      const s = this._st(this._musicId), a = (s && s.attributes) || {}, e = this._e;
      const key = [s && s.state, a.media_title, a.media_artist, a.media_album_name, a.entity_picture].join('|');
      if (key === this._ukey) return;
      this._ukey = key;
      const title = a.media_title || this._c.labels.music;
      e.ut.textContent = title;
      e.ut.classList.toggle('long', title.length > 32);
      e.ua.textContent = a.media_artist || '';
      e.ual.textContent = a.media_album_name || '';
      const own = a.entity_picture || '';
      const pic = this._artFor(own, a.media_title, a.media_artist);
      if (pic) { e.awrap.classList.remove('noart'); if (e.aimg.getAttribute('src') !== pic) e.aimg.src = pic; }
      else { e.awrap.classList.add('noart'); e.aimg.removeAttribute('src'); }
      e.awrap.classList.toggle('paused', !s || s.state !== 'playing');
      this._bg(pic);
    }

    /* The sharper copy of this song's art if one was found; otherwise the original (and start a check). */
    _artFor(pic, title, artist) {
      const min = Number(this._c.min_poster_width) || 0;
      if (!pic || !min || !title || !artist) return pic;
      const key = pic + '|' + title + '|' + artist;
      const c = ECB_ART.get(key);
      if (c && c.url) return c.url;
      if (!c) { ECB_ART.set(key, { busy: true }); this._checkArt(key, pic, title, artist, min); }
      return pic;
    }

    async _checkArt(key, pic, title, artist, min) {
      let url = null;
      try {
        const w = await artSize(new URL(pic, location.href).href);
        if (w > 0 && w < min) {
          const tries = [[artist, title]];
          const m = String(title).match(/^(.+?)\s+-\s+(.+)$/);   // some stations send "Artist - Title"
          if (m) tries.push([m[1], m[2]]);
          for (const [ar, ti] of tries) {
            for (const find of [artItunes, artMusicBrainz]) {
              let u = null; try { u = await find(ar, ti); } catch (e) { /* try the next source */ }
              if (u && (await artSize(u)) > w) { url = u; break; }
            }
            if (url) break;
          }
          console.info('Easy Cinema Board: ' + (url ? 'sharper album art used' : 'low-resolution album art, no better copy found') + ' for "' + title + '" by ' + artist + ' (' + w + ' px)');
        }
      } catch (e) { /* keep the original */ }
      ECB_ART.set(key, url ? { url } : { none: true });
      if (url) { this._ukey = null; if (this._mode === 'music') this._renderMusic(); }
    }

    // ---------- progress ----------
    _prog(s, el) {
      const a = (s && s.attributes) || {};
      const dur = Number(a.media_duration) || 0;
      if (!s || !dur || dur > 6 * 3600 || a.media_position == null) { el.classList.add('hide'); return; }
      let pos = Number(a.media_position) || 0;
      if (s.state === 'playing' && a.media_position_updated_at) pos += (Date.now() - Date.parse(a.media_position_updated_at)) / 1000;
      pos = Math.min(Math.max(pos, 0), dur);
      el.classList.remove('hide');
      el.querySelector('.fill').style.width = (pos / dur * 100).toFixed(2) + '%';
      const sp = el.querySelectorAll('.tm span, :scope > span');
      sp[0].textContent = fmt(pos); sp[1].textContent = fmt(dur);
    }

    _tick() {
      this._editCheck();
      if (!this._e || !this._h) return;
      const mode = this._decide();
      if (mode !== this._mode) { this._setMode(mode); if (mode === 'movie') this._renderMovie(); if (mode === 'music') this._renderMusic(); if (mode === 'game') this._renderGame(); }
      if (this._mode === 'movie') this._prog(this._st(this._movieId), this._e.mpr);
      if (this._mode === 'music') this._prog(this._st(this._musicId), this._e.upr);
    }

    connectedCallback() {
      if (!this._iv) this._iv = setInterval(() => this._tick(), 1000);
      if (!this._rs) { this._rs = () => this._e && this._sizeCheck(); window.addEventListener('resize', this._rs); }
      if (!this._lc) { this._lc = () => this._editCheck(); window.addEventListener('location-changed', this._lc); window.addEventListener('popstate', this._lc); }
      this._editCheck();
      if (this._built && this._mode === 'slides' && !this._timer) this._next();
    }

    disconnectedCallback() {
      clearInterval(this._iv); this._iv = null;
      clearTimeout(this._timer); this._timer = null;
      if (this._rs) { window.removeEventListener('resize', this._rs); this._rs = null; }
      if (this._lc) { window.removeEventListener('location-changed', this._lc); window.removeEventListener('popstate', this._lc); this._lc = null; }
    }

    getCardSize() { return 12; }
  }

  /* ---------- Visual editor ----------
   * Shown in the card dialog in place of YAML. Uses Home Assistant's own ha-form,
   * so media players and the feed sensor are picked from dropdowns.
   * Options left at their defaults are removed from the YAML to keep it short.
   */
  const ED_DEFAULTS = {
    feed: 'sensor.cinema_board_feed', slide_seconds: 20, music_grace_seconds: 30, min_poster_width: 600,
    rotate: false, holidays: true, show_recent: true, show_coming: true, load_fonts: true,
    game_final_minutes: 10, game_flash: true, game_demo: false,
  };
  const ED_LABELS = {
    name_top: 'Top line', name_main: 'Big gold line', tmdb_api_key: 'TMDB API key (streaming posters and missing-poster backup)',
    movie_entity: 'Movie / TV players', music_entity: 'Music players', music_grace_seconds: 'Keep music on screen after it stops',
    feed: 'Poster feed sensor', slide_seconds: 'Seconds per poster', min_poster_width: 'Replace posters narrower than',
    show_recent: 'Include Just Added posters', show_coming: 'Include Coming Soon posters', holidays: 'Show holiday footers',
    rotate: 'Rotate 90° (portrait monitor on a landscape streaming box)', load_fonts: 'Load the marquee fonts from Google Fonts',
    header_image: 'Header image',
    games: 'Teams to follow (Team Tracker sensors)', game_watch_entity: 'Only when this TV is on',
    game_final_minutes: 'Show the final score for', game_flash: 'Score celebration (Touchdown!, Goal!)',
    game_demo: 'Demo: show the scoreboard now',
    game_day: 'Game Day footer', final: 'Final', touchdown: 'Touchdown!', field_goal: 'Field Goal!', safety: 'Safety!',
    extra_point: 'Extra Point', goal: 'Goal!', score: 'Score! (other sports)', win_probability: 'Win Probability',
    now_available: 'Now Available', just_added: 'Just Added', coming_soon: 'Coming Soon', now_playing: 'Now Playing',
    thanksgiving: 'Happy Thanksgiving', christmas: 'Merry Christmas',
    new_year: 'Happy New Year', valentines: "Happy Valentine's Day", july4: 'Happy 4th of July', halloween: 'Happy Halloween',
    in_theaters: 'In Theaters', on_digital: 'On Digital',
    on_disc: 'On Disc', paused: 'Paused badge', music: 'Music (when a song has no title)', waiting: 'Waiting message',
  };
  const ED_HELP = {
    name_top: 'Smaller white letters above. Leave empty for a one-line marquee.',
    name_main: 'The big gold word, for example Cinema or Theater.',
    movie_entity: 'Shown when one of these is playing or paused. Add your Plex players, and for streaming apps (YouTube TV, Netflix, Apple TV+...) the TV\u2019s Cast or Apple TV player. Streaming players show only while they report a title. Movies win over music.',
    tmdb_api_key: 'Free from themoviedb.org (Settings \u2192 API). Looks up the real poster for whatever a streaming app is playing, and stands in for any library poster that won\u2019t load. Anyone who can edit this dashboard can see the key.',
    music_entity: 'Shown when no movie is playing, for example your Music Assistant speakers.',
    music_grace_seconds: 'So the board doesn’t jump back to posters between songs.',
    min_poster_width: 'Low-resolution posters (slideshow and Now Playing) are swapped for TMDB\u2019s copy when it\u2019s sharper (needs a TMDB API key), and small album art for iTunes or MusicBrainz art when the artist matches. 0 turns this off.',
    feed: 'Created by cinema-board-feed-plex.yaml (Plex) or cinema-board-feed.yaml (Radarr). See the README.',
    games: 'Game Day takes over while one of these teams is playing live. Needs the Team Tracker integration.',
    game_watch_entity: 'The TV in the room. Leave empty to show Game Day whenever the game is live.',
    game_final_minutes: '0 goes straight back to the posters when the game ends.',
    game_demo: 'Shows the scoreboard right away with the first team\u2019s current data, to check the look. Turn it off afterwards.',
    header_image: 'Leave empty to use the drawn marquee. 2160 × 300 works best, for example /local/cinema/header.png.',
  };
  const LABEL_KEYS = Object.keys(DEFAULT_LABELS);
  const FOOTER_KEYS = ['available', 'recent', 'coming', 'playing', 'game'].concat(Object.keys(HOLIDAYS));
  const IMG_LABELS = {
    available: 'Now Available footer', recent: 'Just Added footer', coming: 'Coming Soon footer',
    playing: 'Now Playing footer', game: 'Game Day footer', thanksgiving: 'Thanksgiving footer', christmas: 'Christmas footer',
    new_year: "New Year's footer", valentines: "Valentine's Day footer", july4: 'July 4th footer', halloween: 'Halloween footer',
  };

  class EasyCinemaBoardEditor extends HTMLElement {
    setConfig(config) { this._config = Object.assign({}, config || {}); this._render(); }
    set hass(hass) { const first = !this._hass; this._hass = hass; if (this._form) { this._form.hass = hass; if (first) this._note(); } else this._render(); }

    connectedCallback() {
      /* Make sure HA has loaded its pickers (ha-form, entity picker) before the form draws. */
      if (!customElements.get('ha-form') || !customElements.get('ha-entity-picker')) {
        try {
          if (window.loadCardHelpers) window.loadCardHelpers().then((h) => h.createCardElement({ type: 'entities', entities: [] }))
            .then((c) => c && c.constructor.getConfigElement && c.constructor.getConfigElement()).then(() => this._render()).catch(() => {});
        } catch (e) { /* ignore */ }
      }
      this._render();
    }

    _schema() {
      const num = (min, max, step, unit) => ({ number: { min, max, step, mode: 'box', unit_of_measurement: unit } });
      const mpMany = { entity: { domain: 'media_player', multiple: true } };
      const text = { text: {} };
      return [
        { type: 'expandable', name: 'ecb_name', flatten: true, expanded: true, title: 'Theater name', icon: 'mdi:theater', schema: [
          { name: 'name_top', selector: text },
          { name: 'name_main', selector: text },
        ] },
        { type: 'expandable', name: 'ecb_playing', flatten: true, expanded: true, title: 'Now Playing', icon: 'mdi:play-circle-outline', schema: [
          { name: 'movie_entity', selector: mpMany },
          { name: 'tmdb_api_key', selector: text },
          { name: 'music_entity', selector: mpMany },
          { name: 'music_grace_seconds', selector: num(0, 600, 5, 's') },
        ] },
        { type: 'expandable', name: 'ecb_slides', flatten: true, title: 'Poster slideshow', icon: 'mdi:image-multiple-outline', schema: [
          { name: 'feed', selector: { entity: { domain: 'sensor' } } },
          { name: 'slide_seconds', selector: num(3, 600, 1, 's') },
          { name: 'min_poster_width', selector: num(0, 2000, 50, 'px') },
          { name: 'show_recent', selector: { boolean: {} } },
          { name: 'show_coming', selector: { boolean: {} } },
        ] },
        { type: 'expandable', name: 'ecb_game', flatten: true, title: 'Game Day', icon: 'mdi:football', schema: [
          { name: 'games', selector: { entity: { integration: 'teamtracker', domain: 'sensor', multiple: true } } },
          ...(list(this._config.games).length ? [
            { name: 'game_watch_entity', selector: { entity: { domain: 'media_player' } } },
            { name: 'game_final_minutes', selector: num(0, 240, 1, 'min') },
            { name: 'game_flash', selector: { boolean: {} } },
            { name: 'game_demo', selector: { boolean: {} } },
          ] : []),
        ] },
        { type: 'expandable', name: 'ecb_hol', flatten: true, title: 'Holiday footers', icon: 'mdi:party-popper', schema: [
          { name: 'holidays', selector: { boolean: {} } },
          ...(this._config.holidays === false ? [] : [{ type: 'expandable', name: 'holiday_options', flatten: false, title: 'Holidays and dates', icon: 'mdi:calendar-star',
            schema: Object.keys(HOLIDAYS).map((k) => ({ type: 'expandable', name: k, title: this._holTitle(k), schema: [
              { name: 'show', selector: { boolean: {} }, ecbHol: k },
              { name: 'start', selector: text, ecbHol: k },
              { name: 'end', selector: text, ecbHol: k },
            ] })) }]),
        ] },
        { type: 'expandable', name: 'ecb_display', flatten: true, title: 'Display', icon: 'mdi:monitor', schema: [
          { name: 'rotate', selector: { boolean: {} } },
          { name: 'load_fonts', selector: { boolean: {} } },
        ] },
        { type: 'expandable', name: 'labels', title: 'Wording', icon: 'mdi:format-text',
          schema: LABEL_KEYS.map((k) => ({ name: k, selector: text })) },
        { type: 'expandable', name: 'ecb_art', flatten: true, title: 'Custom artwork (optional)', icon: 'mdi:image-edit-outline', schema: [
          { name: 'header_image', selector: text },
          { type: 'expandable', name: 'footer_images', title: 'Footer images', icon: 'mdi:image-area', schema: FOOTER_KEYS.map((k) => ({ name: k, selector: text, ecbImg: true })) },
        ] },
      ];
    }

    /* "Halloween · Oct 24 – Oct 31" or "Halloween · off" for the holiday's section title */
    _holTitle(k) {
      const o = (this._config.holiday_options || {})[k] || {};
      if (o.show === false) return HOLIDAYS[k].name + ' \u00b7 off';
      const [s, e] = holidayRange(k, o, new Date().getFullYear());
      const end = k === 'thanksgiving' && !md(o.end) ? 'Thanksgiving Day' : mdText(e);
      return HOLIDAYS[k].name + ' \u00b7 ' + mdText(s) + ' \u2013 ' + end;
    }

    _data() {
      const c = this._config, key = JSON.stringify(c.theater_name == null ? null : c.theater_name);
      /* Re-split the name only when it changed outside the editor (e.g. in the code editor),
       * so spaces typed at the end of a box aren't removed mid-word. */
      if (key !== this._nameKey) { this._nameKey = key; this._nm = splitName(c.theater_name == null ? 'Home Cinema' : c.theater_name); }
      const [top, main] = this._nm;
      return Object.assign({}, ED_DEFAULTS, c, {
        name_top: top, name_main: main,
        movie_entity: list(c.movie_entity), music_entity: list(c.music_entity), games: list(c.games),
        labels: Object.assign({}, c.labels || {}), footer_images: Object.assign({}, c.footer_images || {}),
        /* While typing, show the boxes exactly as typed (an emptied box stays empty). */
        holiday_options: this._holKey === JSON.stringify(c.holiday_options || null) && this._holRaw ? this._holRaw : Object.fromEntries(Object.keys(HOLIDAYS).map((k) => {
          const o = (c.holiday_options || {})[k] || {};
          return [k, { show: o.show !== false, start: o.start != null ? String(o.start) : HOLIDAYS[k].start, end: o.end != null ? String(o.end) : HOLIDAYS[k].end }];
        })),
      });
    }

    _render() {
      if (!this._config) return;
      if (!this._root) {
        this._root = this.attachShadow({ mode: 'open' });
        this._root.innerHTML = `<style>
            .note { margin: 12px 0 4px; padding: 10px 12px; border-radius: 10px; font-size: 13px; line-height: 1.45;
              background: var(--secondary-background-color); color: var(--secondary-text-color); }
            .note b { color: var(--primary-text-color); font-weight: 500; }
            .note.warn { border-left: 4px solid var(--warning-color, #F2B640); }
            .note:empty { display: none; }
            .fallback { padding: 12px; color: var(--secondary-text-color); }
          </style><div class="note" id="n"></div><div id="f"></div>`;
      }
      const host = this._root.getElementById('f');
      if (!customElements.get('ha-form')) { host.innerHTML = '<div class="fallback">Loading editor… If this stays, use “Show code editor”.</div>'; this._form = null; return; }
      if (!this._form) {
        host.innerHTML = '';
        this._form = document.createElement('ha-form');
        this._form.computeLabel = (s) => (s.ecbHol ? { show: 'Show this footer', start: 'Starts (MM-DD)', end: 'Ends (MM-DD)' }[s.name]
          : s.ecbImg ? IMG_LABELS[s.name] : ED_LABELS[s.name]) || s.label || s.name;
        this._form.computeHelper = (s) => s.ecbHol ? (s.name === 'start' ? 'Default: ' + HOLIDAYS[s.ecbHol].start + ' (every year)'
          : s.name === 'end' ? (s.ecbHol === 'thanksgiving' ? 'Leave empty to end on Thanksgiving Day.' : 'Default: ' + HOLIDAYS[s.ecbHol].end) : '') : (s.ecbImg ? (s.name === 'available' ? 'Image paths, for example /local/cinema/footer.png. Leave empty to keep the drawn footer.' : '')
          : ED_HELP[s.name] || (s.name in DEFAULT_LABELS ? 'Default: ' + DEFAULT_LABELS[s.name] : ''));
        this._form.addEventListener('value-changed', (ev) => { ev.stopPropagation(); this._changed(ev.detail.value); });
        host.appendChild(this._form);
      }
      this._form.hass = this._hass;
      this._form.data = this._data();
      this._form.schema = this._schema();
      this._note();
    }

    /* A friendly warning when the poster feed sensor isn't there yet. */
    _note() {
      const n = this._root && this._root.getElementById('n'), H = this._hass;
      if (!n || !H) return;
      const id = this._config.feed || ED_DEFAULTS.feed, s = H.states[id];
      let msg = '';
      if (!s) msg = `<b>Poster feed not found</b> (${esc(id)}). The board needs it for the poster slideshow. Add <b>cinema-board-feed-plex.yaml</b> (Plex) or <b>cinema-board-feed.yaml</b> (Radarr) from the README (about five minutes), restart Home Assistant, then pick the sensor below. Now Playing works without it.`;
      else if (!(s.attributes.available || []).length) msg = `<b>The poster feed has no movies yet</b> (${esc(id)}). Check the addresses and keys in your feed file, or fire the <b>cinema_board_refresh</b> event in Developer Tools.`;
      if (this._config.game_demo) msg += (msg ? '<br><br>' : '') + '<b>Game Day demo is on.</b> The board shows the scoreboard instead of posters until you turn it off.';
      const bad = [];
      Object.entries(this._config.holiday_options || {}).forEach(([k, o]) => {
        if (!HOLIDAYS[k] || !o) return;
        ['start', 'end'].forEach((f) => { if (o[f] != null && String(o[f]).trim() && !md(o[f])) bad.push(`${HOLIDAYS[k].name} ${f} \u201c${esc(o[f])}\u201d`); });
      });
      if (bad.length) msg += (msg ? '<br><br>' : '') + `<b>Check these holiday dates</b> (use MM-DD, for example 10-24): ${bad.join(', ')}. Until fixed, the default date is used.`;
      n.innerHTML = msg;
      n.classList.toggle('warn', !!msg);
    }

    /* Keep only what differs from each holiday's defaults. */
    _cleanHol(h) {
      const out = {};
      Object.keys(HOLIDAYS).forEach((k) => {
        const o = (h || {})[k] || {}, d = HOLIDAYS[k], r = {};
        if (o.show === false) r.show = false;
        ['start', 'end'].forEach((f) => {
          const x = o[f] == null ? '' : String(o[f]).trim();
          if (x && x !== d[f]) r[f] = x;
        });
        if (Object.keys(r).length) out[k] = r;
      });
      return Object.keys(out).length ? out : undefined;
    }

    _changed(v) {
      const c = this._config, out = {};
      const clean = (m, defs) => {
        const r = {};
        Object.keys(m || {}).forEach((k) => { const x = m[k] == null ? '' : String(m[k]); if (x.trim() && (!defs || x !== defs[k])) r[k] = x; });
        return Object.keys(r).length ? r : undefined;
      };
      // theater name: keep it a plain string whenever the normal last-word split gives the same result
      const rawTop = String(v.name_top == null ? '' : v.name_top), rawMain = String(v.name_main == null ? '' : v.name_main);
      const top = rawTop.trim(), main = rawMain.trim();
      let name;
      if (!top) name = main || undefined;
      else if (main && !/\s/.test(main)) name = top + ' ' + main;
      else name = [top, main];
      const one = (a) => { a = list(a).filter(Boolean); return a.length === 0 ? undefined : a.length === 1 ? a[0] : a; };
      const merged = Object.assign({}, c, v, {
        theater_name: name,
        movie_entity: one(v.movie_entity), music_entity: one(v.music_entity), games: list(v.games).filter(Boolean),
        labels: clean(v.labels, DEFAULT_LABELS), footer_images: clean(v.footer_images),
        holiday_options: this._cleanHol(v.holiday_options),
      });
      delete merged.name_top; delete merged.name_main;
      // keep the original key order, then add new keys; drop anything left at its default
      ['type', 'theater_name'].concat(Object.keys(c), Object.keys(merged)).forEach((k) => {
        if (k in out || k === 'name_top' || k === 'name_main') return;
        const val = merged[k];
        if (val === undefined || val === null || val === '' || (k in ED_DEFAULTS && val === ED_DEFAULTS[k]) || (Array.isArray(val) && !val.length)) return;
        out[k] = val;
      });
      out.type = c.type || 'custom:easy-cinema-board';
      this._holRaw = JSON.parse(JSON.stringify(v.holiday_options || null)); this._holKey = JSON.stringify(out.holiday_options || null);
      this._nm = [rawTop, rawMain]; this._nameKey = JSON.stringify(out.theater_name == null ? null : out.theater_name);
      if (JSON.stringify(out) === JSON.stringify(c)) return;
      this._config = out;
      this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: out }, bubbles: true, composed: true }));
      this._render();
    }
  }
  if (!customElements.get('easy-cinema-board-editor')) customElements.define('easy-cinema-board-editor', EasyCinemaBoardEditor);

  customElements.define('easy-cinema-board', EasyCinemaBoard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'easy-cinema-board', name: 'Easy Cinema Board', description: 'Movie-theater poster board: Plex or Radarr poster slideshow with Coming Soon dates, movie, streaming and music Now Playing, and a Game Day live scoreboard.', documentationURL: 'https://github.com/deejay4959/easy-cinema-board' });
  console.info('%c EASY-CINEMA-BOARD %c ' + ECB_VERSION, 'background:#F2B640;color:#0A0F1F;font-weight:700', 'color:#F2B640');
})();
