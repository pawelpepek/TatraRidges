import { TatraData } from "../domain"
import tatraDataUrl from "../data/tatra-data.json?url"
import ridgeGeometryUrl from "../data/ridge-geometry.json?url"
import { handleRequest, RequestProps } from "./local-api"
import { RidgeGeometry } from "./ridge-geometry"

// The data lives in src/data (in git) and is served with the app as two static files
// (hashed names in the build). Editing exists only in the development build: the admin
// panel changes the data with src/domain and the dev server saves the files
// (data-admin.ts, data-files.ts); production gets the changes with the next deploy.
const admin = import.meta.env.DEV ? () => import("./data-admin") : null

const loadJson = async <T>(url: string): Promise<T> => {
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`HTTP ${response.status}`)
	}
	return response.json()
}

let tatraData: Promise<TatraData> | null = null
let ridgeGeometry: Promise<RidgeGeometry[]> | null = null

// Loaded once per page load; a failed load is tried again on the next request.
const loadTatraData = () => {
	if (tatraData === null) {
		tatraData = loadJson<TatraData>(tatraDataUrl).catch(error => {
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
		ridgeGeometry = loadJson<RidgeGeometry[]>(ridgeGeometryUrl).catch(error => {
			ridgeGeometry = null
			throw error
		})
	}
	return ridgeGeometry
}

const writes = [
	"PUT point/",
	"DELETE point/",
	"POST connection",
	"POST route",
	"PUT connection/line/",
]

export const fetchData = async (props: RequestProps) => {
	if (writes.includes(`${props.method} ${props.location}`)) {
		if (!admin) {
			throw new Error("Edycja danych jest dostępna tylko w wersji deweloperskiej.")
		}
		// Without the geometry the write fails too: it saves the geometry file as well.
		const change = await (await admin()).write(
			props,
			await loadTatraData(),
			await loadRidgeGeometry()
		)
		tatraData = Promise.resolve(change.tatraData)
		ridgeGeometry = Promise.resolve(change.ridgeGeometry)
		return change.result
	}

	return handleRequest(props, await loadTatraData())
}
