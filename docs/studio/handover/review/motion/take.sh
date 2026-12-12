#!/usr/bin/env bash
set -e
d=$1
tag=$2
driver=${3:-swift}
log=".cache/studio/film-$tag-$d.log"
GPU="$driver" node .cache/studio/motion.mjs "$tag" all 768 "$d" >"$log" 2>&1
ffmpeg -y -loglevel error -framerate 24 -i ".cache/studio/motion-$tag/$d-%03d.png" -an -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags faststart -threads 2 ".cache/studio/$tag-$d.mp4" >>"$log" 2>&1
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,duration,nb_frames -of json ".cache/studio/$tag-$d.mp4"
