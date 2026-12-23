#!/bin/sh
# pip install fonttools brotli
pyftsubset node_modules/@fontsource/tiro-devanagari-marathi/files/tiro-devanagari-marathi-devanagari-400-normal.woff2 \
  --text="नांदेड पुणे मुंबई हैदराबाद समुद्र" --layout-features='*' --flavor=woff2 --output-file=src/fonts/tiro-places.woff2
