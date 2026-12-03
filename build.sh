#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
source versions.env
revision=${PLAYER_REVISION:-$(git rev-parse HEAD 2>/dev/null || true)}

# Use the same compiler locally and in GitHub Actions.
if [[ ${1:-} != --inside ]]; then
  exec docker run --rm -e PLAYER_REVISION="$revision" --user "$(id -u):$(id -g)" -v "$PWD:/project" -w /project \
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

# Build upstream in a temporary tree and keep the verified download for later runs.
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
  -sEXPORTED_FUNCTIONS=_boot,_step,_palette,_drive_power,_libatari800_get_screen_ptr,_libatari800_get_fps,_libatari800_get_sound_buffer,_libatari800_get_sound_buffer_len,_libatari800_get_sound_frequency,_libatari800_get_num_sound_channels,_libatari800_get_sound_sample_size \
  -o "$work/out/atari800.mjs"
cp -R web/. "$work/out/"
cp artwork/equipment/README.md "$work/out/EQUIPMENT-CREDITS.md"
# Version the browser module graph together so cached releases cannot mix ABIs.
(
  cd "$work/out"
  # Every ES module must resolve siblings from the same release, including cached loads.
  sed -i "s/BUILD_REVISION/$revision/g" index.html
  modules=(*.mjs)
  stamp=$(sha256sum atari800.wasm console.css "${modules[@]}" | sha256sum | cut -c1-16)
  for module in "${modules[@]}"; do
    for dependency in "${modules[@]}" atari800.wasm; do
      stem=${dependency%.*}
      extension=${dependency##*.}
      sed -i "s/${stem}\.${extension}/${stem}-$stamp.${extension}/g" "$module"
    done
    mv "$module" "${module%.mjs}-$stamp.mjs"
  done
  mv atari800.wasm "atari800-$stamp.wasm"
  mv console.css "console-$stamp.css"
  sed -i "s/player\.mjs/player-$stamp.mjs/g;s/console\.css/console-$stamp.css/g" index.html
)
cp "$work/COPYING" "$work/out/Atari800-LICENSE"
cp "$work/emuos/LICENSE" "$work/out/Altirra-LICENSE"
# Publish only this build's assets: retired flattened photos and old module
# hashes must not linger in the hosted artifact after a component migration.
rm -rf dist
mv "$work/out" dist
