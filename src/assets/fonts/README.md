# Fonts kept in the repo

Three small files, each holding two glyphs: ← and →. The `@fontsource` packages the site otherwise uses leave the arrows out, so without these every "→" on the site would be drawn in whatever font the visitor's device has. `src/styles/global.css` adds each file to its own family, limited to those two characters.

| File                              | Cut from                                                    |
| --------------------------------- | ----------------------------------------------------------- |
| `jetbrains-mono-arrows-500.woff2` | JetBrains Mono 2.304, Medium                                |
| `jetbrains-mono-arrows-700.woff2` | JetBrains Mono 2.304, Bold                                  |
| `archivo-arrows.woff2`            | Archivo 2.001, variable, weights 100 to 900 at normal width |

Both fonts are licensed under the SIL Open Font License 1.1 (`OFL-JetBrainsMono.txt`, `OFL-Archivo.txt`).

To rebuild them, take the TTFs from github.com/JetBrains/JetBrainsMono and from `ofl/archivo` in github.com/google/fonts, then subset with fontTools:

```sh
pyftsubset JetBrainsMono-Medium.ttf --unicodes=U+2190,U+2192 --flavor=woff2 \
  --layout-features= --output-file=jetbrains-mono-arrows-500.woff2

fonttools varLib.instancer "Archivo[wdth,wght].ttf" wdth=100 -o Archivo-wght.ttf
pyftsubset Archivo-wght.ttf --unicodes=U+2190,U+2192 --flavor=woff2 \
  --layout-features= --output-file=archivo-arrows.woff2
```
