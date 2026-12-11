# Easy Cinema Board

A movie-theater style poster board for Home Assistant. It's built for a wall display outside a media room or home theater: a lit marquee with your theater's name, a slideshow of movie posters from your own library, Coming Soon posters with release dates, an instant switch to **Now Playing** when a movie, show or music starts, and a live **Game Day** scoreboard when your team is on.

![Now Available](screenshot.jpg)

| Coming Soon | Movie Now Playing | Music Now Playing | Game Day |
|---|---|---|---|
| ![Coming Soon](screenshot-coming.jpg) | ![Movie Now Playing](screenshot-movie.jpg) | ![Music Now Playing](screenshot-music.jpg) | ![Game Day](screenshot-gameday.jpg) |

---

## ⚠️ Please read first: I'm not a developer

I'm a Home Assistant hobbyist, not a programmer. I built this card with a lot of help from Claude (Anthropic's AI assistant) because I wanted a poster display for my media room that switched to Now Playing instantly, without the page reloads and flicker workarounds I needed with other tools.

What that means for you:

- **Provided as-is.** It works well in my house, but I can't promise it will work in yours.
- **Support is limited.** I'll read issues when I can, but I can't fix every bug or build every feature request myself.
- **Enhancements are welcome from the community.** If you can code and want to improve it, please open a pull request, or fork it and make it your own. That's the best way this card will get better.

---

## What's new in 1.3.3

- **Now Playing gets the low-resolution check too.** When a Plex, Jellyfin, Emby or Kodi player sends a poster narrower than `min_poster_width` and you've set `tmdb_api_key`, the board swaps in TMDB's copy if it's sharper. The player's own poster shows first, so there's never a blank screen while it looks.
- **Full-size TMDB posters.** Posters from TMDB (streaming Now Playing, missing or low-resolution posters, and Radarr's Coming Soon) now load at full size instead of 780 px wide.
- **No mismatched posters for live TV.** Games, sports shows, news, weather and channel names (for example "College Football", "NBC Nightly News", "ESPN") no longer trigger a TMDB search, which could find an unrelated movie poster. They show the title card instead.
- **Sharper album art on the music screen.** Album art narrower than `min_poster_width` is replaced by a 1200 × 1200 copy from Apple's iTunes catalog (or MusicBrainz / Cover Art Archive), the same way MA Easy Player does it. It's only used when the artist matches, and needs no key.

## What's new in 1.3.2

- **Sharper posters.** `fetch_posters.sh` now saves Plex posters at up to 1000 × 1500 instead of stretching every one to 500 × 750, so good posters look better on big screens and small ones are no longer blown up into a grainy mess. The first refresh after updating re-downloads your saved posters once.
- **Low-resolution posters get replaced.** If a poster is narrower than `min_poster_width` (600 px by default) and you've set `tmdb_api_key`, the board uses TMDB's copy instead. If TMDB has nothing better, the original is still shown, so no movie disappears. Set it to `0` to turn this off. The browser console lists the movies whose Plex poster is low resolution, in case you want to pick a better one in Plex.
- **Posters line up with the marquee.** The header and footer now run the full width of the board, the gold frame sits right at their edge, and the thin dark border around each poster is gone, so the posters and the marquee are exactly the same width.
- **Updating from 1.3.1 (Plex feed):** replace `/config/cinema-board/fetch_posters.sh` with the new one. Nothing else in your feed changes.

## What's new in 1.3.1

- **Fix: Plex posters disappearing after a Home Assistant restart** (the board showed only Coming Soon). Home Assistant's Plex image relay only serves posters it has seen since its last restart, so after a restart every Plex poster failed. The Plex feed now saves each poster on your Home Assistant server with a small script, `fetch_posters.sh`, and the board shows those files. **If you use the Plex feed, update `cinema-board-feed-plex.yaml` and add the script.** See [Plex feed](#plex-feed). The Radarr feed isn't affected.
- **TMDB backup for missing posters:** if a slideshow poster won't load and you've set `tmdb_api_key`, the board looks the movie up on TMDB by title and year instead of skipping it.
- Plex relay links that expire (for example after a restart) are renewed instead of failing until the next day.

## What's new in 1.3

- **Streaming apps in Now Playing:** when a streaming app such as **YouTube TV** reports what's playing, the board shows it with the real poster, looked up on [TMDB](https://www.themoviedb.org/) by title. Works for movies and shows; live events without a poster get their title in big marquee letters. Add your TV's Cast (or Apple TV) player and a free TMDB API key. See [Streaming apps](#optional-streaming-apps-youtube-tv-netflix-and-more).
- **Game Day beats streaming:** when one of your teams is live and you're watching the game on a streaming player, the scoreboard takes over instead of the Now Playing screen. Game Day reads the program title, so switching to something else mid-game shows that program instead.
- Live TV no longer shows a progress bar (YouTube TV reports a many-hour window instead of the show's length).

## What's new in 1.2

- **Plex poster feed:** the slideshow can now come straight from your **Plex** movie library instead of Radarr, so every movie in Plex shows up, including ones Radarr doesn't manage (rips, older collections). Posters are your Plex posters, and Just Added follows Plex's Recently Added. Your Plex token stays in Home Assistant: posters are fetched through Home Assistant's Plex integration. Radarr becomes optional (it still provides Coming Soon if you have it). See [Step 1](#step-1-the-poster-feed).

## What's new in 1.1

- **Game Day scoreboard:** when your team's game is live and the room's TV is on, the board becomes a live scoreboard: team logos, rankings and records, big scores, quarter and clock, who has the ball, down and distance, the last play, timeouts and a win-probability bar in the team colors. A **TOUCHDOWN!** (or FIELD GOAL!, GOAL!) flash in the scoring team's colors celebrates every score. Data comes from the [Team Tracker](https://github.com/vasqued2/ha-teamtracker) integration. See [Game Day](#game-day).
- New **Game Day** marquee footer.
- **Visual editor:** set everything up from dropdowns, text boxes and switches instead of YAML. The editor shows a small live preview of the board.
- **Four new holiday footers** with their own artwork: New Year's, Valentine's Day, July 4th and Halloween, joining Thanksgiving and Christmas.
- **Choose your holiday dates:** turn any holiday off or change when it shows, in the editor or with `holiday_options`.

---

## Features

**Poster slideshow**

- Full-size posters with a slow crossfade, one every 20 seconds (adjustable)
- **Now Available:** a random mix of movies from your library, reshuffled every couple of hours
- **Just Added:** your newest movies, with their own marquee footer
- **Coming Soon:** monitored movies you don't have yet, with a slim gold strip showing *In Theaters · December 15* or *On Digital · January 9*
- Roughly every third slide is Just Added or Coming Soon, so new things get noticed

**Now Playing**

- **Movies and TV** (any `media_player`, for example Plex): the poster fills the board, with a slim progress strip and, for shows, the season and episode (*S2 · E1 · Episode title*)
- **Streaming apps** (for example YouTube TV on a Chromecast / Google TV): the poster is looked up on TMDB by title, with the app's name on the strip
- **Music** (any `media_player`, for example Music Assistant): big album art, song, artist, album and a progress bar
- **PAUSED** badge when paused
- Switches **instantly** with a fade. The card watches Home Assistant live, so there are no page reloads or browser restarts
- Priority: a Plex (or Jellyfin, Emby, Kodi) movie first, then Game Day if your team is live, then a streaming app, then music, then the poster slideshow. After music stops, the board waits 30 seconds (adjustable) before going back to the posters, so it doesn't flicker between songs

**Game Day** (optional, needs Team Tracker)

- Takes over while your team's game is **live** and the TV in the room is on, then shows the **final score** for 10 minutes (adjustable)
- Scoreboard with logos, rankings, records, scores, quarter and clock, possession, down and distance, last play, timeouts and win probability
- Score celebration flash: Touchdown, Field Goal, Safety, Goal
- Works for any sport Team Tracker covers; football gets the most detail

**The marquee**

- The header and footers are **drawn by the card** from your theater name: a lit marquee with bulbs, gold lettering and water flourishes. No image files needed
- `theater_name: "Center Creek Cinema"` puts the last word on the big gold line and the rest above it
- **Holiday footers** (on by default), each with its own artwork, shown on Now Available slides:

  | Holiday | Artwork | Default dates |
  |---|---|---|
  | Happy New Year | Fireworks and champagne | Dec 27 – Jan 1 |
  | Happy Valentine's Day | Hearts | Feb 7 – Feb 14 |
  | Happy 4th of July | Flag and fireworks | Jul 1 – Jul 4 |
  | Happy Halloween | Jack-o'-lantern, moon and bats | Oct 24 – Oct 31 |
  | Happy Thanksgiving | Turkeys | Nov 22 – Thanksgiving Day |
  | Merry Christmas | Star of Bethlehem and presents | Dec 15 – Dec 26 |

  Turn any of them off or change their dates in the editor (**Holiday footers → Holidays and dates**) or with `holiday_options`
- Prefer your own artwork? Use `header_image` and `footer_images`

**Easy setup**

- **Visual editor:** pick your players and feed sensor from dropdowns, type your theater name, flip switches. No YAML needed (it still works if you prefer it)
- Added from the card picker, the board starts with your first Plex player and Music Assistant speaker already filled in
- The editor warns you if the poster feed sensor is missing or empty

**Made for wall displays**

- Fills the whole screen. Pair it with Kiosk Mode to hide the Home Assistant header and sidebar
- Portrait monitors driven by a landscape streaming box: `rotate: true` turns the board 90°
- On a landscape screen it shows a centered portrait poster column

---

## Requirements

| Requirement | Needed for |
|---|---|
| Home Assistant 2024.12 or newer | Everything (required) |
| **Plex** (with the Home Assistant Plex integration) **or Radarr** | The poster slideshow and Just Added |
| **Radarr** | Coming Soon. Optional |
| A **feed** file: [`cinema-board-feed-plex.yaml`](cinema-board-feed-plex.yaml) (Plex, with [`fetch_posters.sh`](fetch_posters.sh)) or [`cinema-board-feed.yaml`](cinema-board-feed.yaml) (Radarr) | The poster slideshow. Setup takes about five minutes |
| A `media_player` for movies/TV (for example the **Plex** integration) | Movie Now Playing. Optional |
| A `media_player` for music (for example **Music Assistant**) | Music Now Playing. Optional |
| [**Team Tracker**](https://github.com/vasqued2/ha-teamtracker) (HACS) with a sensor for each team | Game Day. Optional |
| Internet access on the display | Poster images (TMDB) and the marquee fonts (Google Fonts) |

---

## Installation

### Through HACS / Marketplace (recommended)

1. Open **HACS** (on Home Assistant 2026.11+: **Settings → Marketplace**).
2. Add this repository as a custom repository, category **Dashboard / Lovelace**:
   `https://github.com/deejay4959/easy-cinema-board`
3. Install **Easy Cinema Board**, then refresh your browser.

### Manual

1. Download `easy-cinema-board.js` and copy it to `/config/www/`.
2. Go to **Settings → Dashboards → Resources** and add `/local/easy-cinema-board.js?v=1.3.0` as a **JavaScript module**.
3. Refresh your browser (Ctrl+Shift+R).

---

## Setup

### Step 1: the poster feed

The card gets its posters from a sensor, `sensor.cinema_board_feed`, that Home Assistant refreshes every 2 hours. Pick **one** feed file:

| Feed file | Slideshow comes from | Best if |
|---|---|---|
| [`cinema-board-feed-plex.yaml`](cinema-board-feed-plex.yaml) | Your **Plex** movie library (Coming Soon from Radarr, optional) | Your Plex library has movies Radarr doesn't know about, or you don't use Radarr |
| [`cinema-board-feed.yaml`](cinema-board-feed.yaml) | **Radarr** | Radarr manages your whole movie library |

Don't use both: they create the same sensor.

#### Plex feed

Needs the **Plex** integration in Home Assistant and Easy Cinema Board 1.2 or newer (1.3.2 or newer recommended).

1. In `secrets.yaml`, add your Plex token and Plex address (and your Radarr API key if you want Coming Soon):
   ```yaml
   plex_token: PASTE_YOUR_PLEX_TOKEN_HERE
   plex_url: http://192.168.1.50:32400
   radarr_api_key: PASTE_YOUR_RADARR_API_KEY_HERE
   ```
   Don't know your Plex token? Plex's support article "Finding an authentication token / X-Plex-Token" shows how. For `plex_url`, the address listed under **Settings → Devices & services → Plex** is one Home Assistant can already reach.
2. Download [`fetch_posters.sh`](fetch_posters.sh). In your Home Assistant config folder (the one with `configuration.yaml`), create a folder named `cinema-board` and put the script in it, so it ends up at `/config/cinema-board/fetch_posters.sh`. It saves your Plex posters on the Home Assistant server, in `/config/www/cinema-board/`, and deletes posters that haven't been on the board for 30 days.
3. Open `cinema-board-feed-plex.yaml` and fill in:
   - `PLEX_URL` (two places): the same Plex address as in step 1.
   - `PLEX_LIBRARY_ID` (two places): your movie library's number. In Plex Web, open the library and look for `source=NUMBER` in the address. It's often `1`.
   - `RADARR_HOST:7878` for Coming Soon, or delete the Radarr parts (the file explains how).
4. Add it as a package (`/config/packages/`) or paste it into `configuration.yaml`. If you paste it, merge it with any `rest_command:`, `shell_command:` or `template:` sections you already have: each can appear only once.
5. **Developer Tools → YAML → Check configuration**, then **restart** Home Assistant. A reload isn't enough, because the new `shell_command` only loads on a restart.
6. Check **Developer Tools → States** for `sensor.cinema_board_feed`. The movies under `available` and `recent` should each have a `p: /local/cinema-board/….jpg` poster path, and `/config/www/cinema-board/` should be filling with posters. A large first batch can take two or three refreshes (every 2 hours, or fire `cinema_board_refresh`); the board fills the gaps from Plex or TMDB meanwhile.

Your Plex token stays in `secrets.yaml`. The sensor only holds titles, years, dates, Plex ids and poster paths on your own server.

**Updating from 1.3.1?** Just replace `fetch_posters.sh`.

**Updating from 1.2 / 1.3.0?** Do steps 1 (add `plex_url`), 2 and 5, and replace your feed with the new `cinema-board-feed-plex.yaml` (or add its `shell_command:` section, the new action after the "Just Added" call, and the new `available` / `recent` attributes to your copy).

#### Radarr feed

1. In `secrets.yaml`, add your Radarr API key (Radarr → **Settings → General → API Key**):
   ```yaml
   radarr_api_key: PASTE_YOUR_RADARR_API_KEY_HERE
   ```
2. Open [`cinema-board-feed.yaml`](cinema-board-feed.yaml) and change `RADARR_HOST:7878` (in both URLs) to your Radarr address, for example `192.168.1.50:7878`.
3. Add it to Home Assistant, either:
   - **As a package:** copy the file to `/config/packages/`, with `packages: !include_dir_named packages` under `homeassistant:` in `configuration.yaml`, **or**
   - **Pasted into `configuration.yaml`.** If you already have a `rest_command:` or `template:` section, put these entries under your existing section rather than adding a second one.
4. **Developer Tools → YAML → Check configuration**, then restart Home Assistant.
5. Check **Developer Tools → States** for `sensor.cinema_board_feed`. Its `available`, `recent` and `coming` attributes should list your movies.

Your API key stays in `secrets.yaml`. The sensor only holds titles, years, dates and public TMDB poster links.

### Step 2: a dashboard for the board

The board is meant to fill a screen by itself. The simplest setup is a separate dashboard with one **panel** view:

1. **Settings → Dashboards → Add dashboard → New dashboard from scratch**, for example "Cinema Board".
2. Open it, edit, and change the view type to **Panel (single card)**.
3. Click **Add card**, search for **Easy Cinema Board**, and fill in the visual editor:
   - **Theater name:** the small top line and the big gold word
   - **Now Playing:** your movie/TV players (for example Plex) and your music players (for example Music Assistant)
   - **Game Day:** pick your Team Tracker sensors and the TV in the room (optional, see [Game Day](#game-day))
   - **Poster slideshow, Holiday footers, Display, Wording, Custom artwork:** optional, open them only if you want to change something

   The editor shows a small preview of the board. On the dashboard itself the board fills the screen.

   **Editing later:** open the board's dashboard and turn on edit mode (the pencil, or add `?edit=1` to the address). While editing, the board shrinks to a small preview so you can reach its Edit button. If Kiosk Mode hides the top bar, add `?disable_km&edit=1` to the address instead.

Prefer YAML? A **Manual** card works too:

```yaml
type: custom:easy-cinema-board
theater_name: Center Creek Cinema
movie_entity: media_player.plex_living_room_tv
music_entity: media_player.media_room
```

### Optional: streaming apps (YouTube TV, Netflix and more)

The board can also show what a streaming app is playing, with the real poster from TMDB.

1. Get a free **TMDB API key**: make an account at [themoviedb.org](https://www.themoviedb.org/), then go to **Settings → API** and request a key. Either the short **API Key** or the long **API Read Access Token** works.
2. In the card's visual editor, open **Now Playing**:
   - Under **Movie / TV players**, add your TV's **Cast** player (Google Cast integration) or **Apple TV** player, next to your Plex player.
   - Paste the key into **TMDB API key**.

```yaml
movie_entity:
  - media_player.plex_media_room   # Plex player (sends its own posters)
  - media_player.media_room_tv     # the TV's Cast player
tmdb_api_key: your-tmdb-key
```

**It only works when the app tells Home Assistant what's playing.** The board takes over only while a streaming player reports a title. Otherwise it keeps showing posters, so a TV sitting on its home screen doesn't blank the board. What we've seen so far:

| Works | Doesn't work |
|---|---|
| YouTube TV, YouTube and other Google apps on a Chromecast / Google TV | Netflix, Apple TV+ and most other apps opened **with the remote** on Google TV, Fire TV or Roku (they don't share the title) |
| Netflix, Disney+ and others when you **cast from your phone** | The Android TV Remote and Roku integrations (they report the app's name, not the title) |
| An **Apple TV** box, through Home Assistant's Apple TV integration | |

If you find other apps that work (or don't), please share them in an issue so this list can grow.

Your key is saved in the card's settings, so anyone who can edit the dashboard can see it. TMDB keys are free and only read public movie data.

### Step 3: the display

Point your wall display at the dashboard, for example `http://homeassistant.local:8123/cinema-board/0`. See [Wall display tips](#wall-display-tips).

---

## Configuration

Everything below can be set in the visual editor. Options left at their default are kept out of the YAML, so the saved config stays short.

Minimal:

```yaml
type: custom:easy-cinema-board
theater_name: Home Cinema
```

Full example:

```yaml
type: custom:easy-cinema-board
theater_name: Center Creek Cinema          # last word = big gold line, the rest goes above it
feed: sensor.cinema_board_feed             # the Radarr feed sensor
movie_entity: media_player.plex_media_room # one player, or a list
tmdb_api_key: your-tmdb-key                # optional: posters for streaming apps
music_entity:                              # one player, or a list
  - media_player.media_room
  - media_player.media_room_speakers
slide_seconds: 20
music_grace_seconds: 30
rotate: true                               # portrait monitor on a landscape streaming box
games:                                     # Team Tracker sensors (optional)
  - sensor.ncaaf_my_team
game_watch_entity: media_player.media_room_tv
holidays: true
holiday_options:                           # only list what you change
  halloween: { start: "10-01" }            # all of October
  valentines: { show: false }
show_recent: true
show_coming: true
labels:                                    # change any wording
  now_available: Now Showing
  coming_soon: Coming Attractions
```

| Option | Type | Default | Description |
|---|---|---|---|
| `theater_name` | string or list | `Home Cinema` | Drawn on the marquee. With several words, the last word is the big gold line and the rest sits above it. Use a list of two strings to choose the split yourself, e.g. `["The Smiths'", "Theater"]`. |
| `feed` | string | `sensor.cinema_board_feed` | Sensor with the `available`, `recent` and `coming` poster lists (from the Plex or Radarr feed file). |
| `movie_entity` | string or list | none | Media player(s) for movies and TV. Plex, Jellyfin, Emby and Kodi players show whenever they play or pause. Other players (Cast, Apple TV...) show only while they report a video title. |
| `tmdb_api_key` | string | none | TMDB API key (or Read Access Token) to look up posters for streaming apps by title, and to stand in for any slideshow poster that won't load. See [Streaming apps](#optional-streaming-apps-youtube-tv-netflix-and-more). |
| `min_poster_width` | number | `600` | Slideshow and Now Playing posters narrower than this (in pixels) are replaced by TMDB's copy when it's sharper (needs `tmdb_api_key`). Album art narrower than this is replaced by iTunes or MusicBrainz art when the artist matches (no key needed). `0` turns both off. |
| `music_entity` | string or list | none | Media player(s) for music. Shown when no movie is playing. |
| `slide_seconds` | number | `20` | Seconds per poster. |
| `music_grace_seconds` | number | `30` | How long the music screen stays after music stops, so the board doesn't jump back to posters between songs. |
| `rotate` | boolean | `false` | Rotate the board 90°, for a portrait monitor driven by a landscape device (a streaming stick or TV box). |
| `holidays` | boolean | `true` | Holiday footers on Now Available slides during each holiday's dates. `false` turns them all off. |
| `holiday_options` | map | none | Per holiday (`new_year`, `valentines`, `july4`, `halloween`, `thanksgiving`, `christmas`): `show: false` to turn it off, and `start` / `end` as `"MM-DD"` to change its dates (every year). Ranges can cross New Year, e.g. `start: "12-27"`, `end: "01-01"`. Leave Thanksgiving's `end` empty to end on Thanksgiving Day. If dates overlap, Christmas wins, then New Year's, Thanksgiving, Halloween, July 4th, Valentine's. |
| `show_recent` | boolean | `true` | Include Just Added slides. |
| `show_coming` | boolean | `true` | Include Coming Soon slides. |
| `games` | string or list | none | Team Tracker sensor(s) for Game Day. |
| `game_watch_entity` | string | none | Media player that must be playing or paused for Game Day to take over (the TV in the room). Without it, Game Day shows whenever the game is live. |
| `game_final_minutes` | number | `10` | Minutes to show the final score after the game ends (0 to skip). |
| `game_flash` | boolean | `true` | Touchdown / Goal celebration when your team or the opponent scores. |
| `game_demo` | boolean | `false` | Show the Game Day screen right now, using the first `games` sensor's current data. Handy for checking the look before game time; turn it off afterwards. |
| `labels` | map | see below | Change any of the words: `now_available`, `just_added`, `coming_soon`, `now_playing`, `new_year`, `valentines`, `july4`, `halloween`, `thanksgiving`, `christmas`, `in_theaters`, `on_digital`, `on_disc`, `paused`, `music`, `waiting`, `game_day`, `final`, `touchdown`, `field_goal`, `safety`, `extra_point`, `goal`, `score`, `win_probability`. |
| `header_image` | string | none | Use your own header image (2160 × 300 works best) instead of the drawn marquee. |
| `footer_images` | map | none | Use your own footer images, by kind: `available`, `recent`, `coming`, `playing`, `game`, `new_year`, `valentines`, `july4`, `halloween`, `thanksgiving`, `christmas`. |
| `load_fonts` | boolean | `true` | Load the marquee fonts (Limelight, Anton, Oswald) from Google Fonts. Set to `false` if you provide them yourself. |

---

## Game Day

Game Day turns the board into a live scoreboard while your team plays and the game is on in the room.

1. Install [Team Tracker](https://github.com/vasqued2/ha-teamtracker) from HACS / Marketplace and add a sensor for each team you follow, for example `sensor.ncaaf_my_team`.
2. In the card's visual editor, open **Game Day**, pick your team sensors under **Teams to follow**, and pick the TV in the room under **Only when this TV is on**. Or in YAML:

```yaml
type: custom:easy-cinema-board
theater_name: My Cinema
games:
  - sensor.ncaaf_my_team
  - sensor.nfl_my_other_team
game_watch_entity: media_player.media_room_tv
```

**When it shows:** one of the `games` sensors is live (`IN`) **and** the `game_watch_entity` is playing or paused, and no Plex (or Jellyfin, Emby, Kodi) movie is playing on the board's players. Game Day wins over streaming apps and music. If the TV reports what it's playing (YouTube TV does), Game Day only takes over when the title names one of the teams, for example *Big 12 Championship: Texas Tech vs. Utah*. Switch to something else and the board shows that instead.

**Pick the player that actually plays the game.** If you watch on YouTube TV, that's usually the TV's **Cast** player, not a Music Assistant player for the same TV (that one only plays when music is on). After the game it shows the final score for `game_final_minutes`, then goes back to the posters.

**Check the look before game time:** switch on **Demo: show the scoreboard now** in the editor (or add `game_demo: true`), look at the board, then switch it off. Before kickoff the demo shows the scheduled time with 0–0.

The screenshot uses made-up teams.

---

## Using your own header and footer images

The marquee is drawn by the card, but you can replace the header or any footer with your own artwork.

1. Put your images in Home Assistant's `www` folder, for example `/config/www/cinema/`. Anything there is served at `/local/...`.
2. Point the card at them:

```yaml
type: custom:easy-cinema-board
theater_name: My Cinema
header_image: /local/cinema/header.png
footer_images:
  available: /local/cinema/footer-available.png      # Now Available
  recent: /local/cinema/footer-justadded.png         # Just Added
  coming: /local/cinema/footer-comingsoon.png        # Coming Soon
  playing: /local/cinema/footer-nowplaying.png       # Now Playing (movies and music)
  game: /local/cinema/footer-gameday.png             # Game Day
  halloween: /local/cinema/footer-halloween.png       # any holiday: new_year, valentines, july4,
  christmas: /local/cinema/footer-christmas.png       #   halloween, thanksgiving, christmas
```

- **Only list what you want to replace.** Anything you leave out is still drawn by the card, so a custom header with the drawn footers works fine.
- **Size:** 2160 × 300 pixels fits exactly. Other wide images are scaled to fit the width.
- **Holiday images** still switch in automatically on their dates.
- **Updating an image:** browsers cache `/local` files for a long time, so give the new version a new file name or add `?v=2` to the end of its path.
- Images can also come from any web address the display can reach (for example `http://192.168.1.30:8080/header.png`).

---

## Wall display tips

My setup, for reference: a 32" monitor mounted in portrait outside the media room, an onn 4K Pro streaming box running **Fully Kiosk Browser**, and a smart plug on the monitor.

- **Fully Kiosk Browser:** set the Start URL to your board dashboard, and log in to Home Assistant once (check "Keep me logged in"). A non-admin user works fine.
- **Portrait monitor on a landscape box:** use `rotate: true`.
- **Hide the Home Assistant header/sidebar:** install [Kiosk Mode](https://github.com/NemesisRE/kiosk-mode) and add `kiosk_mode: { kiosk: true }` to the board dashboard's configuration (dashboard ⋮ → Raw configuration editor).
- **Edge-to-edge picture:** if a dark border remains around the picture, set the monitor's picture size to "Screen Fit" or "Just Scan".
- **Power:** an automation that turns the monitor on when someone is in the room (or a movie starts) and off when the room has been empty for a while works well. The board itself never needs a reload.
- **Daily refresh (optional):** restarting the display's browser once a day (Fully Kiosk has a Restart Browser button in Home Assistant) picks up card updates.

---

## Known limitations

- **Movies only for the slideshow.** The feeds read a movie library, so TV shows don't appear in the slideshow (they do appear in Now Playing). A TV feed would be a welcome contribution.
- **Now Playing artwork comes from your media player.** Plex sends the movie poster (or the show poster for episodes). Streaming players get their poster from TMDB when you set `tmdb_api_key`; without it, they may send a wide still image (cropped to fit) or nothing.
- **Streaming apps must report a title.** Many apps opened with the remote don't. See the table under [Streaming apps](#optional-streaming-apps-youtube-tv-netflix-and-more). The TMDB match is by title, so an unusual title can occasionally pick the wrong poster.
- **The built-in holidays are US-based.** Change their dates or turn any of them off in the editor, or turn them all off with `holidays: false`.
- **Internet needed on the display** for TMDB poster images and lookups, and the Google fonts.
- **Coming Soon depends on Radarr's calendar**, so only movies you've added (monitored) to Radarr show up. Without Radarr there's no Coming Soon.
- **Plex feed posters are saved on your Home Assistant server** by `fetch_posters.sh`, which needs the `curl` command (included in the standard Home Assistant OS and Container installs) and about 50–100 KB per movie.
- **Game Day scores follow Team Tracker's update rate** (ESPN data, typically every few seconds to a minute), so the board can be a little behind or ahead of your TV broadcast.

---

## Contributing

Pull requests are very welcome, and so are forks. Please keep the spirit of the card: **simple setup, and it should look like a real movie theater.** If you open an issue, include your Home Assistant version, your card configuration, and any errors from your browser console.

## Credits

- Built by a Home Assistant hobbyist with help from Claude (Anthropic)
- Inspired by [Posterr](https://github.com/petersem/posterr), which ran my poster display before this card
- Poster artwork comes from your own Plex server, or from [TMDB](https://www.themoviedb.org/) through Radarr. This project is not endorsed or certified by TMDB
- Screenshots use posters from public-domain films: *It's a Wonderful Life* (1946), *Night of the Living Dead* (1968) and *The Ten Commandments* (1923)

## License

MIT, see [LICENSE](LICENSE).
