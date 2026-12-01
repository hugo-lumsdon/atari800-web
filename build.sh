#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
source versions.env
if [[ ${1:-} != --inside ]]; then
  exec docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/project" -w /project \
    "emscripten/emsdk:$EMSDK_VERSION" bash ./build.sh --inside
fi
cache=.cache
mkdir -p "$cache" dist
archive="atari800-$ATARI800_VERSION-src.tgz"
tag="ATARI800_${ATARI800_VERSION//./_}"
if [[ ! -f "$cache/$archive" ]]; then
  tmp=$(mktemp "$cache/download.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  curl --fail --location --retry 3 "https://github.com/atari800/atari800/releases/download/$tag/$archive" -o "$tmp"
  echo "$ATARI800_SHA256  $tmp" | sha256sum -c -
  mv "$tmp" "$cache/$archive"
fi
echo "$ATARI800_SHA256  $cache/$archive" | sha256sum -c -
work=$(mktemp -d "$cache/build.XXXXXX")
trap 'rm -rf "$work"' EXIT
tar xzf "$cache/$archive" --strip-components=1 -C "$work"
(
  cd "$work"
  CONFIG_SHELL=/bin/bash emconfigure bash ./configure --host=wasm32-unknown-emscripten --target=libatari800 --disable-unalignedwords --disable-netsio --disable-riodevice
  emmake make CFLAGS="-O2" -C src -j"$(nproc)" libatari800.a
)
mkdir "$work/out"
emcc -O2 --no-entry -I"$work/src" src/player.c "$work/src/libatari800.a" \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web -sFORCE_FILESYSTEM=1 \
  -sEXPORTED_RUNTIME_METHODS=FS,HEAPU8,HEAP32 \
  -sEXPORTED_FUNCTIONS=_boot,_step,_palette,_libatari800_get_screen_ptr,_libatari800_get_fps,_libatari800_get_sound_buffer,_libatari800_get_sound_buffer_len,_libatari800_get_sound_frequency,_libatari800_get_num_sound_channels,_libatari800_get_sound_sample_size \
  -o "$work/out/atari800.mjs"
cp web/* "$work/out/"
cp "$work/COPYING" "$work/out/Atari800-LICENSE"
cp "$work/emuos/LICENSE" "$work/out/Altirra-LICENSE"
cp "$work/out/"* dist/
