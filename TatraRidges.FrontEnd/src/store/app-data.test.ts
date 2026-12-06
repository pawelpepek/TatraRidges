import { Mock } from "vitest"
import { data } from "../domain/__fixtures__/scenarioData"
import { AddRouteInput } from "../domain"
import { RidgeGeometry } from "./ridge-geometry"
import { dataVersion } from "../data-version"

const geometry: RidgeGeometry[] = [
	// ridge 1: P1 – P2
	{ id: 1, line: [[49.2, 20], [49.2005, 20.004], [49.201, 20.01]], profile: [1, 2, 3] },
	// ridge 5: P5 – P6
	{ id: 5, line: [[49.204, 20.04], [49.205, 20.05]], profile: [4, 5] },
]

// A fresh module per test: app-data keeps the loaded data in module variables.
// The data files and the dev server's POST /__data go through fetch (mocked as `http`).
const setup = async () => {
	vi.resetModules()
	const http = vi.fn(async (url: string, init?: RequestInit) => {
		if (url.endsWith("/tatra-data.json")) {
			return new Response(JSON.stringify(data))
		}
		if (url.endsWith("/ridge-geometry.json")) {
			return new Response(JSON.stringify(geometry))
		}
		if (url === "/__data" && init?.method === "POST") {
			return new Response(null, { status: 204 })
		}
		return new Response(null, { status: 404 })
	})
	vi.stubGlobal("fetch", http)
	const module = await import("./app-data")
	return { fetch: module.fetchData, loadGeometry: module.loadRidgeGeometry, http }
}

afterEach(() => {
	vi.unstubAllEnvs()
	vi.unstubAllGlobals()
})

const loads = (http: Mock, file: string) =>
	http.mock.calls.filter(([url]) => url.endsWith(file)).length

// The files sent to the dev server by the writes so far.
const saved = (http: Mock) =>
	http.mock.calls
		.filter(([url]) => url === "/__data")
		.map(([, init]) => JSON.parse(init.body))

describe("fetchData", () => {
	it("answers reads from one load of the data file", async () => {
		const { fetch, http } = await setup()
		const points = await fetch({ method: "GET", location: "point" })
		await fetch({ method: "GET", location: "connection" })
		expect(points).toHaveLength(data.points.length)
		expect(loads(http, "/tatra-data.json")).toBe(1)
	})

	it("reports a failed read and tries again on the next one", async () => {
		const { fetch, http } = await setup()
		http.mockResolvedValueOnce(new Response(null, { status: 503 }))
		await expect(fetch({ method: "GET", location: "point" })).rejects.toThrow(
			"Błąd odczytu danych: HTTP 503"
		)
		expect(await fetch({ method: "GET", location: "point" })).toHaveLength(
			data.points.length
		)
	})

	it("loads the ridge geometry once", async () => {
		const { loadGeometry, http } = await setup()
		expect(await loadGeometry()).toEqual(geometry)
		await loadGeometry()
		expect(loads(http, "/ridge-geometry.json")).toBe(1)
	})

	describe("writes in the development build", () => {
		it("moves a point, drops the lines of its ridges and records it as set by hand", async () => {
			const { fetch, http } = await setup()
			const result = await fetch({
				method: "PUT",
				location: "point/",
				pathPart: 2,
				body: { latitude: 49.2011111, longitude: 20.0111111 },
			})
			expect(result).toBe(true)

			const [files] = saved(http)
			expect(files.tatraData.points.find((p: any) => p.id === 2)).toMatchObject({
				lat: 49.201111,
				lng: 20.011111,
			})
			// ridge 1 ends at P2, ridge 5 does not
			expect(files.ridgeGeometry.map((g: RidgeGeometry) => g.id)).toEqual([5])
			expect(files.manualPoint).toEqual({
				id: 2,
				name: "P2",
				position: [49.201111, 20.011111],
			})

			// The next reads use the changed data without loading the files again.
			const points = (await fetch({ method: "GET", location: "point" })) as any[]
			expect(points.find((p: any) => p.id === 2)).toMatchObject({
				latitude: 49.201111,
				longitude: 20.011111,
			})
			expect(loads(http, "/tatra-data.json")).toBe(1)
		})

		it("deletes a point with its ridges and their lines", async () => {
			const { fetch, http } = await setup()
			expect(
				await fetch({ method: "DELETE", location: "point/", pathPart: 1 })
			).toBe(true)
			const [files] = saved(http)
			expect(files.tatraData.points.some((p: any) => p.id === 1)).toBe(false)
			expect(files.tatraData.ridges.some((r: any) => r.id === 1)).toBe(false)
			expect(files.ridgeGeometry.map((g: RidgeGeometry) => g.id)).toEqual([5])
		})

		it("adds a ridge and returns its id", async () => {
			const { fetch, http } = await setup()
			const id = await fetch({
				method: "POST",
				location: "connection",
				body: { pointId1: 6, pointId2: 10, ridge: true },
			})
			expect(id).toBe(11)
			const [files] = saved(http)
			expect(files.tatraData.ridges.at(-1)).toEqual({
				id: 11,
				pointId1: 6,
				pointId2: 10,
				routes: [],
			})
			expect(files.ridgeGeometry).toBeUndefined()
		})

		it("adds a route", async () => {
			const { fetch, http } = await setup()
			const route: AddRouteInput = {
				pointId1: 2,
				pointId2: 1,
				difficultyValue: 3,
				difficultySign: "-",
				rappeling: false,
				routeType: 2,
				guideDescription: { guideId: 2, page: 15, volume: 1, number: "8 A" },
				routeTime: "01:30:00",
				adjectives: [],
				additionalDescriptions: [],
			}
			expect(
				await fetch({ method: "POST", location: "route", body: route })
			).toEqual({ routeId: 14, pointsRidge: null })
			const [files] = saved(http)
			const ridge = files.tatraData.ridges.find((r: any) => r.id === 1)
			expect(ridge.routes.at(-1)).toMatchObject({ id: 14, routeTimeMin: 90 })
		})

		it("saves a ridge line drawn from either end, from PointId1 and without a profile", async () => {
			const { fetch, http } = await setup()
			const line = [
				[49.2010004, 20.0099996],
				[49.2004, 20.003],
				[49.2, 20],
			]
			expect(
				await fetch({
					method: "PUT",
					location: "connection/line/",
					pathPart: 1,
					body: { line },
				})
			).toBe(true)
			const [files] = saved(http)
			const drawn = {
				id: 1,
				line: [
					[49.2, 20],
					[49.2004, 20.003],
					[49.201, 20.01],
				],
				profile: [],
			}
			expect(files.ridgeGeometry).toEqual([drawn, geometry[1]])
			expect(files.manualLine).toEqual({ id: 1, name: "P1 – P2", line: drawn.line })
			expect(files.tatraData).toBeUndefined()
		})

		it("refuses a line that does not end at the ridge's points", async () => {
			const { fetch, http } = await setup()
			const line = [
				[49.2, 20],
				[49.2011, 20.01],
			]
			await expect(
				fetch({ method: "PUT", location: "connection/line/", pathPart: 1, body: { line } })
			).rejects.toThrow("Linia musi zaczynać się i kończyć w punktach grani.")
			expect(saved(http)).toEqual([])
		})

		it("keeps the data unchanged when the files could not be saved", async () => {
			const { fetch, loadGeometry, http } = await setup()
			await fetch({ method: "GET", location: "point" })
			await loadGeometry()
			http.mockImplementationOnce(
				async () => new Response("Błąd zapisu danych: EACCES", { status: 500 })
			)
			await expect(
				fetch({ method: "DELETE", location: "point/", pathPart: 1 })
			).rejects.toThrow("Błąd zapisu danych: EACCES")
			expect(await fetch({ method: "GET", location: "point" })).toHaveLength(
				data.points.length
			)
		})

		it("sends the versions of the loaded files and then the ones the dev server returns", async () => {
			const { fetch, http } = await setup()
			http.mockImplementation(async (url: string, init?: RequestInit) => {
				if (url.endsWith("/tatra-data.json")) return new Response(JSON.stringify(data))
				if (url.endsWith("/ridge-geometry.json")) return new Response(JSON.stringify(geometry))
				return Response.json({ tatraData: "t2", ridgeGeometry: "g2" })
			})
			await fetch({ method: "DELETE", location: "point/", pathPart: 1 })
			await fetch({ method: "DELETE", location: "point/", pathPart: 6 })
			const [first, second] = saved(http)
			expect(first.base).toEqual({
				tatraData: dataVersion(JSON.stringify(data)),
				ridgeGeometry: dataVersion(JSON.stringify(geometry)),
			})
			expect(second.base).toEqual({ tatraData: "t2", ridgeGeometry: "g2" })
		})

		it("keeps the data when the files changed on disk since the page loaded them", async () => {
			const { fetch, loadGeometry, http } = await setup()
			await fetch({ method: "GET", location: "point" })
			await loadGeometry()
			const stale =
				"Pliki danych zmieniły się na dysku od wczytania strony (ridge-geometry.json), np. po przeliczeniu w tools/elevation. Odśwież stronę i powtórz zmianę."
			http.mockImplementationOnce(async () => new Response(stale, { status: 409 }))
			await expect(
				fetch({ method: "DELETE", location: "point/", pathPart: 1 })
			).rejects.toThrow("Odśwież stronę i powtórz zmianę.")
			expect(await fetch({ method: "GET", location: "point" })).toHaveLength(
				data.points.length
			)
		})

		it("passes domain errors to the notification", async () => {
			const { fetch } = await setup()
			await expect(
				fetch({
					method: "POST",
					location: "connection",
					body: { pointId1: 1, pointId2: 6, ridge: true },
				})
			).rejects.toThrow("powoduje zapętlenie grani")
		})
	})

	describe("in the production build", () => {
		const production = async () => {
			vi.stubEnv("DEV", false)
			return setup()
		}

		it("still answers reads", async () => {
			const { fetch } = await production()
			expect(await fetch({ method: "GET", location: "point" })).toHaveLength(
				data.points.length
			)
		})

		it("refuses writes", async () => {
			const { fetch, http } = await production()
			await expect(
				fetch({ method: "DELETE", location: "point/", pathPart: 7 })
			).rejects.toThrow("Edycja danych jest dostępna tylko w wersji deweloperskiej.")
			expect(saved(http)).toEqual([])
		})
	})
})
