#!/usr/bin/env bash
# Сборка фонового видео для героя + загрузка фото.
# Источник видео: Mixkit (Mixkit License — бесплатно, в т.ч. для коммерции, без указания автора).
# Источник фото: Unsplash (Unsplash License — бесплатно, указание автора желательно).
#
# Запуск:  bash scripts/build-hero-media.sh
# Нужны:   curl, ffmpeg (с libvpx-vp9 и libx264). Сложение таймкодов считает awk
#          (в исходном плане был bc; в Git Bash на Windows bc часто нет, формула та же).
# Результат: public/media/hero.webm, hero-mobile.webm, hero.mp4 (запасной), hero-poster.jpg, photos/*.jpg
#
# Сюжет (≈18 с, бесконечная бесшовная петля):
#   1. Здание снаружи — студенты идут ко входу       (Mixkit 4519)
#   2. Коридор с кирпичными арками                     (Mixkit 28320)
#   3. Коридор библиотеки / читальный зал              (Mixkit 21589)
#   4. Занятие: аудитория, преподаватель и слушатели   (Mixkit 48165)
#   5. Преподаватель у доски                           (Mixkit 4623)
#   → плавный переход обратно в кадр 1

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/.media-src"          # исходники (не коммитить)
OUT="$ROOT/public/media"
mkdir -p "$SRC" "$OUT/photos"

# id : длительность фрагмента (с) : смещение начала внутри ролика (с)
CLIPS=(
  "4519:4.5:1"
  "28320:4:1"
  "21589:3.5:1"
  "48165:4:1"
  "4623:4:1"
)
FADE=0.8      # длительность перехода между сценами
W=1280; H=720; FPS=25

add() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.4f", a + b}'; }
sub() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.4f", a - b}'; }

# ---------- 1. Загрузка видео ----------
for c in "${CLIPS[@]}"; do
  id="${c%%:*}"
  f="$SRC/$id.mp4"
  [[ -s "$f" ]] && continue
  for q in 1080 720 360; do
    if curl -fL --retry 3 --retry-delay 2 -A "Mozilla/5.0" "https://assets.mixkit.co/videos/$id/$id-$q.mp4" -o "$f"; then
      echo "✓ $id ($q p)"; break
    fi
    rm -f "$f"
  done
  [[ -s "$f" ]] || { echo "✗ Не удалось скачать $id — скачайте вручную со страницы mixkit.co и положите в $f"; exit 1; }
done

# ---------- 2. Монтаж с бесшовной петлёй ----------
# Первую сцену режем на «хвост» (FADE..конец) и «голову» (0..FADE).
# Видео начинается с хвоста, а заканчивается переходом в голову —
# последний кадр совпадает с первым, поэтому петля без скачка.
GRADE="eq=saturation=0.82:contrast=1.04,colorbalance=rs=0.03:bs=-0.03"   # приглушённый тёплый тон под палитру сайта
NORM="scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${FPS},${GRADE},format=yuv420p,setsar=1"

inputs=(); filters=""; n=0
for c in "${CLIPS[@]}"; do
  IFS=: read -r id dur ss <<<"$c"
  inputs+=(-i "$SRC/$id.mp4")
done

# сцена 0: хвост и голова
IFS=: read -r id0 dur0 ss0 <<<"${CLIPS[0]}"
filters+="[0:v]trim=start=${ss0}:duration=${dur0},setpts=PTS-STARTPTS,${NORM},split=2[a0][b0];"
filters+="[a0]trim=start=${FADE},setpts=PTS-STARTPTS[s0];"
filters+="[b0]trim=end=${FADE},setpts=PTS-STARTPTS[head];"
for ((i=1; i<${#CLIPS[@]}; i++)); do
  IFS=: read -r id dur ss <<<"${CLIPS[$i]}"
  filters+="[$i:v]trim=start=${ss}:duration=${dur},setpts=PTS-STARTPTS,${NORM}[s$i];"
done

# цепочка xfade
prev="s0"
offset="$(sub "$(sub "$dur0" "$FADE")" "$FADE")"
for ((i=1; i<${#CLIPS[@]}; i++)); do
  IFS=: read -r id dur ss <<<"${CLIPS[$i]}"
  filters+="[$prev][s$i]xfade=transition=fade:duration=${FADE}:offset=${offset}[x$i];"
  prev="x$i"
  offset="$(sub "$(add "$offset" "$dur")" "$FADE")"
done
filters+="[$prev][head]xfade=transition=fade:duration=${FADE}:offset=${offset}[v]"

ffmpeg -y -loglevel error "${inputs[@]}" -filter_complex "$filters" -map "[v]" -an \
  -c:v libx264 -preset veryfast -crf 16 "$SRC/master.mp4"
echo "✓ Монтаж: $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$SRC/master.mp4") с"

# ---------- 3. Кодирование ----------
# Десктоп: VP9 WebM 1280×720, без звука
ffmpeg -y -loglevel error -i "$SRC/master.mp4" -an \
  -c:v libvpx-vp9 -crf 38 -b:v 0 -row-mt 1 -deadline good -cpu-used 4 -g 125 \
  "$OUT/hero.webm"
# Мобильный: 854×480
ffmpeg -y -loglevel error -i "$SRC/master.mp4" -an -vf scale=854:480 \
  -c:v libvpx-vp9 -crf 40 -b:v 0 -row-mt 1 -deadline good -cpu-used 4 -g 125 \
  "$OUT/hero-mobile.webm"
# Запасной MP4 для старых Safari
ffmpeg -y -loglevel error -i "$SRC/master.mp4" -an \
  -c:v libx264 -preset veryfast -crf 28 -movflags +faststart -pix_fmt yuv420p \
  "$OUT/hero.mp4"
# Постер (первый кадр = кадр петли)
ffmpeg -y -loglevel error -i "$SRC/master.mp4" -frames:v 1 -q:v 3 "$OUT/hero-poster.jpg"

ls -lh "$OUT"/hero*

# ---------- 4. Фото (Unsplash, автор Vitaly Gariev) ----------
PHOTOS=(
  "nrE0LK_qN7E:lecture-hall"
  "vyuiyIyboc0:lesson-discussion"
  "14jNrPntbgk:teacher-classroom"
  "8c0ndhIXDzQ:students-listening"
)
for p in "${PHOTOS[@]}"; do
  id="${p%%:*}"; name="${p##*:}"
  raw="$SRC/$name.jpg"
  [[ -s "$raw" ]] || curl -fL --retry 3 --retry-delay 2 -A "Mozilla/5.0" "https://unsplash.com/photos/$id/download?force=true&w=2000" -o "$raw" \
    || { echo "✗ Фото $id — скачайте вручную: https://unsplash.com/photos/$id"; continue; }
  # 1600 px по длинной стороне, тот же тёплый приглушённый тон
  ffmpeg -y -loglevel error -i "$raw" -vf "scale='min(1600,iw)':-2,${GRADE}" -q:v 4 "$OUT/photos/$name.jpg"
  echo "✓ фото $name"
done

echo "Готово → $OUT"
