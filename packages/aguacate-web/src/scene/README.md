# scene

**Owner:** WS1 (Manuel, Rodri). Brief: `docs/streams/WS1-scene-and-shell.md`. Design: `docs/architecture/scene.md`.

**Contract:** `index.ts` exports `PatientScene` with `PatientSceneProps`. Do not change the props without the integrator.

| Folder | Content |
|---|---|
| `room/` | floor, walls, desk, lights |
| `patient/` | mannequin GLB loading, materials, `AnimationMixer` (walk, sit, idle, walkout) |
| `eyes/` | RoboEyes port: canvas drawing per `Mood`, blink loop, `CanvasTexture` |
| `camera/` | fixed point of view, mouse and arrow-key pan |
| `dev/` | dev panel: keys 1 to 7 set the mood, a button starts the walk-in |

Models live in `packages/aguacate-web/public/models/`. The scene reads no session state directly; it gets everything through props.
