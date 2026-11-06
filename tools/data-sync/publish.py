"""Porównuje dane lokalnej bazy (wersja deweloperska, w której się edytuje) z produkcją i zapisuje SQL,
który przenosi zmiany na produkcję.

Obie bazy czyta tymi samymi publicznymi funkcjami co strona: get_tatra_data() i get_ridge_geometry(),
z adresami i kluczami anon z TatraRidges.FrontEnd/.env (produkcja) i .env.development (lokalna).
Hasła do bazy nie są potrzebne. Porównuje punkty (wszystkie pola), grani, drogi (pola, przymiotniki,
opisy dodatkowe) oraz linie i profile grani.

SQL (out/publish-*.sql) uruchamia się na produkcji w edytorze SQL. Jest jednym blokiem: każda zmiana
sprawdza, że na produkcji jest dokładnie to, co było przy porównaniu (stare wartości zmienianych pól,
liczba wierszy), i inaczej przerywa całość, więc nic nie zmieni się w połowie. Nowe wiersze dostają
id z lokalnej bazy: produkcja jest tylko do odczytu, więc te id są tam wolne.

    python tools/data-sync/publish.py            # raport i SQL zmian lokalnych względem produkcji
    python tools/data-sync/publish.py --reverse  # odwrotnie: SQL dla bazy lokalnej, cofający ją do produkcji
    python tools/data-sync/publish.py --check    # tylko raport; kod wyjścia 1, gdy są różnice
"""

import argparse
import json
import math
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FRONTEND = ROOT / "TatraRidges.FrontEnd"
SOURCES = {"produkcja": FRONTEND / ".env", "lokalna": FRONTEND / ".env.development"}
OUT = Path(__file__).parent / "out"

POINT_FIELDS = {
    "name": "Name",
    "altName": "AlternativeName",
    "evaluation": "Evaluation",
    "precisedEvaluation": "PrecisedEvaluation",
    "lat": "Latitude",
    "lng": "Longitude",
    "wikiLat": "WikiLatitude",
    "wikiLng": "WikiLongitude",
    "wikiAddress": "WikiAddress",
    "pointTypeId": "PointTypeId",
}
ROUTE_FIELDS = {
    "consistentDirection": "ConsistentDirection",
    "difficultyId": "DifficultyId",
    "difficultyDetailId": "DifficultyDetailId",
    "rappeling": "Rappeling",
    "routeTypeId": "RouteTypeId",
    "routeTimeMin": "RouteTime",
    "guideId": "GuideId",
    "guideNumber": "GuideNumber",
    "guidePage": "GuidePage",
    "guideVolume": "GuideVolume",
}
# Kolumny, których wymaga ten SQL; brak którejś znaczy, że na bazie brakuje migracji
REQUIRED_COLUMNS = [
    ("Routes", "GuideId", "20261102120000_fold_guide_descriptions"),
    ("PointsConnections", "Line", "20261104120000_ridge_geometry"),
]


def read_env(path):
    values = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values["VITE_SUPABASE_URL"].rstrip("/"), values["VITE_SUPABASE_KEY"]


def rpc(url, key, function):
    request = urllib.request.Request(
        f"{url}/rest/v1/rpc/{function}",
        data=b"{}",
        method="POST",
        headers={"apikey": key, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.load(response)
    except OSError as error:
        sys.exit(f"Nie da się odczytać {function}() z {url}: {error}")


def load(name):
    url, key = read_env(SOURCES[name])
    data = rpc(url, key, "get_tatra_data")
    geometry = rpc(url, key, "get_ridge_geometry")
    points = {p["id"]: p for p in data["points"]}
    ridges = {r["id"]: r for r in data["ridges"]}
    routes = {route["id"]: (r["id"], route) for r in data["ridges"] for route in r["routes"]}
    lines = {g["id"]: (g["line"], g["profile"]) for g in geometry}
    return {"url": url, "points": points, "ridges": ridges, "routes": routes, "lines": lines, "params": data["params"]}


def literal(value):
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return repr(value)
    return "'" + str(value).replace("'", "''") + "'"


def column_value(field, value):
    """Wartość pola z JSON jako wyrażenie SQL kolumny (czas drogi jest w JSON w minutach)."""
    return f"make_interval(mins => {int(value)})" if field == "routeTimeMin" else literal(value)


def column_guard(field, column, value):
    if field == "routeTimeMin":
        return f'(extract(epoch from "{column}") / 60)::integer = {int(value)}'
    return f'"{column}" is not distinct from {literal(value)}'


def distance(a, b):
    """Metry między punktami {lat, lng} (przybliżenie płaskie, wystarczy na kilkaset metrów)."""
    dy = (a["lat"] - b["lat"]) * 111_320
    dx = (a["lng"] - b["lng"]) * 111_320 * math.cos(math.radians(a["lat"]))
    return math.hypot(dx, dy)


class Patch:
    """Instrukcje SQL z oczekiwaną liczbą zmienionych wierszy; inna liczba przerywa całość."""

    def __init__(self):
        self.lines = []
        self.drawn = []  # grani z liniami narysowanymi ręcznie, jeszcze bez profilu

    def comment(self, text):
        self.lines.append(f"\t-- {text}")

    def run(self, sql, rows, message):
        self.lines.append(f"\t{sql};")
        self.lines.append("\tget diagnostics n = row_count;")
        self.lines.append(f"\tif n <> {rows} then raise exception '%', {literal(message)}; end if;")

    def statements(self):
        return sum(1 for line in self.lines if line.startswith("\tget diagnostics"))


def compare(base, target):
    """Raport (lista linii) i SQL, który zmienia bazę `base` w `target`."""
    report, patch = [], Patch()
    names = {**base["points"], **target["points"]}

    def name(pid):
        return names[pid]["name"] if pid in names else f"punkt {pid}"

    def ridge_name(ridge):
        return f"{name(ridge['pointId1'])} – {name(ridge['pointId2'])}"

    if base["params"] != target["params"]:
        report.append("UWAGA: słowniki (przymiotniki, trudności, przewodniki…) się różnią; tego narzędzie nie przenosi.")

    bp, tp = base["points"], target["points"]
    br, tr = base["ridges"], target["ridges"]
    bro, tro = base["routes"], target["routes"]

    for rid in br.keys() & tr.keys():
        if (br[rid]["pointId1"], br[rid]["pointId2"]) != (tr[rid]["pointId1"], tr[rid]["pointId2"]):
            sys.exit(f"Grań {rid} łączy inne punkty niż w bazie docelowej; tego narzędzie nie obsługuje.")
    for route_id in bro.keys() & tro.keys():
        if bro[route_id][0] != tro[route_id][0]:
            sys.exit(f"Droga {route_id} należy do innej grani niż w bazie docelowej; tego narzędzie nie obsługuje.")

    # 1. Usunięcia: drogi z grani, które zostają, potem grani (z drogami, kaskadowo), potem punkty
    removed_ridges = sorted(br.keys() - tr.keys())
    for route_id in sorted(bro.keys() - tro.keys()):
        ridge_id, _ = bro[route_id]
        if ridge_id in removed_ridges:
            continue
        report.append(f"Droga usunięta: {route_id} na grani {ridge_name(br[ridge_id])}")
        patch.comment(f"usunięcie drogi {route_id} ({ridge_name(br[ridge_id])})")
        patch.run(
            f'delete from public."Routes" where "Id" = {route_id} and "PointsConnectionId" = {ridge_id}',
            1,
            f"Na bazie nie ma drogi {route_id} na grani {ridge_id}.",
        )
    for rid in removed_ridges:
        ridge = br[rid]
        report.append(f"Grań usunięta: {ridge_name(ridge)} (z drogami: {len(ridge['routes'])})")
        patch.comment(f"usunięcie grani {rid} ({ridge_name(ridge)}) z drogami")
        patch.run(
            f'delete from public."PointsConnections" where "Id" = {rid} '
            f'and "PointId1" = {ridge["pointId1"]} and "PointId2" = {ridge["pointId2"]}',
            1,
            f"Na bazie nie ma grani {rid} ({ridge_name(ridge)}).",
        )
    for pid in sorted(bp.keys() - tp.keys()):
        report.append(f"Punkt usunięty: {name(pid)} ({pid})")
        patch.comment(f"usunięcie punktu {pid} ({name(pid)})")
        patch.run(f'delete from public."MountainPoints" where "Id" = {pid}', 1, f"Na bazie nie ma punktu {pid}.")

    # 2. Punkty: nowe i zmienione pola (zmiana położenia czyści na bazie linie grani punktu, wyzwalacz)
    moved = set()
    for pid in sorted(tp.keys() - bp.keys()):
        p = tp[pid]
        report.append(f"Punkt dodany: {p['name']} ({pid}) {p['lat']}, {p['lng']}")
        columns = ", ".join(f'"{c}"' for c in ["Id", *POINT_FIELDS.values()])
        values = ", ".join([str(pid), *(literal(p[f]) for f in POINT_FIELDS)])
        patch.comment(f"nowy punkt {pid} ({p['name']})")
        patch.run(f'insert into public."MountainPoints" ({columns}) values ({values})', 1, f"Nie udało się dodać punktu {pid}.")
    for pid in sorted(bp.keys() & tp.keys()):
        old, new = bp[pid], tp[pid]
        changed = [f for f in POINT_FIELDS if old[f] != new[f]]
        if not changed:
            continue
        if "lat" in changed or "lng" in changed:
            moved.add(pid)
            report.append(
                f"Punkt przesunięty: {new['name']} ({pid}) {old['lat']}, {old['lng']} -> {new['lat']}, {new['lng']} "
                f"({distance(old, new):.0f} m)"
            )
        for f in changed:
            if f not in ("lat", "lng"):
                report.append(f"Punkt zmieniony: {new['name']} ({pid}) {f}: {old[f]!r} -> {new[f]!r}")
        sets = ", ".join(f'"{POINT_FIELDS[f]}" = {literal(new[f])}' for f in changed)
        guards = " and ".join(column_guard(f, POINT_FIELDS[f], old[f]) for f in changed)
        patch.comment(f"punkt {pid} ({new['name']}): {', '.join(changed)}")
        patch.run(
            f'update public."MountainPoints" set {sets} where "Id" = {pid} and {guards}',
            1,
            f"Punkt {pid} ({new['name']}) jest na bazie inny niż przy porównaniu.",
        )

    # 3. Nowe grani
    for rid in sorted(tr.keys() - br.keys()):
        ridge = tr[rid]
        report.append(f"Grań dodana: {ridge_name(ridge)} ({rid})")
        patch.comment(f"nowa grań {rid} ({ridge_name(ridge)})")
        patch.run(
            f'insert into public."PointsConnections" ("Id", "PointId1", "PointId2", "Ridge") '
            f'values ({rid}, {ridge["pointId1"]}, {ridge["pointId2"]}, true)',
            1,
            f"Nie udało się dodać grani {rid}.",
        )

    # 4. Drogi: nowe i zmienione, z przymiotnikami i opisami dodatkowymi
    def children(route_id, route, replace_old=None):
        if replace_old is not None:
            patch.run(
                f'delete from public."DescriptionAdjectivePairs" where "RouteId" = {route_id}',
                len(replace_old["adjectiveIds"]),
                f"Przymiotniki drogi {route_id} są na bazie inne niż przy porównaniu.",
            )
            patch.run(
                f'delete from public."AdditionalDescriptions" where "RouteId" = {route_id}',
                len(replace_old["additional"]),
                f"Opisy dodatkowe drogi {route_id} są na bazie inne niż przy porównaniu.",
            )
        if route["adjectiveIds"]:
            values = ", ".join(f"({route_id}, {literal(a)})" for a in route["adjectiveIds"])
            patch.run(
                f'insert into public."DescriptionAdjectivePairs" ("RouteId", "AdjectiveId") values {values}',
                len(route["adjectiveIds"]),
                f"Nie udało się dodać przymiotników drogi {route_id}.",
            )
        if route["additional"]:
            values = ", ".join(f"({route_id}, {literal(a['description'])}, {literal(a['warning'])})" for a in route["additional"])
            patch.run(
                f'insert into public."AdditionalDescriptions" ("RouteId", "Description", "Warning") values {values}',
                len(route["additional"]),
                f"Nie udało się dodać opisów dodatkowych drogi {route_id}.",
            )

    for route_id in sorted(tro.keys() - bro.keys()):
        ridge_id, route = tro[route_id]
        report.append(f"Droga dodana: {route_id} na grani {ridge_name(tr[ridge_id])}")
        columns = ", ".join(f'"{c}"' for c in ["Id", "PointsConnectionId", *ROUTE_FIELDS.values()])
        values = ", ".join([str(route_id), str(ridge_id), *(column_value(f, route[f]) for f in ROUTE_FIELDS)])
        patch.comment(f"nowa droga {route_id} ({ridge_name(tr[ridge_id])})")
        patch.run(f'insert into public."Routes" ({columns}) values ({values})', 1, f"Nie udało się dodać drogi {route_id}.")
        children(route_id, route)
    for route_id in sorted(bro.keys() & tro.keys()):
        ridge_id, new = tro[route_id]
        old = bro[route_id][1]
        changed = [f for f in ROUTE_FIELDS if old[f] != new[f]]
        lists_changed = old["adjectiveIds"] != new["adjectiveIds"] or old["additional"] != new["additional"]
        if not changed and not lists_changed:
            continue
        what = changed + (["przymiotniki/opisy"] if lists_changed else [])
        report.append(f"Droga zmieniona: {route_id} na grani {ridge_name(tr[ridge_id])}: {', '.join(what)}")
        patch.comment(f"droga {route_id} ({ridge_name(tr[ridge_id])}): {', '.join(what)}")
        if changed:
            sets = ", ".join(f'"{ROUTE_FIELDS[f]}" = {column_value(f, new[f])}' for f in changed)
            guards = " and ".join(column_guard(f, ROUTE_FIELDS[f], old[f]) for f in changed)
            patch.run(
                f'update public."Routes" set {sets} where "Id" = {route_id} and {guards}',
                1,
                f"Droga {route_id} jest na bazie inna niż przy porównaniu.",
            )
        if lists_changed:
            children(route_id, new, replace_old=old)

    # 5. Linie i profile grani: tam, gdzie się różnią, i na graniach przesuniętych punktów (wyzwalacz je wyczyścił)
    bl, tl = base["lines"], target["lines"]
    without = []
    updated = 0
    for rid in sorted(tr):
        ridge = tr[rid]
        touches_moved = ridge["pointId1"] in moved or ridge["pointId2"] in moved
        if rid not in tl:
            without.append(ridge_name(ridge))
        if bl.get(rid) == tl.get(rid) and not touches_moved:
            continue
        if rid not in tl and rid not in bl:
            continue
        updated += 1
        if rid in tl:
            line, profile = tl[rid]
            sets = f'"Line" = {literal(json.dumps(line))}::jsonb, "Profile" = \'{{{",".join(map(str, profile))}}}\'::smallint[]'
        else:
            sets = '"Line" = null, "Profile" = null'
        patch.comment(f"linia i profil grani {rid} ({ridge_name(ridge)})")
        patch.run(
            f'update public."PointsConnections" set {sets} where "Id" = {rid}',
            1,
            f"Na bazie nie ma grani {rid}.",
        )
    if updated:
        report.append(f"Linie i profile grani do przeniesienia: {updated}")
    # Linia narysowana ręcznie (set_ridge_line) ma pusty profil: to wskazówka dla tools/elevation
    drawn = sorted(rid for rid, (_, profile) in tl.items() if not profile and rid in tr)
    if drawn:
        report.append(f"Linie narysowane ręcznie, bez profilu (do przeliczenia w tools/elevation): {len(drawn)}")
        report.extend(f"  {rid}: {ridge_name(tr[rid])}" for rid in drawn)
    patch.drawn = drawn
    if without:
        report.append(f"UWAGA: grani bez linii w bazie docelowej (będą proste, przelicz je przed publikacją): {len(without)}")
        report.extend(f"  {n}" for n in without[:20])
        if len(without) > 20:
            report.append(f"  … i {len(without) - 20} więcej")

    # 6. Sekwencje identyfikatorów za największymi id (nowe wiersze mają id z bazy docelowej)
    if tp.keys() - bp.keys() or tr.keys() - br.keys() or tro.keys() - bro.keys():
        patch.comment("sekwencje identyfikatorów za największymi id")
        for table in ("MountainPoints", "PointsConnections", "Routes"):
            patch.lines.append(
                f"\tperform setval(s, m) from (select pg_get_serial_sequence('public.\"{table}\"', 'Id') as s, "
                f'(select max("Id") from public."{table}") as m) x '
                f"where m > coalesce(pg_sequence_last_value(s::regclass), 0);"
            )

    return report, patch


def write_sql(patch, base_name, target_name, path):
    checks = "\n".join(
        f"\tif not exists (select 1 from information_schema.columns where table_schema = 'public' "
        f"and table_name = '{table}' and column_name = '{column}') then\n"
        f"\t\traise exception '%', {literal(f'Na bazie brakuje migracji {migration}.')};\n\tend if;"
        for table, column, migration in REQUIRED_COLUMNS
    )
    sql = [
        f"-- Wygenerowane przez tools/data-sync/publish.py {datetime.now():%Y-%m-%d %H:%M}:",
        f"-- zmienia dane bazy „{base_name}” w dane bazy „{target_name}”. Uruchom na bazie „{base_name}”.",
        "-- Całość w jednym bloku: inna niż przy porównaniu wartość na bazie przerywa wszystko.",
        "begin;",
        "do $publish$",
        "declare",
        "\tn bigint;",
        "begin",
        checks,
        *patch.lines,
        "end",
        "$publish$;",
        "commit;",
    ]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(sql) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reverse", action="store_true", help="SQL dla bazy lokalnej, cofający ją do stanu produkcji")
    parser.add_argument("--check", action="store_true", help="tylko raport, bez SQL; kod wyjścia 1, gdy są różnice")
    parser.add_argument("--out", type=Path, help="plik SQL (domyślnie out/publish-RRRRMMDD-GGMM.sql)")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")

    base_name, target_name = ("lokalna", "produkcja") if args.reverse else ("produkcja", "lokalna")
    base, target = load(base_name), load(target_name)
    report, patch = compare(base, target)

    print(f"Baza „{base_name}” ({base['url']}) -> „{target_name}” ({target['url']})")
    if not patch.statements():
        print("\n".join(report) if report else "Bez różnic: dane obu baz są takie same.")
        return
    print("\n".join(report))
    if args.check:
        sys.exit(1)
    if patch.drawn and not args.reverse:
        sys.exit(
            "\nSQL nie powstał: linie narysowane ręcznie trzeba najpierw przeliczyć (tools/elevation), "
            "żeby grań trafiła na model terenu i dostała profil."
        )
    prefix = "revert" if args.reverse else "publish"
    path = args.out or OUT / f"{prefix}-{datetime.now():%Y%m%d-%H%M}.sql"
    write_sql(patch, base_name, target_name, path)
    print(f"\nSQL ({patch.statements()} zmian): {path}")
    print(f"Uruchom go na bazie „{base_name}”, a potem to narzędzie jeszcze raz: powinno nie znaleźć różnic.")


if __name__ == "__main__":
    main()
