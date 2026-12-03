#!/bin/sh
# Assemble index.html from src/ (three.js r128 from cdnjs)
cd "$(dirname "$0")"
{ cat src/shell.html
  echo '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
  echo '<script>'; cat src/eras.js src/world.js; echo '</script>'; } > index.html
