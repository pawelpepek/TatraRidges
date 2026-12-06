import type { DataFilesChange } from "../../data-files"
import {
	addConnection,
	addRoute,
	AddRouteInput,
	Coordinates,
	deletePoint,
	movePoint,
	NotFoundError,
	RouteCreateResult,
	TatraData,
} from "../domain"
import type { DataVersions } from "../data-version"
import { RidgeGeometry } from "./ridge-geometry"

// The admin's writes (development build only, loaded on demand by app-data.ts): the
// commands of src/domain change the data in memory, then the dev server saves the files
// (POST /__data, data-files.ts).

type LatLng = [number, number]

// The Tatras, as the coordinates of points are checked (domain/coordinates.ts)
const insideTatras = ([lat, lng]: LatLng) =>
	lat >= 49.12 && lat <= 49.29 && lng >= 19.91 && lng <= 20.29

const samePlace = ([lat, lng]: LatLng, point: { lat: number; lng: number }) =>
	Math.abs(lat - point.lat) < 1e-6 && Math.abs(lng - point.lng) < 1e-6

// A ridge line drawn by hand: from either end, stored from PointId1 with its ends exactly
// at the points. The empty profile marks a line waiting for tools/elevation.
export const setRidgeLine = (
	data: TatraData,
	geometry: RidgeGeometry[],
	id: number,
	line: LatLng[]
): RidgeGeometry[] => {
	const ridge = data.ridges.find(r => r.id === id)
	if (ridge === undefined) {
		throw new NotFoundError(`Nie ma grani z Id = ${id}`)
	}
	if (line.length < 2) {
		throw new Error("Linia grani musi mieć co najmniej dwa punkty.")
	}
	if (!line.every(insideTatras)) {
		throw new Error(
			"Każdy punkt linii to [szerokość, długość] w Tatrach (szerokość <49.12; 49.29>, długość <19.91; 20.29>)."
		)
	}
	const point1 = data.points.find(p => p.id === ridge.pointId1)!
	const point2 = data.points.find(p => p.id === ridge.pointId2)!
	const last = line.length - 1
	let oriented: LatLng[]
	if (samePlace(line[0], point1) && samePlace(line[last], point2)) {
		oriented = [...line]
	} else if (samePlace(line[0], point2) && samePlace(line[last], point1)) {
		oriented = [...line].reverse()
	} else {
		throw new Error("Linia musi zaczynać się i kończyć w punktach grani.")
	}
	oriented[0] = [point1.lat, point1.lng]
	oriented[last] = [point2.lat, point2.lng]

	const drawn = { id, line: oriented, profile: [] }
	return [...geometry.filter(g => g.id !== id), drawn].sort((a, b) => a.id - b.id)
}

const withoutRidges = (geometry: RidgeGeometry[], ids: Set<number>) =>
	geometry.filter(g => !ids.has(g.id))

const ridgeName = (data: TatraData, id: number) => {
	const ridge = data.ridges.find(r => r.id === id)!
	const name = (pointId: number) => data.points.find(p => p.id === pointId)!.name
	return `${name(ridge.pointId1)} – ${name(ridge.pointId2)}`
}

// The admin's writes, built by the actions in the production build too (this module is
// not: app-data.ts loads it only in the development build).
export type AdminWrite =
	| { kind: "movePoint"; id: number; coordinates: Coordinates }
	| { kind: "deletePoint"; id: number }
	| { kind: "addConnection"; pointId1: number; pointId2: number }
	| { kind: "addRoute"; route: AddRouteInput }
	| { kind: "setRidgeLine"; id: number; line: LatLng[] }

export interface AdminWriteResults {
	movePoint: void
	deletePoint: void
	// the new ridge's id
	addConnection: number
	addRoute: RouteCreateResult
	setRidgeLine: void
}

interface Change<R> {
	tatraData: TatraData
	ridgeGeometry: RidgeGeometry[]
	result: R
	files: DataFilesChange
}

type Apply = {
	[K in AdminWrite["kind"]]: (
		write: Extract<AdminWrite, { kind: K }>,
		data: TatraData,
		geometry: RidgeGeometry[]
	) => Change<AdminWriteResults[K]>
}

const apply: Apply = {
	movePoint: ({ id, coordinates }, data, geometry) => {
		const points = movePoint(data.points, id, coordinates)
		const point = points.find(p => p.id === id)!
		// The lines of its ridges no longer end at the point; tools/elevation computes them again.
		const touching = new Set(
			data.ridges
				.filter(r => r.pointId1 === id || r.pointId2 === id)
				.map(r => r.id)
		)
		const tatraData = { ...data, points }
		const ridgeGeometry = withoutRidges(geometry, touching)
		return {
			tatraData,
			ridgeGeometry,
			result: undefined,
			files: {
				tatraData,
				ridgeGeometry,
				manualPoint: { id, name: point.name, position: [point.lat, point.lng] },
			},
		}
	},
	deletePoint: ({ id }, data, geometry) => {
		const tatraData = { ...data, ...deletePoint(data, id) }
		const kept = new Set(tatraData.ridges.map(r => r.id))
		const removed = new Set(data.ridges.map(r => r.id).filter(r => !kept.has(r)))
		const ridgeGeometry = withoutRidges(geometry, removed)
		return {
			tatraData,
			ridgeGeometry,
			result: undefined,
			files: { tatraData, ridgeGeometry },
		}
	},
	addConnection: ({ pointId1, pointId2 }, data, geometry) => {
		const { ridges, ridge } = addConnection(data, pointId1, pointId2)
		const tatraData = { ...data, ridges }
		return {
			tatraData,
			ridgeGeometry: geometry,
			result: ridge.id,
			files: { tatraData },
		}
	},
	addRoute: ({ route }, data, geometry) => {
		const { ridges, result } = addRoute(data, route)
		const tatraData = { ...data, ridges }
		return {
			tatraData,
			ridgeGeometry: geometry,
			result,
			files: { tatraData },
		}
	},
	setRidgeLine: ({ id, line }, data, geometry) => {
		const ridgeGeometry = setRidgeLine(data, geometry, id, line)
		const drawn = ridgeGeometry.find(g => g.id === id)!
		return {
			tatraData: data,
			ridgeGeometry,
			result: undefined,
			files: {
				ridgeGeometry,
				manualLine: { id, name: ridgeName(data, id), line: drawn.line },
			},
		}
	},
}

// Saves the files; the dev server answers with the versions of the data files after the
// save, or refuses it (409) when they changed on disk since the page loaded them.
const saveFiles = async (
	files: DataFilesChange
): Promise<DataVersions | undefined> => {
	const response = await fetch("/__data", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(files),
	})
	if (!response.ok) {
		const message = await response.text().catch(() => "")
		throw new Error(message || `Błąd zapisu danych: HTTP ${response.status}`)
	}
	return response.status === 200 ? response.json() : undefined
}

// Applies the write and saves the changed files; the data in memory changes only after
// the files are saved.
export const write = async <W extends AdminWrite>(
	write: W,
	data: TatraData,
	geometry: RidgeGeometry[],
	base: DataVersions
) => {
	// TypeScript cannot tie the handler to the kind of a generic write.
	const run = apply[write.kind] as Apply[W["kind"]]
	const change = run(write as never, data, geometry)
	const versions = await saveFiles({ ...change.files, base })
	return { ...change, versions }
}
