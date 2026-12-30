#!/usr/bin/env bash
# Gets what the game needs on Linux and Windows and a Mac brings along: a window, letters, sound and picture files.
# It goes to apps/desktop/client/native. Every download is pinned.
set -euo pipefail
cd "$(dirname "$0")/.."
SDL=3.4.22 HARFBUZZ=15.2.0
MINIAUDIO=877ea4a7c2601c7b0f2a44e83dfac42e6470fea6 STB=21866938dc8288aec83f31bb02e655a0d3847cd7
TO="$PWD/client/native"
STAMP="$SDL $HARFBUZZ $MINIAUDIO $STB $(uname -sm)"
[[ "$(cat "$TO/stamp" 2>/dev/null)" == "$STAMP" ]] && exit 0

WORK="$(mktemp -d "${TMPDIR:-/tmp}/tyrants-native.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
rm -rf "$TO"
mkdir -p "$TO/include" "$TO/lib" "$TO/licences"
TAR=tar
[[ "$(uname -s)" == MINGW* ]] && TAR="$SYSTEMROOT/System32/tar.exe" # that of Git Bash does not know every kind
get() { # address, sha256, name
  curl -fsSL --retry 3 --proto '=https' --tlsv1.2 -o "$WORK/$3" "$1"
  if command -v sha256sum >/dev/null; then echo "$2  $WORK/$3" | sha256sum -c - >/dev/null; else echo "$2  $WORK/$3" | shasum -a 256 -c - >/dev/null; fi
}
get "https://raw.githubusercontent.com/mackron/miniaudio/$MINIAUDIO/miniaudio.h" 6b376c7fbb1352ba1e0e432ab66069b335ea9405e45cb6c30b97ef0f3c9c3e0e miniaudio.h
get "https://raw.githubusercontent.com/nothings/stb/$STB/stb_image.h" dfc2aadda6295f67f677587773f25e5bf8c8ad427ed0db7c518525c91e72e020 stb_image.h
get "https://raw.githubusercontent.com/nothings/stb/$STB/stb_image_write.h" 5d89edc8bffd848f3e138b2a1dbec67aadbed591894bde16ade7c83dc233af9b stb_image_write.h
cp "$WORK"/*.h "$TO/include"
tail -45 "$WORK/miniaudio.h" >"$TO/licences/miniaudio.txt"
tail -40 "$WORK/stb_image.h" >"$TO/licences/stb.txt"

# one file, without the C++ library
get "https://github.com/harfbuzz/harfbuzz/releases/download/$HARFBUZZ/harfbuzz-$HARFBUZZ.tar.xz" e2ec49090744383cdbe7df808c1cedaafba06a97be8dc4211fe546ba585f12cb harfbuzz.tar.xz
(cd "$WORK" && "$TAR" -xf harfbuzz.tar.xz)
mkdir -p "$TO/include/harfbuzz"
cp "$WORK/harfbuzz-$HARFBUZZ"/src/hb*.h "$TO/include/harfbuzz"
cp "$WORK/harfbuzz-$HARFBUZZ/COPYING" "$TO/licences/harfbuzz.txt"
# The headers of Visual Studio ask for a newer Clang than the one beside them, but this needs nothing new of them.
clang++ -std=c++17 -O2 -D_ALLOW_COMPILER_AND_STL_VERSION_MISMATCH -fno-exceptions -fno-rtti -fno-threadsafe-statics -DNDEBUG -DHB_NO_MT -w -c "$WORK/harfbuzz-$HARFBUZZ/src/harfbuzz.cc" -o "$WORK/harfbuzz.o"

get "https://github.com/libsdl-org/SDL/releases/download/release-$SDL/SDL3-$SDL.tar.gz" 60311d7eb782ba4db8dcf29c01c25e04071973a464a31dd96016dcdbe3ec9427 sdl.tar.gz
(cd "$WORK" && "$TAR" -xf sdl.tar.gz)
MORE=()
if [[ "$(uname -s)" == MINGW* ]]; then
  llvm-ar rcs "$TO/lib/harfbuzz.lib" "$WORK/harfbuzz.o"
  MORE=(-G Ninja -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded)
else
  ar rcs "$TO/lib/libharfbuzz.a" "$WORK/harfbuzz.o"
fi
# Sound comes from miniaudio, and the picture from OpenGL. With XInput a click arrives twice under some window managers of Linux.
try() { "$@" >"$WORK/log" 2>&1 || { tail -40 "$WORK/log" >&2; exit 1; }; }
try cmake -S "$WORK/SDL3-$SDL" -B "$WORK/sdl" ${MORE[@]+"${MORE[@]}"} -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$WORK/out" -DCMAKE_C_COMPILER=clang -DSDL_SHARED=OFF -DSDL_STATIC=ON -DSDL_TESTS=OFF -DSDL_EXAMPLES=OFF \
  -DSDL_X11_XINPUT=OFF -DSDL_AUDIO=OFF -DSDL_GPU=OFF -DSDL_RENDER=OFF -DSDL_CAMERA=OFF -DSDL_JOYSTICK=OFF -DSDL_HAPTIC=OFF -DSDL_HIDAPI=OFF -DSDL_SENSOR=OFF
try cmake --build "$WORK/sdl" --parallel "$(getconf _NPROCESSORS_ONLN 2>/dev/null || nproc)" --target install
cp -R "$WORK/out/include/SDL3" "$TO/include"
if [[ "$(uname -s)" == MINGW* ]]; then cp "$WORK/out/lib/SDL3-static.lib" "$TO/lib/SDL3.lib"; else cp "$WORK/out/lib/libSDL3.a" "$TO/lib"; fi
cp "$WORK/SDL3-$SDL/LICENSE.txt" "$TO/licences/sdl.txt"
echo "$STAMP" >"$TO/stamp"
echo "Made apps/desktop/client/native"
