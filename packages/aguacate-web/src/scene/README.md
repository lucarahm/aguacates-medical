# scene

**Owner:** WS1 (Manuel, Rodri). Brief: `docs/streams/WS1-scene.md`. Design: `docs/architecture/scene.md`.

**Contract:** `index.ts` exports `PatientScene` with `PatientSceneProps`. Do not change the props without the integrator. The optional `onError` prop reports a scene that cannot load; the live screen then seats the patient at once. The integrator must confirm this prop.

| Folder | Content |
|---|---|
| `room/` | floor, walls, desk, lights |
| `patient/` | mannequin GLB loading, materials, `AnimationMixer` (walk, sit, idle, walkout) |
| `eyes/` | RoboEyes-style LED eyes, written from scratch: canvas drawing per `Mood`, blink and glance loop, `CanvasTexture` on `VisorDisplay` |
| `camera/` | fixed point of view, mouse and arrow-key pan |
| `dev/` | `entrance.html`: walk-in and walkout, keys 1 to 7 or `?mood=` set the mood. `eyes.html`: all moods on a flat visor. `waiting-room.html`: the sign-in background, rendered by `render-waiting-room.mjs` (see `room/README.md`). |

Models live in `packages/aguacate-web/public/models/`. The scene reads no session state directly; it gets everything through props.
