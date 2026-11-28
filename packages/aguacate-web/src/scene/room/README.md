# Consultation room

Open `/src/scene/room/index.html` on the web dev server for the student's view, or [open the rendered preview](preview.png). The composition uses the supplied 1672 × 941 reference. The clear desk measures 1.68 × 0.82 m, and the bookcase is 0.45 m deep, with a potted succulent and a broadleaf plant on the middle shelves.

[consultation-room.glb](consultation-room.glb) contains the original room geometry, materials, baked contact shading, and a perspective camera named `StudentView`. Furniture and props are grouped by name, including `Patient chair`, `Desk`, and `Bookcase`. The room uses metres, with +Y up. The seat cushion is centered at (0.015, 0.50, 0.225) on its upper surface, facing +Z toward the student.

`loadConsultationRoom()` in `index.ts` returns a Three.js scene and its camera with the preview lighting configured. Set the camera aspect ratio to the viewport and enable renderer shadows with `VSMShadowMap` to reproduce the preview.

`layout.ts` supplies the chair position and the centered student camera for the animated consultation. The animated view places the eye 1.19 m above the floor, behind the desk centerline and aimed at the back wall.
