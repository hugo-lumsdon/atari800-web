#!/usr/bin/env bash
# Run inside the same SDK container as build.sh. No SDL window or user ROMs.
set -euo pipefail
source versions.env
out=${1:?output directory required}
mkdir -p .cache "$out"
archive=".cache/altirra-$ALTIRRA_COMMIT-src.tgz"
work=$(mktemp -d .cache/altirra.XXXXXX)
trap 'rm -rf "$work"' EXIT
if [[ ! -f "$archive" ]]; then
  curl -fL --retry 3 "https://codeload.github.com/ilmenit/AltirraSDL/tar.gz/$ALTIRRA_COMMIT" -o "$work/source"
  echo "$ALTIRRA_SHA256  $work/source" | sha256sum -c -
  mv "$work/source" "$archive"
fi
echo "$ALTIRRA_SHA256  $archive" | sha256sum -c -
tar xzf "$archive" --strip-components=1 -C "$work"
patch -d "$work" -p1 --fuzz=0 < src/altirra.patch
cp src/altirra.inc "$work/src/AltirraLibretro/"
emcmake cmake -S "$work" -B "$work/out" -DCMAKE_BUILD_TYPE=Release \
  -DALTIRRA_WASM=ON -DALTIRRA_LIBRETRO=ON -DALTIRRA_SDL3=OFF -DALTIRRA_LIBRETRO_NO_SDL3=ON
cmake --build "$work/out" --target AltirraLibretro -j"${JOBS:-4}"
cp "$work"/out/src/AltirraLibretro/altirra.{mjs,wasm} "$out/"
cp "$work/LICENSE" "$out/AltirraSDL-LICENSE"
# Provide the exact source, modifications and build recipe on the same host.
tar czf "$out/emulator-source.tgz" "$archive" ".cache/atari800-$ATARI800_VERSION-src.tgz" src/altirra.{inc,patch} versions.env build-altirra.sh build.sh src/player.c web LICENSE README.md
