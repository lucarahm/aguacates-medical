# Scene

The scene is a white void with one patient. The look uses flat-shaded low-poly geometry and no textures. The only focus is the patient and the interaction with the student.

## Room

- Pure white floor and walls, no textures.
- A `HemisphereLight` and one soft `DirectionalLight`.
- Light contact shadows.
- A desk between the patient and the student.
- An optional outline pass to sharpen the silhouettes.

## Patient model

- A Mixamo mannequin (for example "Y Bot").
- Animations from Mixamo: walking, sit down, sitting idle or sitting talking. Download them as FBX and convert them to GLB.
- A Blender Decimate modifier (ratio 0.1 to 0.3) before export gives bigger facets. The skin weights survive.
- Material: white or light grey `MeshLambertMaterial` with `flatShading: true`.
- An `AnimationMixer` blends walk, sit down and idle.

## Face

The patient wears an LED visor mask, similar to the mask of the musician Boy With Uke. RoboEyes draws the eyes on the visor.

- The eyes follow the idea of RoboEyes, but the code is written from scratch in TypeScript (`scene/eyes/roboEyes.ts`). No RoboEyes code is used, because the original library is GPL-3.0.
- The visor in the GLB is scaled at load time around its own centre: 1.5 times taller, 1.1 times wider and deeper (`VISOR_SCALE` in `patient/loadPatient.ts`).
- The eyes are drawn on a small LED grid (48 × 22 on the masculine visor, 96 × 22 on the feminine visor). Each LED is painted as a cyan dot with a soft glow on a 2D `<canvas>`.
- The canvas is a `CanvasTexture` and the emissive map of the `VisorDisplay` mesh. `VisorDisplay` hangs off the head bone through `VisorMount`, so the eyes follow every head movement without extra tracking code.
- Moods: neutral, happy, tired, angry, worried, confused, curious. The eyelid shapes blend between moods. The eyes blink and glance on their own. Confused shakes, curious enlarges the eye on the side of the glance, and speaking adds a small bob.
- The `set_state` call from the patient model selects the mood (see [patient-model.md](patient-model.md)).

## Camera

- Fixed point of view from the student's chair.
- The mouse position or the arrow keys pan the camera by about ±8° yaw and ±3° pitch, with smoothing.
- A slight idle sway adds life.
- No free movement.

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| RoboEyes-style eyes written from scratch on a `CanvasTexture` | no server, no latency, no GPL-3.0 code in the web app | a direct port of FluxGarage RoboEyes (GPL-3.0); Python sidecar streaming frames; Pyodide |
| Cyan pixel LED eyes | match the Boy With Uke reference and contrast with the vermilion body | smooth glow; white LEDs |
| Visor face | fits the low-poly look; the eyes show emotion clearly | a human face |
| Mixamo mannequin | rigged and animated; saves hours of rigging | an STL model (no rig, no UVs) |
| Fixed camera with small pan | immersion without navigation controls | free camera |
