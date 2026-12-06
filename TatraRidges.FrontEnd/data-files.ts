import { readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import type { IncomingMessage } from "node:http"
import type { Plugin } from "vite"

// The data lives in src/data (in git): the admin panel of the development build changes it
// in the browser (src/store/data-admin.ts) and sends the files here, to POST /__data.
// Production has no writes; changes reach it with the next build and deploy.

const dataDir = new URL("./src/data/", import.meta.url)
const elevationDir = new URL("../tools/elevation/", import.meta.url)

export const dataFile = {
	tatraData: new URL("tatra-data.json", dataDir),
	ridgeGeometry: new URL("ridge-geometry.json", dataDir),
	manualPoints: new URL("manual-points.json", elevationDir),
	manualLines: new URL("manual-lines.json", elevationDir),
}

// Like data_files.py in tools/elevation, so the scripts and the admin panel write the same
// text and a diff shows only the changed rows: the root and its members expanded, every
// array element on one line.
export const formatDataFile = (value: unknown) => {
	const format = (item: unknown, indent: string): string => {
		const inner = indent + "\t"
		if (Array.isArray(item) && item.length > 0) {
			const rows = item.map(element => inner + JSON.stringify(element))
			return `[\n${rows.join(",\n")}\n${indent}]`
		}
		if (item !== null && typeof item === "object" && Object.keys(item).length > 0) {
			const members = Object.entries(item).map(
				([key, member]) => `${inner}${JSON.stringify(key)}: ${format(member, inner)}`
			)
			return `{\n${members.join(",\n")}\n${indent}}`
		}
		return JSON.stringify(item)
	}
	return format(value, "") + "\n"
}

type ManualEntries = [string, Record<string, unknown>][]

// The entries of manual-points.json or manual-lines.json in the file's order: JavaScript
// objects put keys like "1198" in numeric order, the elevation scripts keep the order they
// were added in.
export const parseManualFile = (text: string): ManualEntries => {
	const entries = JSON.parse(text) as Record<string, Record<string, unknown>>
	const order = [...text.matchAll(/^\t"([^"]+)": /gm)].map(match => match[1])
	return order.map(id => [id, entries[id]])
}

// Like dump() of the elevation scripts: tabs, coordinate pairs on one line.
export const formatManualFile = (entries: ManualEntries) => {
	const rows = entries.map(([id, entry]) => {
		const value = JSON.stringify(entry, null, "\t").replace(/\n/g, "\n\t")
		return `\t${JSON.stringify(id)}: ${value}`
	})
	const text = rows.length > 0 ? `{\n${rows.join(",\n")}\n}` : "{}"
	return text.replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, "[$1, $2]") + "\n"
}

type LatLng = [number, number]

export interface DataFilesChange {
	tatraData?: unknown
	ridgeGeometry?: unknown
	// A point moved in the admin panel: its position wins over the corrections of tools/elevation.
	manualPoint?: { id: number; name: string; position: LatLng }
	// A ridge line drawn by hand, from PointId1: tools/elevation looks for the ridge near it.
	manualLine?: { id: number; name: string; line: LatLng[] }
}

const readManual = async (file: URL): Promise<ManualEntries> => {
	try {
		return parseManualFile(await readFile(file, "utf-8"))
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") {
			return []
		}
		throw error
	}
}

// Adds the entry at the end or replaces it in place, unless it already has this value
// (then it keeps its reason).
const recordManual = async (
	file: URL,
	id: number,
	name: string,
	key: "position" | "line",
	value: unknown,
	reason: string
) => {
	const entries = await readManual(file)
	const index = entries.findIndex(([entryId]) => entryId === String(id))
	if (index >= 0 && JSON.stringify(entries[index][1][key]) === JSON.stringify(value)) {
		return
	}
	const entry: ManualEntries[number] = [String(id), { name, [key]: value, reason }]
	if (index >= 0) {
		entries[index] = entry
	} else {
		entries.push(entry)
	}
	await writeFile(file, formatManualFile(entries), "utf-8")
}

export const saveDataFiles = async (change: DataFilesChange, today: string) => {
	if (change.tatraData !== undefined) {
		await writeFile(dataFile.tatraData, formatDataFile(change.tatraData), "utf-8")
	}
	if (change.ridgeGeometry !== undefined) {
		await writeFile(dataFile.ridgeGeometry, formatDataFile(change.ridgeGeometry), "utf-8")
	}
	if (change.manualPoint !== undefined) {
		const { id, name, position } = change.manualPoint
		await recordManual(
			dataFile.manualPoints,
			id,
			name,
			"position",
			position,
			`Przesunięty ręcznie w panelu administratora (${today}).`
		)
	}
	if (change.manualLine !== undefined) {
		const { id, name, line } = change.manualLine
		await recordManual(
			dataFile.manualLines,
			id,
			name,
			"line",
			line,
			`Narysowana ręcznie w panelu administratora (${today}).`
		)
	}
}

const readBody = async (request: IncomingMessage) => {
	const chunks: Buffer[] = []
	for await (const chunk of request) {
		chunks.push(chunk as Buffer)
	}
	return Buffer.concat(chunks).toString("utf-8")
}

// Only from the app itself: a JSON request (other sites cannot send one without CORS,
// which the dev server allows only for localhost) from the dev server's own origin, if any.
const isOwnRequest = (request: IncomingMessage) => {
	const origin = request.headers.origin
	return (
		request.headers["content-type"] === "application/json" &&
		(origin === undefined || new URL(origin).host === request.headers.host)
	)
}

export const dataFilesPlugin = (): Plugin => ({
	name: "data-files",
	apply: "serve",
	config: () => ({
		// The admin panel already has the changed data; a reload would only lose its state.
		server: { watch: { ignored: [fileURLToPath(dataDir) + "**"] } },
	}),
	configureServer(server) {
		server.middlewares.use("/__data", async (request, response) => {
			if (request.method !== "POST" || !isOwnRequest(request)) {
				response.statusCode = 403
				response.end()
				return
			}
			try {
				const today = new Date().toISOString().slice(0, 10)
				await saveDataFiles(JSON.parse(await readBody(request)), today)
				response.statusCode = 204
				response.end()
			} catch (error) {
				response.statusCode = 500
				response.setHeader("Content-Type", "text/plain; charset=utf-8")
				response.end(`Błąd zapisu danych: ${(error as Error).message}`)
			}
		})
	},
})
