# 房屋定制 (Home customizer)

A 3D moodboard that builds a room. Drag wood, stone, fabric and paint onto any surface, move the furniture, and pull the sun across the sky.

**Open it: https://duck-ai-yy.github.io/home-customizer/**

## Run

It is a static site with no build step. Serve the folder and open it:

```sh
python3 -m http.server 8000
```

ES modules do not load from `file://`, so opening `index.html` directly will not work. Any static host, GitHub Pages included, can serve the folder as it is.

## Files

- `index.html`, `css/app.css`: page and panels
- `js/main.js`: state, light, camera, dragging, undo, links
- `js/materials.js`: 35 finishes drawn on canvas, and the shader that spreads a new finish
- `js/furniture.js`: modelling kit, 19 pieces, starting layout
- `js/room.js`: walls, windows, plinth, studio backdrop, art
- `vendor/`: three.js r180 (MIT, see `vendor/LICENSE-three.txt`)

## Credit

A study after [Set the Mood](https://sael.net/interior) by Ryan Sael. The idea and layout are Ryan Sael's; the code, textures and models here were written from scratch.
