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

- RoboEyes is a Python library. The project ports it to TypeScript.
- The port draws the eye shapes on a 2D `<canvas>`. The canvas is a `CanvasTexture` on a black glossy visor mesh.
- Moods: default, happy, tired, angry, worried, confused, curious.
- The `set_state` call from the patient model selects the mood (see [patient-model.md](patient-model.md)).

## Camera

- Fixed point of view from the student's chair.
- The mouse position or the arrow keys pan the camera by about ±8° yaw and ±3° pitch, with smoothing.
- A slight idle sway adds life.
- No free movement.

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| RoboEyes ported to JS on a `CanvasTexture` | no server, no latency, about 200 lines | Python sidecar streaming frames; Pyodide |
| Visor face | fits the low-poly look; the eyes show emotion clearly | a human face |
| Mixamo mannequin | rigged and animated; saves hours of rigging | an STL model (no rig, no UVs) |
| Fixed camera with small pan | immersion without navigation controls | free camera |
