# Euro Union Consult — website

Static website for Euro Union Consult: seven pages (Home, About Us, Our Team, Services, Sectors, Projects, Contacts) in English and Portuguese, with a Three.js hero built from a real iPhone LiDAR scan of a cow (PondiFarm).

No build tools or npm. Plain HTML, CSS and ES modules; Three.js r169 is vendored in `vendor/` (MIT, see `vendor/THREE-LICENSE`).

## Editing

- Page content: `src/pages/*.html`. English goes in each element's `data-en` attribute; the element's text is the Portuguese.
- What's new / releases: `src/data/novidades.json` (PondiFarm entries come from its CHANGELOG).
- Menu, footer, `<head>` and page titles: `tools/build_pages.py`.
- After any change run:

```sh
python3 tools/build_pages.py
```

It regenerates every `index.html` with relative paths, so the site works at a domain root and inside a GitHub Pages sub-folder.

## Language

The site opens in English (`DEFAULT_LANG` in `tools/build_pages.py`). Visitors can switch with the EN/PT button, and a link can force one with `?lang=pt` or `?lang=en`.

## Run locally

```sh
python3 -m http.server 8137
# open http://127.0.0.1:8137
```

## Content rules

Every image is real: app recordings, the LiDAR scan, satellite data, live dashboards and team photos. No AI-generated imagery. Experimental features are labelled as such (for example, the PondiFarm weight estimate).
