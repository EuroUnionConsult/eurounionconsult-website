#!/usr/bin/env python3
"""Gera as 7 páginas do site a partir de src/pages/*.html.

Menu, rodapé e <head> vivem só aqui (fonte única). Os endereços seguem os do
site Wix antigo (/about-us/, /team/, ...) para os links existentes continuarem
a funcionar.

Uso:  python3 tools/build_pages.py
"""
import json
import re
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "pages"

# Idioma com que o site abre (o visitante pode trocar; ?lang=pt|en no link força um).
DEFAULT_LANG = "en"

# Títulos/descrições em inglês, pela mesma ordem de PAGES.
EN_META = {
    "home": ("Euro Union Consult — European projects & digital solutions",
             "From EU funding to technology in the field: EU proposals, digital twins, AI, 3D LiDAR and Copernicus satellite data. Featured case: PondiFarm."),
    "about": ("About Us — Euro Union Consult", "Digital solutions and technology company in Lisbon: Digital Twins, AI and IoT for productive ecosystems."),
    "team": ("Our Team — Euro Union Consult", "The experts behind Euro Union Consult's projects and digital solutions."),
    "services": ("Services — Euro Union Consult", "The whole lifecycle of a European project, from concept to implementation and evaluation."),
    "sectors": ("Sectors — Euro Union Consult", "Agri-food, forestry, environment and industrial productive ecosystems."),
    "projects": ("Projects, Solutions & References — Euro Union Consult", "PondiFarm, ReSoilTwin, CureFlow Twin and FarmTwin, plus selected references."),
    "contacts": ("Contacts — Euro Union Consult", "Talk to Euro Union Consult about your European project or digital twin idea."),
}

# (ficheiro fonte, pasta de saída, rótulo PT, rótulo EN, título PT, descrição PT)
PAGES = [
    ("home", "", "Início", "Home",
     "Euro Union Consult — Projetos europeus e soluções digitais",
     "Do financiamento europeu ao produto no terreno: candidaturas EU, digital twins, IA, LiDAR 3D e satélite Copernicus. Caso em destaque: PondiFarm."),
    ("about", "about-us", "Sobre nós", "About Us",
     "Sobre nós — Euro Union Consult",
     "Consultoria em projetos europeus que também constrói a tecnologia: quem somos e como pensamos."),
    ("team", "team", "Equipa", "Our Team",
     "Equipa — Euro Union Consult",
     "A equipa da Euro Union Consult: gestão de projetos, investigação e desenvolvimento."),
    ("services", "services", "Serviços", "Services",
     "Serviços — Euro Union Consult",
     "Candidaturas a fundos europeus, gestão de projetos, digital twins, IA, apps e integração IoT."),
    ("sectors", "sectors", "Setores", "Sectors",
     "Setores — Euro Union Consult",
     "Pecuária, agricultura e solo, indústria agroalimentar e clima: setores onde já temos projetos."),
    ("projects", "projects", "Projetos", "Projects",
     "Projetos, soluções e referências — Euro Union Consult",
     "PondiFarm, ReSoilTwin, SmartCure-DT e FarmTwin: projetos reais da Euro Union Consult."),
    ("contacts", "contacts", "Contactos", "Contacts",
     "Contactos — Euro Union Consult",
     "Fale com a Euro Union Consult sobre o seu projeto europeu."),
]


PROJ = {  # rótulo e classe de cor de cada projeto nas novidades
    "pondifarm": ("PondiFarm", "b"),
    "resoiltwin": ("ReSoilTwin", "o"),
    "farmtwin": ("FarmTwin", "r"),
    "cureflow": ("CureFlow Twin", "o"),
}
MESES_PT = "jan fev mar abr mai jun jul ago set out nov dez".split()
MESES_EN = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def novidades() -> str:
    """Linha do tempo de versões, gerada de src/data/novidades.json (fonte única)."""
    itens = json.loads((ROOT / "src" / "data" / "novidades.json").read_text(encoding="utf-8"))["itens"]
    usados = [k for k in PROJ if any(i["proj"] == k for i in itens)]
    chips = ['<button class="filt is-on" type="button" data-f="all" data-en="All">Tudo</button>'] + [
        f'<button class="filt" type="button" data-f="{k}">{PROJ[k][0]}</button>' for k in usados
    ]
    rows = []
    for i in itens:
        nome, cor = PROJ[i["proj"]]
        y, m, d = (int(x) for x in i["data"].split("-"))
        dpt, den = f"{d} {MESES_PT[m-1]} {y}", f"{MESES_EN[m-1]} {d}, {y}"
        t_pt, b_pt = (escape(x) for x in i["pt"])
        t_en, b_en = (escape(x, quote=True) for x in i["en"])
        img = ""
        if i.get("img"):
            src = "/assets/" + (i["img"][3:] if i["img"].startswith("../") else "pondifarm/" + i["img"])
            img = f'<figure class="tl__img"><img src="{src}" alt="" loading="lazy" /></figure>'
        rows.append(f"""          <li class="tl__item reveal" data-p="{i['proj']}">
            <span class="tl__dot tl__dot--{cor}" aria-hidden="true"></span>
            <div class="tl__card">
              <div class="tl__meta"><span class="ver ver--{cor}">{escape(i['ver'])}</span><span class="tl__proj">{nome}</span><time datetime="{i['data']}" data-en="{den}">{dpt}</time></div>
              <h3 data-en="{t_en}">{t_pt}</h3>
              <p data-en="{b_en}">{b_pt}</p>
              {img}
            </div>
          </li>""")
    return f"""    <section class="sec sec--soft" id="novidades">
      <div class="wrap">
        <header class="sec__head reveal">
          <p class="eyebrow" data-en="What's new · versions">Novidades · versões</p>
          <h2 data-en="Shipped, <em>version by version</em>.">Entregue, <em>versão a versão</em>.</h2>
          <p class="lead" data-en="Every PondiFarm entry is a real published release ({sum(1 for i in itens if i['proj']=='pondifarm')} highlighted of 21 since May 2026).">Cada entrada do PondiFarm é uma versão publicada ({sum(1 for i in itens if i['proj']=='pondifarm')} em destaque de 21 desde maio de 2026).</p>
        </header>
        <div class="filters reveal" role="group" aria-label="Filtrar por projeto">
          {"".join(chips)}
        </div>
        <ol class="tl" id="tl">
          <span class="tl__line" aria-hidden="true"><span class="tl__fill"></span></span>
{chr(10).join(rows)}
        </ol>
        <p class="center mt reveal"><button class="btn btn--blue magnet" type="button" id="tlMore" data-en="Show all releases">Ver todas as novidades</button></p>
      </div>
    </section>"""


def href(out: str) -> str:
    return "/" if not out else f"/{out}/"


def nav(current: str) -> str:
    links = []
    for _src, out, pt, en, *_ in PAGES:
        cur = ' aria-current="page"' if out == current else ""
        links.append(f'<a href="{href(out)}"{cur} data-en="{en}">{pt}</a>')
    joined = "\n        ".join(links)
    return f"""  <header class="nav{' nav--light' if current else ''}" id="nav">
    <div class="wrap nav__in">
      <a class="brand" href="/" aria-label="Euro Union Consult — início">
        <img src="/assets/logo_mark.png" alt="" width="40" height="35" />
        <span class="brand__txt"><b>Euro Union</b> Consult</span>
      </a>
      <nav class="nav__links" aria-label="Principal">
        {joined}
      </nav>
      <div class="nav__end">
        <button class="lang" id="lang" type="button" aria-label="Mudar idioma / Change language">EN</button>
        <button class="burger" id="burger" type="button" aria-label="Menu" aria-expanded="false"><span></span><span></span></button>
      </div>
    </div>
  </header>"""


def footer() -> str:
    cols = "\n          ".join(
        f'<a href="{href(out)}" data-en="{en}">{pt}</a>' for _s, out, pt, en, *_ in PAGES[1:]
    )
    return f"""  <footer class="foot">
    <div class="wrap foot__grid">
      <div>
        <div class="brand brand--light"><img src="/assets/logo_mark.png" alt="" width="32" height="28" /><span class="brand__txt"><b>Euro Union</b> Consult</span></div>
        <p class="foot__tag" data-en="European projects &amp; digital solutions · Portugal">Projetos europeus &amp; soluções digitais · Portugal</p>
      </div>
      <nav class="foot__links" aria-label="Rodapé">
          {cols}
      </nav>
      <div>
        <a class="foot__mail" href="mailto:projects@eurounionconsult.com">projects@eurounionconsult.com</a>
        <p class="foot__sm">© <span id="ano"></span> Euro Union Consult, Lda.</p>
      </div>
    </div>
  </footer>"""


def relativize(html: str, depth: int) -> str:
    """Troca caminhos /x por relativos, para o site funcionar numa subpasta (GitHub Pages)."""
    pre = "../" * depth

    def fix(m: re.Match) -> str:
        attr, path = m.group(1), m.group(2)
        return f'{attr}="{(pre + path) if (pre or path) else "./"}"'

    return re.sub(r'\b(href|src|poster|content)="/(?!/)([^"]*)"', fix, html)


def page(title: str, desc: str, current: str, body: str, key: str = "home") -> str:
    t_en, d_en = EN_META[key]
    t_def, d_def = (t_en, d_en) if DEFAULT_LANG == "en" else (title, desc)
    out = f"""<!DOCTYPE html>
<html lang="{DEFAULT_LANG}" data-default-lang="{DEFAULT_LANG}" data-title-pt="{escape(title, quote=True)}" data-title-en="{escape(t_en, quote=True)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{t_def}</title>
  <meta name="description" content="{d_def}" />
  <meta property="og:title" content="{t_def}" />
  <meta property="og:description" content="{d_def}" />
  <meta property="og:image" content="/assets/pondifarm/frame_1.4.jpg" />
  <link rel="icon" href="/assets/logo_mark.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,500&family=Manrope:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/css/site.css" />
</head>
<body>
  <!-- Gerado por tools/build_pages.py a partir de src/pages/ — não editar à mão. -->
  <a class="skip" href="#conteudo" data-en="Skip to content">Saltar para o conteúdo</a>

{nav(current)}

{body.rstrip()}

{footer()}

  <script type="module" src="/js/main.js"></script>
</body>
</html>
"""
    return relativize(out, 1 if current else 0)


def main() -> None:
    for src, out, _pt, _en, title, desc in PAGES:
        body = (SRC / f"{src}.html").read_text(encoding="utf-8").replace("<!--#include versoes -->", novidades())
        dest = ROOT / out / "index.html" if out else ROOT / "index.html"
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(page(title, desc, out, body, src), encoding="utf-8")
        print(f"ok  {href(out):12} ← src/pages/{src}.html")


if __name__ == "__main__":
    main()
