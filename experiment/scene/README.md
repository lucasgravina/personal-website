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
| Banker's lamp | [SOO classic brass lamp](https://sooinc.com/product/classic-brass-bankers-lamp/), [Manufactum cased-glass construction](https://en.manufactum.dk/banker-lamp-a71633/) | Compact proportions matched to the original composition: approximately 32.7 cm high, 15.2 cm base and 21 cm shade; offset head, turned brass base, pivot hardware, open green glass shell, translucent opal liner, bulb and socket |
| Magic Keyboard with Numeric Keypad | [Apple specifications](https://support.apple.com/en-ph/112037), [US keyboard layout](https://www.apple.com/shop/product/mxcj3ll/a/magic-keyboard-with-numeric-keypad-us-english) | 41.87 × 11.49 cm case; thin wedge, full-size arrows, navigation cluster, number pad, individual staggered keycaps, printed legends and feet |
| Magic Mouse | [Apple specifications](https://support.apple.com/de-ch/111885) | 11.35 × 5.71 × 2.16 cm; crowned top surface, aluminum chassis and material seam |
| PAL BT radio | [Tivoli Audio product and photographs](https://tivoliaudio.com/products/pal-bt-bluetooth-fm-portable-radio) | Approximately 15.3 × 9.2 × 11.5 cm; rounded cabinet, three controls, tuning scale, perforated grille, cloth backing, printed labels and feet |
| Desk | [Poly Haven Wood Table Large](https://polyhaven.com/a/wood_table_large) | 172 × 92 cm tabletop; photographic diffuse, normal and roughness maps at physical scale; rounded edge and restrained varnish |
| Wall | Procedural plaster | Fine bump and broad color variation at separate scales |

The reference objects resolve ambiguous shapes in the old generated background;
this is not a claim that the old image depicts those exact products.

## Rendering decisions

- [Cycles](https://docs.blender.org/manual/en/latest/render/cycles/index.html)
  traces the lamp's illumination, reflections and contact shadows. The lit
  scene uses only the lamp bulb and a very faint LCD spill (0.12 W area light).
  All window, studio and fill lights are removed, and the world has zero
  illumination. Passive room walls, floor and ceiling return the lamp’s light
  to the desk; they have no emission. The lamp area source is 4 W, while the
  screen spill remains 0.12 W. Eight diffuse bounces resolve the room reflections. The light-off image has no active light sources; the glowing
  pull chain is an interface cue composited by the browser.
- [Principled BSDF](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html)
  separates metallic brass/aluminum, glass, plastic and coated wood. Color maps
  use sRGB; normal and roughness maps use non-color data.
- The lamp uses a 2.5 mm green glass shell with a diffuse/translucent white inner
  surface, informed by real cased-glass construction. Light from the modeled
  bulb transmits through the shade; the shade itself has no emission. The
  [Translucent BSDF](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/translucent.html)
  scatters transmitted light, while the outer glass retains glossy reflections.
  The optical values are artist-tuned approximations, not measured glass data.
- Small bevels create actual edge reflections. Roughness variation is restrained
  so every object does not share the same shiny, uniform finish.
- [AgX](https://docs.blender.org/manual/en/latest/render/color_management.html)
  provides highlight roll-off. The camera is 70 mm, f/16, exactly level and
  parallel to the display. Vertical lens shift frames the desk without tilting
  the screen. Exposure is +2 stops, with a gentler contrast curve and shadow recovery
  (gamma 1.4). These camera settings are fixed between lighting states.
- The final web images are rendered at 1920 × 1080 with adaptive sampling and
  OpenImageDenoise. WebP conversion only compresses the rendered output.
- `projection.json` comes from Blender's camera. The CSS homography maps all
  four monitor corners to their rendered positions. The new camera produces a
  true rectangle with equal horizontal and vertical scale, so the desktop is
  undistorted. Its visible area is approximately 39% larger than the first render.
- The pull chain is an SVG overlay anchored to the 3D scene’s exported chain
  endpoints. Pointer capture supports dragging, switch travel and damped
  recoil; clicks and keyboard activation also work. Cancellation does not
  toggle the lamp. The dark state adds a restrained warm halo to keep the chain
  findable. A matching 3D chain remains in the Blender source but is hidden
  in the web render to avoid a second stationary chain.

## Rebuild

Requires Python 3.13 with `bpy==5.3.0`, or a compatible Blender installation.
Textures are included in `../assets/textures/`.

```sh
python3 build_scene.py --width 1920 --samples 160 --state on --save-blend --save-linear --output /tmp/desk-renders
python3 build_scene.py --width 1920 --samples 16 --state off --output /tmp/desk-renders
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
- **Brown Photostudio 02** — [Poly Haven](https://polyhaven.com/a/brown_photostudio_02), CC0. Retained as an unused asset from the earlier studio-lighting study. The current scene does not load it.
- **Apple vector mark** — [Simple Icons](https://simpleicons.org/), CC0 icon geometry. The Apple trademark remains its owner's property.
- All object geometry and procedural materials were authored for this scene.

## Validation

Revision 4 (December 2, 2026) restores visibility through lamp output,
reflected room light and camera exposure, while retaining only the lamp and
faint screen spill as emitters. Final images use 1920 × 1080 Cycles renders at
160 samples for the lit scene and 16 for the unlit scene (no active emitters). The scene source is inspected to confirm that the only
active area lights belong to the lamp and display and the world strength is zero.

The browser checks cover screen alignment, a downward pull, an upward drag that
does not switch the lamp, keyboard activation, settling back to rest, expansion
of the desktop, and the final on/off lighting. The lamp, computer and keyboard
remain within the scene’s safe framing margins.

![Revised desk in the browser](preview.webp)
