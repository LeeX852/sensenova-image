# SenseNova Images

Generate and edit images with SenseTime SenseNova in the asset canvas and model settings.

An [OhMyGame](https://github.com/WhiteTowerAI/ohmygame) plugin, `leex852/sensenova-image`.

## Models

- `sensenova-image/sensenova-u1.6-lite` — text-to-image and editing, 2K/4K, up to 5 reference pictures.
- `sensenova-image/sensenova-u1-pro` — high-quality text-to-image and editing with wider aspect ratios.
- `sensenova-image/sensenova-u1-fast` — infographics, 2K only, no reference pictures.

## Develop

1. `omg plugin check plugin` checks the manifest, files, input schema and examples.
2. `omg plugin dev plugin --yes` links this folder in; saving a file loads it again.
3. `omg plugin config sensenova-image apiKey <key>` sets the SenseNova API key.
4. `omg models image` lists the models once loaded.

## Publish

Raise `version` in `omg-plugin.json`, then run `omg plugin publish plugin` (needs `omg github login`).
