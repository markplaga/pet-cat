# Pocket kitten
Static files, no build step. `npm start` serves it, `npm test` checks it in a headless browser.

- 1 unit = 10 cm, y up, the cat faces +z and its left is +x. Every bone rests unturned.
- `src/kitten.js` builds the body from smooth shapes (`src/sdf.js`) on `src/skeleton.js`; `src/fur.js` holds the fur, skin and eye shaders.
- `src/rig.js`: a pose is about 60 named numbers with springs; it does leg IK, real steps, tail, gaze, breathing. `src/actions.js`: the tricks. Actions only set targets.
- `src/mind.js`: moods, wandering, attention, hunting the toy. `src/talk.js`: thoughts, understanding and the prompt for Claude. `src/voice.js`: purr and meows, all synthesized.
- `src/world.js`: the places and light. `src/lens.js`: depth of field and tone. `src/app.js`: camera, touch and panels.
- `?fixed` stops automatic quality changes, `?n=` sets the strand count, `window.kitten` is a handle for tests.
- The page must work inside a claude.ai artifact: load nothing from other sites except Google Fonts.
- Models and light data are packed as `.js` with `tools/pack.py`: the artifact host does not give `.glb` or `.bin` files to public visitors.
