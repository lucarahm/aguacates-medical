# WS1: Scene and app shell

**Owners:** Manuel, Rodri
**Integrator contact:** Claude (main session)

## Mission

The student sees a white room and a patient who walks in, sits down and shows emotion through the eyes on an LED visor. Around this scene, the app flow works without friction: the student selects a block, a difficulty and a mode, reads the briefing, holds the session and fills in the report form.

## Avelios criteria this stream serves

- **Embodiment** (one of the five ways to win): an avatar with facial expressions.
- **A conversation that flows:** the scene must never block or delay the voice.
- **Not needed:** a polished UI. Spend effort on the scene and on the session screen, not on the selection screens.

## Goals

### M1 (T+1 to T+6): works alone

| Goal | Done when |
|---|---|
| Room | A white floor and walls, a desk, a chair position for the patient, a `HemisphereLight` and one `DirectionalLight`. No textures. |
| Mannequin | A Mixamo character as GLB, flat-shaded, decimated. It walks in from the right, sits down and idles. |
| Visor | A black glossy visor on the head with a `CanvasTexture`. |
| RoboEyes port | All moods from `Mood` in `@aguacate/shared` draw on the visor. Blinking runs on its own. |
| Camera | Fixed point of view. The mouse or the arrow keys pan about ±8° yaw and ±3° pitch, with smoothing. |
| Dev panel | Keys 1 to 7 set the mood. A button starts the walk-in. |
| Shell screens | Selection (block, level, mode), briefing card with microphone permission, session screen, report form. Mock data is fine. |

### M2 (T+6 to T+12): vertical slice

| Goal | Done when |
|---|---|
| Session screen | Composes `PatientScene` (WS1) and `useSession` (WS2). `onSeated` calls `goLive`. |
| Start flow | The briefing calls `POST /api/sessions` and passes the response to `connect` during the walk-in. |
| End flow | "End consultation" calls `end`, shows the report form, and hands the record and the form to WS4. |

### M3 (T+12 to T+24): complete

| Goal | Done when |
|---|---|
| Walkout | The patient stands up and leaves when the phase is `walkout`. |
| Speaking pulse | The visor reacts while the patient speaks (`speaking === 'patient'`). |
| Look | Contact shadows, final lighting, optional outline pass. |
| Performance | At least 60 fps on the weakest team laptop. |
| Session UI | Live transcript panel (practice, hideable), timer display, hint button (practice), text input as a fallback. |

## Interfaces

- **You provide:** `PatientScene` from `src/scene/index.ts`. See the shape in `PLAN.md`.
- **You consume:** `useSession` from WS2 (`src/session/index.ts`), `StartSessionResponse` and `StudentReport` from `@aguacate/shared`.
- **You hand over:** the `SessionRecord` and the `StudentReport` to the feedback screen of WS4.

## Research and brainstorming for humans

Do these before or alongside the agent work. Write each result as a short note in this file under "Results", so the agents can read it.

### 1. RoboEyes source and licence

- Find the exact library the team means by "RoboEyes in Python". The original is FluxGarage RoboEyes for Arduino. Check which Python port you use.
- **Check the licence.** FluxGarage RoboEyes is published under GPL-3.0, as far as I know. A port of GPL code is a derived work. Decide with the team whether that is acceptable, or whether you redraw the eyes from scratch with the same idea.
- List all moods, animations (blink, laugh, confused, curious, flicker) and their parameters.
- **Result:** a table of mood to shape parameters, and the licence decision.

### 2. Mixamo character and animations

- Select one character. Look at "Y Bot", "X Bot" and others with a neutral body.
- Select the animations: walking, sit down from standing, sitting idle, sitting talking, stand up, walk out.
- Decide between in-place walking (you move the root in code) and root motion.
- Test the pipeline: FBX to GLB in Blender, the Decimate modifier at 0.1 to 0.3, export with skin weights.
- Read the Mixamo terms of use for a public demo.
- **Result:** the GLB files in `public/models/` and a note on the pipeline steps.

### 3. The STL you found

- Decide whether the STL is still useful. It has no rig, so it cannot walk. It can serve as a style reference or as the visor shape.
- **Result:** keep or drop, with a reason.

### 4. Visor design

- Study the Boy With Uke mask: shape, LED pixel grid, glow.
- Brainstorm: pixelated LED matrix eyes or smooth glowing eyes? Which reads better on a laptop screen at 2 m camera distance?
- Decide the eye colour. It is the only colour in a white scene, so it carries all the emotion.
- **Result:** one sketch or reference image and the colour decision.

### 5. Storyboard of the entrance

- Sketch the five seconds from "Enter" to "seated": door position on the right, walking path, sit-down, camera framing.
- Decide the camera field of view and the eye height of the student.
- **Result:** a storyboard of 4 to 6 frames.

### 6. Low-poly look study

- Collect what makes the Superhot look work: flat shading, white space, one accent colour, crystalline forms.
- Decide what you take and what you leave out. Do not copy their characters or assets.
- **Result:** a list of three to five look rules for the scene.

### 7. Shell flow on paper

- Sketch the screens: selection, briefing, session, report form.
- Brainstorm the session screen: where does the transcript go without breaking immersion? Where is the timer? Where is "End consultation"? How does the student see that the microphone works?
- Decide what happens if the student denies microphone permission.
- **Result:** one paper sketch per screen.

### 8. Performance baseline

- Find the weakest laptop in the team. Open a Three.js demo with a skinned mesh and shadows on it.
- **Result:** fps numbers and the laptop model.

## Decisions to make

| Decision | My recommendation |
|---|---|
| Port RoboEyes or redraw from scratch | redraw from scratch if the licence is GPL; the shapes are simple rounded rectangles |
| Pixel LED or smooth eyes | pixel LED: it matches the Boy With Uke reference and reads clearly |
| Eye colour | one saturated colour that contrasts with white, for example cyan or amber; avoid red, because red reads as danger or anger |
| In-place or root motion walk | in-place: easier to control the path in code |

## Risks

- Animation blending between walk and sit looks broken. Test the transitions early.
- The scene drops frames during the voice session and causes audio glitches. Measure fps with the voice active.
- Scope creep in the shell screens. Avelios does not grade a polished UI.

## Results

_Write your research results here._
