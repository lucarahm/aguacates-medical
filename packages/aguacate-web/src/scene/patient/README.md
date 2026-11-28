# Patient characters

The finished assets are [patient.glb](patient.glb) and [patient-fem.glb](patient-fem.glb). Both use glossy vermilion (sRGB #E73121). The masculine character loads from `/models/patient.glb` and the feminine character from `/models/patient-fem.glb`. With the web dev server running, open `/src/scene/dev/characters.html` to rotate the models and play the source animation.

Both GLBs retain their own 41-joint skeleton, weights and 6.375-second clip named `Animation`. Load clips against the corresponding character's skeleton. Each blank `VisorDisplay` has full-surface UVs and is attached via `VisorMount` to the head joint. Use `flipY = false` for a future Three.js canvas texture.

Based on [Animated low poly human base .](https://sketchfab.com/3d-models/animated-low-poly-human-base-9919dad21c7e463c870c3ddc9769e7fe) by [indigoat.makes](https://sketchfab.com/indigoat.makes), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). CATE exported the characters separately, replaced their body and clothing materials with glossy solid vermilion, and fitted a visor to each head. Both characters have bare scalps and a flattened nasal profile. Each exported GLB includes the source credit and modifications in its asset metadata.
