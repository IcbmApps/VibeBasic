#!/usr/bin/env bash
# Runs inside the scripts/linux-build container with the tagged source in /src: tests, builds and packages the .deb and
# AppImage into /src/release-files. VERSION and OWNER (uid:gid of the build machine's user) come from the environment.
set -euo pipefail
cd /src
# the files go back to the build machine's user even when a step fails (else the next run cannot remove them)
trap 'chown -R "$OWNER" /src' EXIT
rustup update stable --no-self-update >/dev/null
npm ci
npm test
npx tauri build --bundles deb,appimage
cargo test --manifest-path src-tauri/Cargo.toml

b="${CARGO_TARGET_DIR:-src-tauri/target}/release/bundle"
mkdir -p release-files
# the target cache keeps the bundles of earlier versions: take this version's
cp "$b"/deb/*_"$VERSION"_*.deb "release-files/VibeBasic-$VERSION-linux-x64.deb"
cp "$b"/appimage/*_"$VERSION"_*.AppImage "release-files/VibeBasic-$VERSION-linux-x64.AppImage"
ls -l release-files
