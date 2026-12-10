#!/bin/sh
# Easy Cinema Board - local Plex poster cache  (https://github.com/deejay4959/easy-cinema-board)
# Called by the Plex feed (cinema-board-feed-plex.yaml) with the Plex ids on the board.
# Downloads any poster it doesn't have yet into /config/www/cinema-board/
# (served to the card as /local/cinema-board/<id>.jpg), refreshes the date on
# the ones it already has, and deletes posters unused for 30+ days.
# Prints the ids whose poster is on disk, so the feed only points the card at
# files that really exist.

# Reads from secrets.yaml:
#   plex_token: your Plex token                      (required, the feed uses it too)
#   plex_url:   http://192.168.1.50:32400            (your Plex server address; if it's
#               missing, http://127.0.0.1:32400 is tried, which works when Plex runs on
#               the same machine as Home Assistant with host networking)

DIR=/config/www/cinema-board
SECRETS=/config/secrets.yaml
# Posters are saved at up to 1000x1500 and never enlarged: a poster that's small in Plex stays
# small on disk, so the card can tell it's low resolution and use TMDB's copy instead.
# (Up to 1.3.1 every poster was stretched to 500x750, which made small ones look grainy.)
WIDTH=1000
HEIGHT=1500
CACHE_VERSION=2   # bump to re-download every saved poster once
MAX_SECONDS=45   # HA stops shell commands at 60s; the rest is picked up next refresh

secret() { sed -n "s/^$1:[[:space:]]*//p" "$SECRETS" | head -n 1 | sed 's/[[:space:]]#.*$//' | tr -d "\"' \r"; }
TOKEN=$(secret plex_token)
PLEX=$(secret plex_url)
PLEX=${PLEX:-http://127.0.0.1:32400}
PLEX=${PLEX%/}
if [ -z "$TOKEN" ]; then
  echo "plex_token not found in $SECRETS" >&2
  exit 1
fi

mkdir -p "$DIR"
# First run after an update that changed the poster size: clear the old saved posters so
# they're downloaded again at the new size (the board uses Plex/TMDB for them meanwhile).
if [ "$(cat "$DIR/.cache-version" 2>/dev/null)" != "$CACHE_VERSION" ]; then
  rm -f "$DIR"/*.jpg "$DIR"/*.jpg.tmp
  echo "$CACHE_VERSION" > "$DIR/.cache-version"
fi
START=$(date +%s)
HAVE=""
GOT=0
FAIL=0

for id in "$@"; do
  case "$id" in ''|*[!0-9]*) continue ;; esac
  f="$DIR/$id.jpg"
  if [ ! -s "$f" ]; then
    [ $(( $(date +%s) - START )) -ge $MAX_SECONDS ] && continue
    url="$PLEX/photo/:/transcode?width=$WIDTH&height=$HEIGHT&minSize=1&upscale=0&url=%2Flibrary%2Fmetadata%2F$id%2Fthumb&X-Plex-Token=$TOKEN"
    if curl -sf --max-time 8 -o "$f.tmp" "$url" && [ -s "$f.tmp" ]; then
      mv "$f.tmp" "$f"
      GOT=$((GOT + 1))
    else
      rm -f "$f.tmp"
      FAIL=$((FAIL + 1))
      continue
    fi
  else
    touch "$f"
  fi
  HAVE="$HAVE $id"
done

find "$DIR" -name '*.jpg' -type f -mtime +30 -delete 2>/dev/null

echo "downloaded=$GOT failed=$FAIL" >&2
echo $HAVE
