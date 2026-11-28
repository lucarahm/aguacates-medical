# Consultation room

Open `/src/scene/room/index.html` on the web dev server for the student's view, or [open the rendered preview](preview.png). The composition uses the supplied 1672 × 941 reference. The clear desk measures 2.64 × 0.82 m, and the bookcase is 0.45 m deep, with a potted succulent and a broadleaf plant on the middle shelves.

[consultation-room.glb](consultation-room.glb) contains the original room geometry, materials, baked contact shading, and a perspective camera named `StudentView`. Furniture and props are grouped by name, including `Patient chair`, `Desk`, and `Bookcase`. The room uses metres, with +Y up. The seat cushion is centered at (0.015, 0.502, 0.785) on its upper surface, facing +Z toward the student. The cushion is 0.54 m wide and 0.49 m deep. The entrance starts with the chair pulled out 0.31 m. Once seated, the patient draws it in and the tabletop screens the legs from the student.

`loadConsultationRoom()` in `index.ts` returns a Three.js scene and its camera with the preview lighting configured. Set the camera aspect ratio to the viewport and enable renderer shadows with `VSMShadowMap` to reproduce the preview.

`layout.ts` supplies the chair position and the centered student camera for the animated consultation. The camera sits 1.43 m above the floor, near the seated patients’ visor heights. The 16:9 view holds a fixed 43° vertical field of view throughout the entrance, conversation, and exit.

## Waiting room render

The sign-in background `public/scene/queue.webp` is a still render of a waiting room built from this room: the same walls, floor, materials and lights, with copies of the patient chair along the back wall and seated patients with lit visors. The scene lives in `src/scene/dev/waiting-room.ts`. Open `/src/scene/dev/waiting-room.html` on the web dev server to preview it.

To render the image again, start the dev server with `bun run dev`, then run this command from the repository root:

```sh
bun packages/aguacate-web/src/scene/dev/render-waiting-room.mjs
```

The script opens the page in headless Chromium, captures the 2880 × 1800 canvas and writes it as WebP with ImageMagick. It needs `chromium` and `magick` on the `PATH`. Pass another file path as the first argument to write the image somewhere else.
