"""Dane aplikacji w git: TatraRidges.FrontEnd/src/data/tatra-data.json (punkty, grani z drogami, słowniki)
i ridge-geometry.json (linie i profile grani). Edytuje je panel administratora w wersji deweloperskiej
(TatraRidges.FrontEnd/data-files.ts) i te skrypty.

Zapis jak w data-files.ts, żeby diff w git pokazywał tylko zmienione wiersze: obiekt główny i jego pola
rozwinięte, każdy element tablicy w jednym wierszu."""

import json
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[2] / "TatraRidges.FrontEnd" / "src" / "data"
TATRA_DATA = DATA_DIR / "tatra-data.json"
RIDGE_GEOMETRY = DATA_DIR / "ridge-geometry.json"


def _plain(value):
    """Liczby całkowite zapisane jako float bez ".0", jak JSON.stringify."""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, list):
        return [_plain(v) for v in value]
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    return value


def _compact(value):
    return json.dumps(_plain(value), ensure_ascii=False, separators=(",", ":"))


def _format(value, indent=""):
    inner = indent + "\t"
    if isinstance(value, dict) and value:
        members = [f"{inner}{json.dumps(k, ensure_ascii=False)}: {_format(v, inner)}" for k, v in value.items()]
        return "{\n" + ",\n".join(members) + "\n" + indent + "}"
    if isinstance(value, list) and value:
        return "[\n" + ",\n".join(inner + _compact(v) for v in value) + "\n" + indent + "]"
    return _compact(value)


def dumps(value):
    return _format(value) + "\n"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, value):
    path.write_text(dumps(value), encoding="utf-8", newline="\n")
