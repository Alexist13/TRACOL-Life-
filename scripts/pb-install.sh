#!/bin/sh
# Télécharge PocketBase (même version que l'image Docker) dans .pb/ pour le développement local.
set -e
PB_VERSION=$(grep '^ARG PB_VERSION=' Dockerfile | cut -d= -f2)
OS=$(uname -s | tr '[:upper:]' '[:lower:]')
case "$(uname -m)" in x86_64) ARCH=amd64 ;; arm64|aarch64) ARCH=arm64 ;; *) echo "Architecture non gérée"; exit 1 ;; esac
mkdir -p .pb
curl -sL -o .pb/pb.zip "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_${OS}_${ARCH}.zip"
unzip -oq .pb/pb.zip pocketbase -d .pb && rm .pb/pb.zip
.pb/pocketbase --version
