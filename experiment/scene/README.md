# Desk experiment

This is a separately modeled and rendered Blender scene for `/experiment/`.
The desk, lamp, computer, keyboard, mouse, and radio are actual 3D geometry.
No AI-generated background or generative image retouching is used.

The website uses two Cycles renders, with a working HTML desktop projected into
the monitor. This is a fixed-camera scene, not a real-time WebGL renderer.
Changing the viewpoint requires a new render and camera projection.

## Object references

The dimensions below anchor the models. Small construction details, surface
roughness, wear, and lighting are artistic approximations rather than CAD scans.

| Object | Reference | Modeled details |
| --- | --- | --- |
| 27-inch iMac | [Apple, late 2012 specifications](https://support.apple.com/en-gb/112433), [design announcement](https://www.apple.com/newsroom/2012/10/23All-New-iMac-Features-Stunning-Design-Brilliant-Display-Faster-Performance/) | 65 cm wide, 51.6 cm overall height; 59.8 × 33.64 cm active 16:9 panel; glass bezel, aluminum chin and rear housing, bent stand, webcam, cable, inlaid vector mark |
| Banker's lamp | [SOO classic brass lamp](https://sooinc.com/product/classic-brass-bankers-lamp/), [Manufactum cased-glass construction](https://en.manufactum.dk/banker-lamp-a71633/) | 43 cm height, 20 cm base, 22.5 × 14 × 8 cm shade; turned brass base, pivot hardware, open green glass shell, separate white liner, bulb, socket, individual pull-chain beads |
| Magic Keyboard | [Apple specifications](https://support.apple.com/en-bw/112443) | 27.9 × 11.49 cm case; thin wedge, individual staggered keycaps, printed legends and feet |
| Magic Mouse | [Apple specifications](https://support.apple.com/de-ch/111885) | 11.35 × 5.71 × 2.16 cm; crowned top surface, aluminum chassis and material seam |
| PAL BT radio | [Tivoli Audio product and photographs](https://tivoliaudio.com/products/pal-bt-bluetooth-fm-portable-radio) | Approximately 15.3 × 9.2 × 11.5 cm; rounded cabinet, three controls, tuning scale, perforated grille, cloth backing, printed labels and feet |
| Desk | [Poly Haven Wood Table Large](https://polyhaven.com/a/wood_table_large) | 172 × 92 cm tabletop; photographic diffuse, normal and roughness maps at physical scale; rounded edge and restrained varnish |
| Wall | Procedural plaster | Fine bump and broad color variation at separate scales |

The reference objects resolve ambiguous shapes in the old generated background;
this is not a claim that the old image depicts those exact products.

## Rendering decisions

- [Cycles](https://docs.blender.org/manual/en/latest/render/cycles/index.html)
  traces the lamp's illumination, reflections and contact shadows. The light-off
  image is rendered with the practical bulb and LCD spill disabled; it is not a
  dark filter over the light-on image.
- [Principled BSDF](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html)
  separates metallic brass/aluminum, glass, plastic and coated wood. Color maps
  use sRGB; normal and roughness maps use non-color data.
- The lamp uses a thin glass shell with an opaque white liner, informed by real
  cased-glass construction. Its green outer shade is not an emissive green blob.
- Small bevels create actual edge reflections. Roughness variation is restrained
  so every object does not share the same shiny, uniform finish.
- [AgX](https://docs.blender.org/manual/en/latest/render/color_management.html)
  provides highlight roll-off. The camera is 51 mm, f/16, with subtle optical
  depth of field; exposure is fixed between the two lighting states.
- The final web images are rendered at 1920 × 1080 with adaptive sampling and
  OpenImageDenoise. WebP conversion only compresses the rendered output.
- `projection.json` comes from Blender's camera. The CSS homography maps all
  four monitor corners to their rendered positions, including perspective.

## Rebuild

Requires Python 3.13 with `bpy==5.3.0`, or a compatible Blender installation.
Textures are included in `../assets/textures/`.

```sh
python3 build_scene.py --width 1920 --samples 160 --state on --save-blend --output /tmp/desk-renders
python3 build_scene.py --width 1920 --samples 128 --state off --output /tmp/desk-renders
python3 sync_desktop.py
```

`lucas-desk.blend` contains the editable on-state scene and references the included
textures using relative paths. Keep `scene/` and `assets/` together.
The Python generator is the authoritative model source. To use the Blender
desktop application, open the blend file and render with F12.

The original site is unchanged. `sync_desktop.py` copies its desktop UI into
`../desktop.html`, removes the old background imagery, and attaches the small
embed stylesheet and message bridge. Run it after changes to the main desktop.

## Asset credits

- **Wood Table Large** — Dimitrios Savva / [Poly Haven](https://polyhaven.com/a/wood_table_large), [CC0](https://polyhaven.com/license).
- **Brown Photostudio 02** — [Poly Haven](https://polyhaven.com/a/brown_photostudio_02), CC0. Used as low-intensity lighting/reflection data, not a background photograph.
- **Apple vector mark** — [Simple Icons](https://simpleicons.org/), CC0 icon geometry. The Apple trademark remains its owner's property.
- All object geometry and procedural materials were authored for this scene.

## Validation

Three draft render iterations and two full-resolution passes preceded publication. Checks included
object proportions, glass-shade construction, specular reflections, tabletop
grain direction, visible keyboard and mouse, and monitor edge alignment. The
projective transform was checked against all four exported corners with error
below 0.001 pixels. The isolated desktop was checked in Chrome: the collection loads, music opens,
and the résumé password prompt unlocks the protected document.
