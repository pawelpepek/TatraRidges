"""Poprawki położenia punktów według modelu terenu (LIDAR): data/point-corrections.json dla analyze.py
i export_data.py, który zapisuje je w danych aplikacji.

Przesuwany jest punkt, który analyze.py pewnie dopasował do szczytu albo wcięcia grani (bez uwagi w points.json),
o co najmniej MIN_MOVE m. Punktów ewidentnie złych, czyli takich, przy których w modelu nie ma pasującej formy
(np. wysokość z bazy daleka od każdego pobliskiego szczytu), nie zgadujemy: zostają w miejscu i są na liście
do przejrzenia.

Kolejność: analyze.py, correct_points.py, analyze.py (już na poprawionych punktach), export_data.py. Kolejne
uruchomienia dopisują tylko punkty jeszcze niepoprawione."""

import json

from config import CORRECTIONS, POINTS

MIN_MOVE = 5  # m; mniejsze różnice to dokładność modelu i rysowania punktu


def main():
    corrections = json.loads(CORRECTIONS.read_text(encoding="utf-8")) if CORRECTIONS.exists() else {}

    added = 0
    for p in json.loads(POINTS.read_text(encoding="utf-8")):
        # Raz poprawiony punkt zostaje: ponowne dopasowanie już przesuniętego punktu potrafi przeskoczyć dalej
        if str(p["id"]) in corrections or p.get("manual"):
            continue
        if p.get("lidar") and not p["note"] and p["shift"] >= MIN_MOVE:
            corrections[str(p["id"])] = p["lidar"]
            added += 1
    CORRECTIONS.write_text(json.dumps(corrections, indent=0), encoding="utf-8")

    print(f"nowe poprawki: {added}, razem {len(corrections)} punktów")


if __name__ == "__main__":
    main()
