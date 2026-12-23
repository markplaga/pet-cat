"""Packs .glb and .bin files under assets/ into script modules, because a claude.ai artifact does not serve those types to public visitors.
Usage: python3 tools/pack.py assets/models/chair.glb ..."""
import base64, pathlib, sys
for f in map(pathlib.Path, sys.argv[1:]):
    f.with_suffix('.js').write_text('export default "' + base64.b64encode(f.read_bytes()).decode() + '";\n'); f.unlink(); print(f)
