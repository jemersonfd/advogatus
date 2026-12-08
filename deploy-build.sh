#!/bin/bash
set -e
# Remove Turbopack dev cache (can reach 4+ GB) before the production build
rm -rf .next/dev
npm run build
