# Electrical Safety Room: setup

## Run it (needs internet for the 3D library)
    cd electrical-safety
    python3 -m http.server 8000      # or: npx serve
Open http://localhost:8000 and hard refresh (Ctrl+Shift+R). Double-clicking index.html will NOT work.

## Folder layout (create the assets folders yourself)
    index.html, main.js
    assets/models/  worker.glb  live_wire.glb  machine.glb  panel_open.glb  cable_tray.glb  loto.glb  ppe.glb
    assets/hdri/    factory.exr
    assets/tex/     floor_diff.jpg  floor_nor.jpg  floor_rough.jpg
Missing files fall back to built-in shapes, so add assets one at a time.

## Links
- Lighting/reflections (HDRI, CC0): https://polyhaven.com/a/workshop or https://polyhaven.com/a/industrial_pipe_and_valve_01
  Download the 1K file (EXR or HDR both work). Save as assets/hdri/factory.exr, or as factory.hdr and change the hdri path at the top of main.js
- Floor texture (CC0): https://polyhaven.com/textures, search "concrete floor". Download 1K diffuse, normal (GL), roughness as JPG and rename to floor_diff.jpg, floor_nor.jpg, floor_rough.jpg
- Electrical panel (CC-BY, credit the author): https://sketchfab.com/3d-models/electrical-panel-54970d4284da4575a938d0bdfb6f021c
  Free Sketchfab account, Download 3D Model, glTF. Save as assets/models/panel_open.glb
- Switchgear, junction box, pipes (free sample GLBs): https://dead-channel-assets.itch.io/service-room-industrial-props , use for machine.glb / panel_open.glb
- Worker (free, rigged and animated): https://www.cgtrader.com/free-3d-models/character/man/worker-character
  The format list wasn't visible to me; if there's no GLB, import in Blender and Export as glTF Binary (.glb). Save as assets/models/worker.glb
- Everything else (transformer, cable tray, lockout station, PPE): search Sketchfab with the Downloadable filter, e.g. "distribution transformer", "cable tray", "lockout tagout", "hard hat"
Always check each model's license; CC-BY needs a credit slide.

## If a downloaded model looks wrong
In main.js each item has s (scale) and ry (rotation in radians). Try s:.01 if huge, s:100 if tiny. If a file is .gltf instead of .glb, change the path to .gltf and keep its .bin and textures folder beside it.

## Washed out or too dark?
Tune R.toneMappingExposure (.85), scene.environmentIntensity (.45) and the light intensities near "// lights".
Replace every [ADD SOURCED STAT] with a cited figure.
