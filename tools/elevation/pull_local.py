"""Pobiera dane z lokalnej bazy (wersja deweloperska, w której się edytuje) do data/tatra-data.json
i dopisuje zmiany zrobione ręcznie w panelu administratora do plików w git:

- punkty przesunięte względem produkcji -> manual-points.json (położenie z bazy lokalnej);
- linie grani narysowane ręcznie (pusty profil, set_ridge_line) -> manual-lines.json.

Wpisy już obecne w tych plikach zostają, chyba że baza lokalna ma nowsze położenie albo nowszą linię.
Potem: przejrzeć wpisy (np. czy punkt trafia w wierzchołek), analyze.py, export_sql.py, wgrać
data/ridge-geometry.sql do bazy lokalnej (npm run db:load-geometry) i opublikować (npm run db:publish).
"""

import json
import re
import sys
from datetime import date
from pathlib import Path

from config import MANUAL_LINES, MANUAL_POINTS, TATRA_DATA, load_manual_lines, load_manual_points

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "data-sync"))
from publish import SOURCES, read_env, rpc  # noqa: E402


def dump(value):
    """JSON z tabulatorami, ale pary współrzędnych w jednej linii, jak w plikach w git."""
    text = json.dumps(value, ensure_ascii=False, indent="\t")
    text = re.sub(r"\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]", r"[\1, \2]", text)
    return text + "\n"


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    url, key = read_env(SOURCES["lokalna"])
    local = rpc(url, key, "get_tatra_data")
    geometry = rpc(url, key, "get_ridge_geometry")
    prod_url, prod_key = read_env(SOURCES["produkcja"])
    production = {p["id"]: p for p in rpc(prod_url, prod_key, "get_tatra_data")["points"]}

    TATRA_DATA.write_text(json.dumps(local, ensure_ascii=False), encoding="utf-8")
    print(f"{TATRA_DATA.name}: {len(local['points'])} punktów, {len(local['ridges'])} grani z bazy lokalnej")

    today = date.today().isoformat()
    points = {p["id"]: p for p in local["points"]}

    manual = load_manual_points()
    for p in local["points"]:
        old = production.get(p["id"])
        position = [p["lat"], p["lng"]]
        if old is None or [old["lat"], old["lng"]] == position:
            continue
        entry = manual.get(str(p["id"]))
        if entry is not None and entry["position"] == position:
            continue
        manual[str(p["id"])] = {
            "name": p["name"],
            "position": position,
            "reason": f"Przesunięty ręcznie w panelu administratora ({today}).",
        }
        print(f"manual-points.json: {p['name']} ({p['id']}) -> {position[0]}, {position[1]}")
    MANUAL_POINTS.write_text(dump(manual), encoding="utf-8")

    lines = load_manual_lines()
    ridges = {r["id"]: r for r in local["ridges"]}
    for g in geometry:
        if g["profile"] or g["id"] not in ridges:
            continue
        ridge = ridges[g["id"]]
        entry = lines.get(str(g["id"]))
        if entry is not None and entry["line"] == g["line"]:
            continue
        name = f"{points[ridge['pointId1']]['name']} – {points[ridge['pointId2']]['name']}"
        lines[str(g["id"])] = {
            "name": name,
            "line": g["line"],
            "reason": f"Narysowana ręcznie w panelu administratora ({today}).",
        }
        print(f"manual-lines.json: {name} ({g['id']}), {len(g['line'])} wierzchołków")
    MANUAL_LINES.write_text(dump(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
