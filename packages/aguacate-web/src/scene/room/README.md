# Consultation room

Open `/src/scene/room/index.html` on the web dev server for the student's view, or [open the rendered preview](preview.png). The composition uses the supplied 1672 × 941 reference. The clear desk measures 2.64 × 0.82 m, and the bookcase is 0.45 m deep, with a potted succulent and a broadleaf plant on the middle shelves.

[consultation-room.glb](consultation-room.glb) contains the original room geometry, materials, baked contact shading, and a perspective camera named `StudentView`. Furniture and props are grouped by name, including `Patient chair`, `Desk`, and `Bookcase`. The room uses metres, with +Y up. The seat cushion is centered at (0.015, 0.502, 0.785) on its upper surface, facing +Z toward the student. The cushion is 0.54 m wide and 0.49 m deep. The entrance starts with the chair pulled out 0.31 m. Once seated, the patient draws it in and the tabletop screens the legs from the student.

`loadConsultationRoom()` in `index.ts` returns a Three.js scene and its camera with the preview lighting configured. Set the camera aspect ratio to the viewport and enable renderer shadows with `VSMShadowMap` to reproduce the preview.

`layout.ts` supplies the chair position and the centered student camera for the animated consultation. The camera sits 1.43 m above the floor, near the seated patients’ visor heights. The 16:9 view holds a fixed 43° vertical field of view throughout the entrance, conversation, and exit.
