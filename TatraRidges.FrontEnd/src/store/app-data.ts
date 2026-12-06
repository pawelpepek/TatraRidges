import type { TatraData } from "../domain"
import tatraDataUrl from "../data/tatra-data.json?url"
import ridgeGeometryUrl from "../data/ridge-geometry.json?url"
import type { AdminWrite, AdminWriteResults } from "./data-admin"
import { RidgeGeometry } from "./ridge-geometry"
import { dataVersion, type DataFileName, type DataVersions } from "../data-version"

// The data lives in src/data (in git) and is served with the app as two static files
// (hashed names in the build). Editing exists only in the development build: the admin
// panel changes the data with src/domain and the dev server saves the files
// (data-admin.ts, data-files.ts); production gets the changes with the next deploy.
const admin = import.meta.env.DEV ? () => import("./data-admin") : null

// Development build: the versions of the data files as loaded (or last saved); the dev
// server refuses a save when a file changed on disk since then (data-version.ts).
let versions: DataVersions = {}

const loadJson = async <T>(url: string, name: DataFileName): Promise<T> => {
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`HTTP ${response.status}`)
	}
	if (!import.meta.env.DEV) {
		return response.json()
	}
	const text = await response.text()
	versions[name] = dataVersion(text)
	return JSON.parse(text)
}

let tatraData: Promise<TatraData> | null = null
let ridgeGeometry: Promise<RidgeGeometry[]> | null = null

// Loaded once per page load; a failed load is tried again on the next request.
const loadTatraData = () => {
	if (tatraData === null) {
		tatraData = loadJson<TatraData>(tatraDataUrl, "tatraData").catch(error => {
			tatraData = null
			throw new Error(`Błąd odczytu danych: ${error.message}`)
		})
	}
	return tatraData
}

// Ridge lines and profiles (computed by tools/elevation), separate from the rest
// because the map is usable without them.
export const loadRidgeGeometry = () => {
	if (ridgeGeometry === null) {
		ridgeGeometry = loadJson<RidgeGeometry[]>(ridgeGeometryUrl, "ridgeGeometry").catch(error => {
			ridgeGeometry = null
			throw error
		})
	}
	return ridgeGeometry
}

// A read, computed with src/domain from the data.
export const readData = async <T>(query: (data: TatraData) => T): Promise<T> =>
	query(await loadTatraData())

// The admin's write: the data in memory changes only after the dev server saved the files.
export const writeData = async <W extends AdminWrite>(
	write: W
): Promise<AdminWriteResults[W["kind"]]> => {
	if (!admin) {
		throw new Error("Edycja danych jest dostępna tylko w wersji deweloperskiej.")
	}
	// Without the geometry the write fails too: it saves the geometry file as well.
	const change = await (await admin()).write(
		write,
		await loadTatraData(),
		await loadRidgeGeometry(),
		versions
	)
	tatraData = Promise.resolve(change.tatraData)
	ridgeGeometry = Promise.resolve(change.ridgeGeometry)
	versions = change.versions ?? versions
	return change.result
}
