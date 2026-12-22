# Skywake navigator — the player character

Status: **live player asset, under review.** `client/assets/player-character/navigator-meshy.glb`
is the male asset rendered by `client/player-character.js`. The female choice uses
`client/assets/player-character/navigator-female.glb` with the same rig and animation contract. The
procedural `buildPirate` in `client/models.js` is still in the tree as the fallback that shows
while the GLB loads (or forever if it cannot load) and as the comparison model in the studio.
This document describes what is built, what is verified and how, and what still looks wrong.

## Female navigator variant

The female navigator has her own Meshy 7 mesh and 2K atlas, generated from four imagegen concept
plates of one female captain. She keeps the navy and coral crew uniform but has a clean-shaven
feminine face, tailored coat, and short wavy hair tied back under the tricorn with loose cheek
locks. Meshy did not retain the concept's long ponytail. Her body and
the female mermaid's upper body use the same `navigator-female.glb`; the existing legs are trimmed
by the mermaid renderer. The male GLB and its original manifest remain independent.

The lobby offers male and female choices. The selected character travels in game snapshots so
other players see the same variant, and reconnecting with the saved session keeps the authorized
choice. The character studio can open the female pirate directly at
`/character-studio.html?character=female` or her mermaid form at
`/character-studio.html?character=female&preview=mermaid`.

`tools/meshy/female-tasks.json` records the Meshy mesh, rig, and idle task IDs. Once those task
downloads are available, `tools/meshy/build_female.ps1` rebuilds the shipped GLB and measured
`female-manifest.json` through the same `albedo.py` and `build_navigator.py` used by the male.
The tracked `tools/meshy/plates/navigator-female-front.png` supplies clean cheek and chin skin,
leaving eyes, nose and lips aligned to the geometry. Sampling stays inside those skin patches so
the concept's hair and neck shadows cannot project onto the jaw as a beard. The repair includes
the jaw underside and UV chart gutters. Her procedural loading/failure fallback also omits the
male moustache, both on land and while swimming. Back/side source plates are ignored QA artifacts
in `.qa/female-character/`; the task IDs identify Meshy's generated inputs. Beard-repair close-ups
are in `.qa/female-no-beard/`; geometry, rig and animation buffers are unchanged by this repair.
The build also averages split normals at duplicate coordinates on forward facial skin only,
keeping the coat and hat creases intact.
Meshy painted her coat at about half the brightness of his, so at gameplay distance she read as
black beside him. `tools/meshy/grade_coat.mjs`, the build's last step before the manifest, scales
only her untinted navy texels so the two atlases share one median navy (sRGB 35, 42, 66). It
changes nothing on a second run, and `test/female-character.test.js` compares the two atlases.
The crew's coral accent is stored in the embedded RGBA albedo's alpha channel and marked with
`crewMask: "baseColorAlpha"` and `crewReference` on the opaque material, matching the male shader.
`test/female-character.test.js` checks the binary rig, sockets, clips, skinned mesh, dimensions,
embedded texture, real crew-mask coverage, and clean, untinted skin below the lower lip.
`test/character-variants.test.js` also checks that both female fallbacks omit facial hair while
the male keeps his moustache. The GLB has 40,918 triangles, 29 joints, one 2048² RGBA atlas and
three clips; `female-manifest.json` records its current size and hash. Visual residuals
are loose side locks at the cheek, softly baked collar flecks, and the shorter tied
hair silhouette. The concept's long ponytail was deliberately not added as lower-detail geometry.
Browser acceptance covered the female lobby choice, another player's snapshot, reconnect
preservation, mermaid preview, and a live shore-to-reef dive/swim/sprint/scatter/return route.
Glider grips and all five weapon rigs were inspected; the browser run reported no console or page
errors. To repeat the selection and studio capture against an isolated server on port 3401:

```powershell
node tools/qa/characters/capture.mjs --origin http://127.0.0.1:3401 --out .qa/female-character/browser-acceptance
```

## What this is

An original pirate character, "the Skywake navigator": a Gemini-painted concept (four A-pose
plates: front, back, left, right) turned into a mesh and texture by Meshy 7 multi-image-to-3D,
auto-rigged by Meshy, cleaned up and merged in Blender 5.2.1, with a numpy albedo pass for the
coat back and the crew-colour mask. Every step is a script in `tools/meshy/` plus recorded Meshy
task ids (listed in `client/assets/player-character/manifest.json` under `meshyTasks`); nothing
in the shipped asset is hand-edited.

It is not a bought pack and it is not a MakeHuman derivative: the earlier Blender-generated
prototype (`hero.glb`, its generator and the pinned CC0 anatomy input) was removed once this
asset replaced it; its history is in git.

## Pipeline (`tools/meshy/`)

| Step | Script | Input → output |
|---|---|---|
| Concept plates | `generate.mjs`, `views.mjs`, `prompts.json` | Gemini `gemini-3-pro-image` (key `GEMINI_API_KEY`) → four 2K plates of candidate A "Captain" |
| Mesh + texture | `meshy.mjs m2m` | plates → Meshy 7 multi-image-to-3D (ultra, A-pose, 40k tris, 2K albedo, no PBR) |
| Rig + clips | `meshy.mjs rig`, `meshy.mjs anim` | m2m task → rigged GLB with walking/running; idle from the library (action 0) |
| Albedo pass | `albedo.py` | rigged GLB + Meshy albedo + back plate → RGBA atlas with the coat back repainted and the crew mask in alpha, plus a JSON sidecar with the reference coral |
| Merge | `build_navigator.py` (Blender headless) | rig + three clip GLBs + RGBA atlas → one GLB: proportions, sockets, clips as NLA tracks, −Z forward, 2.75 m |
| Manifest | `manifest.mjs` | shipped GLB bytes → `manifest.json` (measured, not copied from inputs) |
| Checks | `glb_dump.mjs`, `inspect_glb.py`, `render_glb.py` | structure dumps and Blender turntable renders |

The exact build that ships:

```
python tools/meshy/albedo.py --glb <rig>/result.rigged_character_glb_url.glb \
    --albedo <m2m>/texture_urls.0.base_color.png --back <plates>/navigator-a-back.jpg \
    --out <scratch>/navigator_albedo.png --sidecar <scratch>/navigator_albedo.json
"C:/Apps/Blender/blender.exe" --background --factory-startup --python-exit-code 1 \
    --python tools/meshy/build_navigator.py -- \
    --rig <rig>/result.rigged_character_glb_url.glb \
    --clip idle=<anim-idle>/result.animation_glb_url.glb \
    --clip walk=<rig>/result.basic_animations.walking_glb_url.glb \
    --clip run=<rig>/result.basic_animations.running_glb_url.glb \
    --albedo <scratch>/navigator_albedo.png --sidecar <scratch>/navigator_albedo.json \
    --head 1.38 --hands 1.25 --feet 1.2 --torso 1.14 \
    --out client/assets/player-character/navigator-meshy.glb
node tools/meshy/manifest.mjs
```

`meshy.mjs` reads `MESHY_API_KEY` from the environment or, failing that, the key registered for
the Meshy MCP server in `~/.claude.json`; it never prints it. Meshy task downloads expire after a
few days, so the originals must be re-downloaded from the recorded task ids
(`node tools/meshy/meshy.mjs download <kind> <id> <dir>`) before a rebuild.

### What the Blender merge does to Meshy's export

Meshy's rigged GLB needs the same cleanup every time: the armature comes in at 0.01 scale with
centimetre bones (the mesh data is already metres), a helper Icosphere is included, the albedo is
wired into emission (unlit in three.js), the importer parks the static clip in an NLA track, and
the leaf bones (hands, toes, head_end) have meaningless tail lengths. `build_navigator.py` bakes
the scale into bones, clip location curves and vertices, deletes the junk, strips emission, spins
the root half a turn to face −Z, scales to 2.75 m with the soles on y = 0, adds the five socket
bones with fixed metre offsets along real bone pairs, gathers the clips as NLA tracks and exports.

**Proportions.** The chunky adventure look is pushed by scaling vertices, not bones: each vertex
moves about a pivot (chin line for the head, wrist for the hands, sole for the boots, spine for
torso width) by `1 + (factor − 1) × skin weight`. No bone or clip changes, so every Meshy/Mixamo
clip still applies. Shipped factors: head ×1.38, hands ×1.25, feet ×1.2, torso width ×1.14
(depth ×1.084). Stronger head factors start to stretch the neck blend and were not used.

**Coat back.** Meshy lost the vent, the coral lining and the back belt tab. `albedo.py` projects
the back plate orthographically onto back-facing coat texels (region |x| < 0.22 m, 0.62–1.33 m up,
normal facing +Z in Meshy's frame), classifies each plate pixel as coat blue, coral or gold, and
paints it with the atlas's own colour for that class (the texel's existing blue, the front lapels'
measured coral, the front piping's measured gold) modulated by the plate's relative shading. A
Meshy retexture with the four plates (10 credits, task `01a091d8-…`) was tried first: it recovered
the belt tab but not the vent or lining, so the projection is what ships.

**Crew colour.** The coral lapels, cuffs, collar, sash and lining are one atlas. `albedo.py`
classifies coral texels by chromaticity (red/green and green/blue ratios, saturation, value),
excludes face and hand texels by skin weight (so lips and skin never tint), cleans and feathers
the mask, grows it into the chart gutters, and stores it in the PNG alpha channel. The material
stays `OPAQUE`; its extras carry `crewMask: "baseColorAlpha"` and `crewReference`, the measured
mean coral. The runtime shader (`installCrewTint`) computes
`mix(albedo, clamp(albedo / reference × tint), alpha)` per texel, so the painted shading survives
and each player's material clone has its own tint uniform. The headband, brass buttons and ivory
piping are deliberately outside the mask.

## Asset contract (`test/player-character.test.js`, 12 tests)

The contract was revised from the Blender prototype's 20 renamed bones to Meshy's skeleton, on
purpose: keeping the Mixamo names keeps every Meshy/Mixamo library clip retargetable for free,
and the runtime does not need renamed bones. The test file has its own glTF-binary reader and PNG
decoder and imports nothing from the runtime or the tools. Every exact number was measured from
the shipped bytes; `manifest.json` is cross-checked against those measurements.

- **Container and identity**: valid GLB, JSON+BIN account for every byte, 6,553,672 bytes,
  SHA-256 `73230004…57a04666`, ≤ 8 MiB.
- **Scene**: one root `SkywakeNavigator` rotated a half turn about Y (Meshy faces +Z; the game
  faces −Z) with uniform scale 1.4843; one skin; one skinned mesh node.
- **Skeleton**: exactly 29 joints = Meshy's 24 (`Hips`, `Spine02→Spine01→Spine`, `neck`, `Head`,
  `head_end`, `headfront`, `Left/RightShoulder/Arm/ForeArm/Hand`,
  `Left/RightUpLeg/Leg/Foot/ToeBase`) plus the five sockets, no duplicates; the 16 bones the
  runtime drives must be present.
- **Sockets**: `weapon_grip.L/R` and `glider_grip.L/R` are leaf joints directly under
  `LeftHand`/`RightHand`, `stow_back` directly under `Spine`, each proven by walking the node
  ancestry, carrying zero skin weight. Note that three.js's `GLTFLoader` strips the dot from node
  names (`weapon_gripL`), which the runtime accounts for.
- **Geometry**: one TRIANGLES primitive, 41,357 triangles (≤ 50,000), finite positions, normals
  and in-range UVs, fully skinned; weights in [0,1] summing to 1 within 2e-3, > 25 % of vertices
  blending two or more joints.
- **Material**: exactly one, `navigator`, `OPAQUE`, textured, metallic 0, no emissive texture,
  extras `crewMask = "baseColorAlpha"` and `crewReference` within 0.01 of the measured
  (0.698, 0.398, 0.352).
- **Texture**: exactly one embedded 2048² 8-bit **RGBA** PNG (decoded in the test) whose alpha is
  a sparse mask covering 3–15 % of the atlas (measured 6.8 %) with feathering only at edges;
  22,369,620 decoded mip bytes (≤ 32 MiB).
- **Clips**: exactly `idle` (4.033 s), `walk` (1.067 s), `run` (0.667 s); each keys all 29 joints
  on translation, rotation and scale (87 channels), finite and time-ordered, with real rotation.
- **Bounds and facing**: soles on y = 0 within 2 cm, 2.65–2.9 m tall, A-pose centred on X with a
  1.3–1.7 m span; from the rest skeleton (own quaternion math) the stow socket is behind the
  spine (+Z), `headfront` is in front of the head (−Z), the left hand is on −X.
- **Export hygiene**: no cameras or lights; `extensionsRequired` empty; only
  `KHR_materials_specular` and `KHR_materials_ior` used (Blender's Principled export; supported
  by three r180), nothing needing a decoder.
- **Manifest drift**: joints, materials, clip channel/sampler counts, socket ancestry, bounds,
  triangle count, the tint convention and the image channel count all agree with the bytes.

Run with `node --test test/player-character.test.js`; it is part of `npm test`.

## Runtime (`client/player-character.js`)

`buildPlayerCharacter(palette, color)` returns the same object shape as `buildPirate`
(`group`, `animate(time, speed, player, pose)`, `fire(weapon)`, `getMuzzle(target)`) so
`client/world.js` only changed its import. Inside:

- The GLB is fetched once per page (`loadNavigatorAsset`), its geometry and texture flagged
  `userData.shared` so `world.js`'s `disposeObject` never frees them when one pirate leaves.
  Each pirate is a `SkeletonUtils.clone` with its own material clone and tint uniform
  (`utils/SkeletonUtils.js` was added to the server's served three addons).
- `client/main.js` calls `preloadPlayerCharacters` on the welcome screen (chosen pirate first,
  then the other one and the guns). An asset already in memory is attached synchronously, so
  boarding, diving and returning to shore never flash the stand-in. Only while a first download
  is still running, or if loading or rig lookup fails, is the procedural pirate shown; the swap
  happens in place and is logged once. In Node (tests) the loader never starts.
- The atlases pack hundreds of charts with no gutter, so distant mip levels bled gold piping into
  the navy as flecks. The crew-tint shader samples 1.5 mip levels sharper (`CREW_LOD_BIAS`) with
  8x anisotropy.
- Locomotion: an `AnimationMixer` blends idle / walk / run by speed (full walking pose by
  2 m/s, run cross-fades over 3–6.5 m/s). Walk and run share a continuous phase, sampling from
  the first authored key at 1/30 s to the closing key so there is no held frame at each loop.
  Cadence uses 3.4 game metres per walk cycle and 5.4 per run cycle, capped at 2.1 cycles/s:
  about three footfalls/s at the normal 8 m/s and four at the 11 m/s sprint. This prioritizes
  readable motion at the game's exaggerated travel speeds; it is not foot-locking IK.
  Stopping, mounting a cannon, gliding and being downed stop the cycle and fade to idle.
  Idle runs on the clock. Meshy's library idle is a look-around that turns the hips
  54° and the head 56°, so it plays at a quarter of its motion against a hold pose built from its
  own first frame: the pirate keeps facing its aim with breathing and small glances (measured
  head travel 16 cm, shoulder travel 15 cm per loop, down from about 54 cm). Remote players get
  their speed from the interpolation layer exactly as before.
- Every hand target is `buildPirate`'s: the `WEAPON_HANDLING` stances, `sampleReloadAnimation`
  strokes, recoil, the glider grips at (±.70, 2.29, −.17) and the mounted cannon rails. The
  weapon rig lives in a "torso" group placed so the navigator's shoulders sit at the procedural
  shoulder line; stances are pulled toward that line by the arm-reach ratio (0.74 m navigator vs
  1.09 m procedural, depth kept at 90 %) and the same reach clamp nudges the gun into range. The
  guns are drawn at 0.78 scale for this character; muzzle sockets scale with them. During
  locomotion the torso's weapon frame follows 70% of the hips' travel from their idle pose,
  keeping the gun with the body. Aiming and reload work suppress that carry motion.
- After the mixer poses the body, the arms are overwritten in figure space: analytic two-bone IK
  from the live shoulder joint to the wrist target, the upper arm and forearm aimed from their rest
  orientations with a twist so the elbow crease faces the forearm and the wrist follows the palm,
  and the hand bone given an explicit grip basis (fingers forward-down and palm inward on the
  firing hand; palm up and in on the support hand; palms inward on the glider bars). Head pitch
  follows `player.pitch`; gliding trails the legs as additive bone rotations.
- Hands: the finger-curl morph closes the fingers on guns, glider grips and the cutlass, and opens
  them on cannon rails and when downed.
- Cutlass (`melee()`, called by `client/world.js` for every `melee` event, own or crewmate's):
  a 0.42 s forehand cut from high right to low left. The chest winds up and follows, the gun is
  tucked down in the left hand, and the blade from `buildCutlass` is visible only during the cut.
  Being downed, gliding or manning a cannon cancels it. The light arc (`orientSlash`) sweeps the
  same way, ahead of the pirate at every heading. It is presentation only: the server resolves
  the hit on the key press.
- Swimming: `trimNavigatorLegs` ends the body in one level hem 12 cm below the hips, cut as a
  plane in the rest pose and bound to the pelvis alone. The mermaid passes `headLift` so the head
  rises out of the surge lean and looks where it is swimming.
- Downed (`player.knockedUntil`): a timed collapse in the style of Fortnite's down-but-not-out,
  not a lean. The knees buckle and the pirate drops onto them chin down, hands braced ahead
  (0.38 s), then topples onto its right side (from 0.26 s, done by 0.74 s) and stays there
  propped on the right forearm, left hand planted ahead of the chest, chest turned a little
  skyward and head up looking ahead, breathing with the idle clip. The gun is stowed on the
  back for the whole state. A revive retraces the path faster: side to knees to feet in 0.55 s.
  The figure group carries the body transform, pivoting about the hips so the body collapses
  where the player stands (head forward-right of the facing, feet behind-left, contact shadow
  stretched along the body); the leg, trunk, spine and head bends are additive rotations and
  both hands are ground contacts solved by the same arm IK. The timeline is seeded from the
  server's `knockedUntil` and `KNOCK_DURATION` (shared/encounters.js), so a pirate already down
  when first seen is drawn settled. A swimming navigator (the mermaid's upper body) has no
  ground to kneel on: it goes limp and rolls about its hips, sinking a little; the mermaid's
  tail is anchored to the live hips and rolls with them.
- Additive bends restart from the mixer's last output whenever the mixer leaves a bone alone:
  three's mixer only rewrites a bone whose blended value changed, so on a paused clock (the
  studio at dt 0) the bends would otherwise stack up every frame.
- The stowed gun (gliding) hangs off a stow rig placed from the `stow_back` socket's rest
  position; weapon visibility, action-mesh reload motion, the contact shadow and `getMuzzle`
  are unchanged from `buildPirate`.

## Studio (`/character-studio.html`)

`npm start` (or `PORT=3401 node server/index.js`), then `http://localhost:3401/character-studio.html`.
The page loads `navigator-meshy.glb` by default; `?glb=/assets/player-character/<file>.glb`
loads another served asset such as a candidate rebuild (only same-origin `/assets/…*.glb`).
Controls:

- **View** — Prototype (raw asset + its clips), Current player (procedural), Side by side,
  **Game model** (the live `buildPlayerCharacter` renderer beside the procedural pirate, both
  driven by the Pose panel).
- **Pose (game model)** — weapon, ground / gliding / aboard-with-gun, aim, reload (a real stroke
  from the moment pressed), knocked (plays the collapse once from the moment pressed and stays
  down), fire (one recoil kick), aim pitch, speed still/walk/run/sprint
  (0 / 3.5 / 8 / 11 m/s; run and sprint match gameplay).
  `window.characterStudio.setPose({ reloadProgress: 0.49 })` pins a stroke for screenshots.
- **Camera** — Front, Three-quarter, Back, Face, Gameplay distance. Fitted presets are fractions
  of the measured subject height, so the 2.75 m navigator and the 3.27 m procedural pirate both
  frame correctly.
- **Lighting** — Neutral studio / Island lighting (the game's ACES exposure 1.18 and light
  values). Judge colour under Island lighting; Blender's AgX renders read washed out.
- **Animation**, **Crew accent** (coral, teal, sand, tide, lilac, rose, gold), **Surface**,
  **Turntable**, **Loaded asset** report — as before; the crew swatches drive the alpha-mask
  tint on the navigator and rebuild the procedural pirate in the same colour.

`window.characterStudio` exposes `getState()`, `setMode/setCamera/setLighting/setClip/
setCrewColor/setPlaying/setPose/fire/rotate` and `refs` (scene, mixer, actions, gameModel) for
scripted inspection; nothing in the game reads it.

## What was verified, and how

Run timing regression coverage in `test/player-locomotion.test.js` uses the shipped skeleton
and clips: cadence at 30/60/120 fps, sampling past the export's empty lead-in, synchronized
walk/run phase and alternating recovery legs, full walking poses, settling after movement or
mode changes, and weapon carry with aiming suppression. `test/helpers/navigator.js` shares
the texture-free Node asset loader with the glider grip checks.

Studio (headless Chrome via Playwright driving `window.characterStudio`, island lighting,
screenshots kept in the review sheet): front, back, three-quarter, face and gameplay-distance
views; all seven crew swatches (mask edges clean, no tint on skin, lips, buttons or piping); the
projected coat back (belt tab, pocket-flap piping, vent lining); idle, walk and run clips; the game
model holding all five guns (three-quarter, front, right-side close-ups), aiming up and down,
mid-stroke reloads for all five guns, gliding on the glider grips, knockback, the mounted-cannon
pose, walking and sprinting, side by side with the procedural pirate at gameplay distance. No
console errors or warnings in any run.

In game (isolated server on port 3401, `?test=1`, synthetic key/mouse events, WebSocket bot crew;
never against the production container): both the local player and remote bots render as the
navigator (no procedural fallback left on screen), the lobby deck with two crew colours, the
voyage drop and glide (two pirates on their gliders), landing, walking, sprinting, aiming at three
pitches, firing, mid-stroke reloads of the flintlock and scatter blaster, and seven pirates in
different crew colours. **Not verified in game:** the repeater, burst and longshot reloads (a
fresh crew only owns the first two guns; the other three strokes were checked in the studio with
pinned reload progress), the mounted-cannon pose (the scripted bot never reached a cannon; checked
in the studio only) and knockback (needs a downing hit; studio only). The headless run reports a
vsync-capped 60 fps with one and with seven navigators; that is a software-ANGLE number and says
nothing about a real GPU beyond "no obvious regression".

Tests: `node --test test/player-character.test.js` (12/12) and the full `npm test` suite
(333/333 on 2026-09-11) pass on the shipped bytes.

## Known visual residuals (found by looking, not by the tests)

- No finger bones. Hands are rigid wrists posed by IK with one shared finger-curl morph: the
  fists close, but not to the shape of each grip, and in close-up the support hand can float a
  few centimetres off the wood.
- The vent lining on the coat back is a thin coral wedge with a slightly serrated edge; the belt
  tab and pocket-flap piping are good. The back is still softer than the front.
- Meshy's atlas is soft on the beard, hair and hat brim, and a few light seam flecks run along the
  coat's front edge and one sleeve seam.
- The stowed gun while gliding sits behind the shoulder blades from a fixed rest offset; it does
  not follow spine motion.
- The downed collapse and the mounted-cannon pose are procedural (figure transform, additive
  bends and IK) with no dedicated clip; downed, the propping forearm can sink a little into
  uneven ground and the body ignores slopes.
- The idle is Meshy's look-around damped to a quarter; the small glances that remain are the
  intended amount, and the raw clip still plays undamped in the studio's Prototype view.
- The remaining hue-mask edge cases: a few coral texels on the collar's underside tint with the
  crew colour (intended) and the headband stays coral (intended); both are choices, not bugs.

## Files

| Path | Purpose |
|---|---|
| `client/assets/player-character/navigator-meshy.glb`, `manifest.json` | Shipped asset and its measured manifest |
| `client/player-character.js` | Live renderer, loader, crew-tint shader |
| `client/models.js` | Procedural fallback (`buildPirate`), shared `buildGlider`, `WEAPON_HANDLING`, weapons |
| `client/world.js` | Uses `buildPlayerCharacter`; disposal skips shared GLB resources |
| `client/character-studio.html/.css/.js` | Inspection studio with the Game model view |
| `tools/meshy/*` | Pipeline scripts (see table above) |
| `test/player-character.test.js` | Binary contract tests |
| `test/character-motion.test.js` | Both pirates and both mermaids: synchronous attach, cutlass swing, slash heading, hem, head lift |
