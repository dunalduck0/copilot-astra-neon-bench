#!/usr/bin/env bash
# User-level Swift toolchain for WSL/Ubuntu hosts without sudo (used on Windows
# benchmark hosts through the swift.cmd shim; see docs/TOOLCHAINS.md).
# Installs into ~/toolchains: the swift.org tarball, a private sysroot built from
# `apt-get download` packages (no root), and a `swiftw` wrapper.
set -euo pipefail
SWIFT_VERSION="${SWIFT_VERSION:-6.4.4}"
UBUNTU="${UBUNTU:-26.04}"
GCC_MAJOR="${GCC_MAJOR:-15}"
ROOT="$HOME/toolchains"
TAG="swift-${SWIFT_VERSION}-RELEASE"
DIR="$ROOT/${TAG}-ubuntu${UBUNTU}"
mkdir -p "$ROOT" && cd "$ROOT"

if [ ! -x "$DIR/usr/bin/swift" ]; then
  url="https://download.swift.org/swift-${SWIFT_VERSION}-release/ubuntu${UBUNTU//./}/${TAG}/${TAG}-ubuntu${UBUNTU}.tar.gz"
  echo "downloading $url"
  curl -fsSL -o swift.tgz "$url"
  tar xzf swift.tgz && rm swift.tgz
fi

# Private apt state so `apt-get download` works without root.
A="$ROOT/apt"
mkdir -p "$A/state/lists/partial" "$A/cache/archives/partial" "$ROOT/debs"
O=(-o "Dir::State=$A/state" -o "Dir::Cache=$A/cache" -o Debug::NoLocking=1 -o "APT::Sandbox::User=$(id -un)")
apt-get "${O[@]}" update >/dev/null
cd "$ROOT/debs" && rm -f ./*.deb
apt-get "${O[@]}" download libncurses6 libtinfo6 libc6 libc6-dev linux-libc-dev libgcc-s1 "libgcc-${GCC_MAJOR}-dev" "gcc-${GCC_MAJOR}-base" \
  libstdc++6 "libstdc++-${GCC_MAJOR}-dev" libcrypt-dev libcrypt1 zlib1g zlib1g-dev >/dev/null

rm -rf "$ROOT/libroot" "$ROOT/sysroot" && mkdir -p "$ROOT/libroot" "$ROOT/sysroot"
for d in libncurses6_*.deb libtinfo6_*.deb; do dpkg-deb -x "$d" "$ROOT/libroot"; done
for d in *.deb; do dpkg-deb -x "$d" "$ROOT/sysroot"; done
cd "$ROOT/sysroot"
[ -e lib64 ] || ln -s usr/lib64 lib64
[ -e lib ] || ln -s usr/lib lib
ln -sfn "$DIR/usr/lib/swift" usr/lib/swift
ln -sfn "$DIR/usr/lib/swift_static" usr/lib/swift_static

cat > "$ROOT/swiftw" <<EOF
#!/bin/bash
# Swift ${SWIFT_VERSION} with a private sysroot. The native build system supports SDKROOT sysroots.
export LD_LIBRARY_PATH="$ROOT/libroot/usr/lib/x86_64-linux-gnu\${LD_LIBRARY_PATH:+:\$LD_LIBRARY_PATH}"
export SDKROOT="$ROOT/sysroot"
SW="$DIR/usr/bin/swift"
case "\$1" in
  build|test|run)
    if [[ " \$* " != *" --build-system "* ]]; then
      sub="\$1"; shift
      set -o pipefail
      "\$SW" "\$sub" --build-system native "\$@" 2> >(grep -v "'--build-system native' has been deprecated" >&2)
      exit \$?
    fi;;
esac
exec "\$SW" "\$@"
EOF
chmod +x "$ROOT/swiftw"
"$ROOT/swiftw" --version
echo "Add to bench.local.json: { \"toolchains\": { \"swiftWsl\": { \"distro\": \"Ubuntu\", \"swiftBin\": \"$ROOT/swiftw\" } } }"
