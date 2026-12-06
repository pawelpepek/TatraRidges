import { data } from "../domain/__fixtures__/scenarioData"
import { getMountainPoints, getParameters } from "../domain"
import type { MountainPoint } from "../components/types"
import type { AddRoute } from "./routeTypes"
import type { RidgeGeometry } from "./ridge-geometry"
import type { AppDispatch } from "./index"

// Freezing tests of the data actions (map-actions.ts, saveRidgeLine, loadRidgeGeometry):
// what the components get from dispatching them (the store's state, the notifications on
// the way and the thunk's result) before dataDispatcher and the request-shaped layer under
// it (app-data, local-api, data-admin) are simplified. They run the real store and the
// real data layer; only fetch (the data files and the dev server's POST /__data) is mocked.
// Some expectations record current quirks, marked "Current behaviour": a refactor that
// changes one should change its expectation deliberately.

const geometry: RidgeGeometry[] = [
	// ridge 1: P1 – P2
	{
		id: 1,
		line: [
			[49.2, 20],
			[49.2005, 20.004],
			[49.201, 20.01],
		],
		profile: [1, 2, 3],
	},
	// ridge 5: P5 – P6
	{
		id: 5,
		line: [
			[49.204, 20.04],
			[49.205, 20.05],
		],
		profile: [4, 5],
	},
]

interface Notification {
	status: string
	message: string
}

// A fresh store and data layer per test: app-data keeps the loaded data in module variables.
const setup = async () => {
	vi.resetModules()
	const server = {
		geometry: () => new Response(JSON.stringify(geometry)),
		save: () => new Response(null, { status: 204 }),
	}
	const http = vi.fn(async (url: string, init?: RequestInit) => {
		if (url.endsWith("/tatra-data.json")) {
			return new Response(JSON.stringify(data))
		}
		if (url.endsWith("/ridge-geometry.json")) {
			return server.geometry()
		}
		if (url === "/__data" && init?.method === "POST") {
			return server.save()
		}
		return new Response(null, { status: 404 })
	})
	vi.stubGlobal("fetch", http)

	const store = (await import("./index")).default
	const actions = await import("./map-actions")
	const { pointsActions } = await import("./map-slice")
	const { routeFormActions } = await import("./route-form-slice")
	const { saveRidgeLine, lineEditActions } = await import("./line-edit-slice")
	const { loadRidgeGeometry } = await import("./ridge-geometry-slice")

	// The notifications shown since the last run().
	const notifications: Notification[] = []
	let last = store.getState().ui.notification
	store.subscribe(() => {
		const notification = store.getState().ui.notification
		if (notification !== last) {
			notifications.push({ ...notification })
			last = notification
		}
	})

	type Thunk = (dispatch: AppDispatch) => Promise<unknown>
	const run = async (thunk: Thunk) => {
		notifications.length = 0
		const result = await store.dispatch(thunk)
		return { result, notifications: [...notifications] }
	}

	// The map as the page has it after its start: points, then ridges.
	const loadMap = async () => {
		await run(actions.fetchPointsData())
		await run(actions.fetchConnectionsData())
	}

	const state = () => store.getState()
	const point = (id: number) => state().map.points.find(p => p.id === id)!

	// The files sent to the dev server so far.
	const saved = () =>
		http.mock.calls
			.filter(([url]) => url === "/__data")
			.map(([, init]) => JSON.parse(String(init!.body)))

	return {
		store,
		state,
		point,
		run,
		loadMap,
		saved,
		server,
		actions,
		pointsActions,
		routeFormActions,
		saveRidgeLine,
		lineEditActions,
		loadRidgeGeometry,
	}
}

afterEach(() => {
	vi.unstubAllEnvs()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

const pending = (message: string): Notification => ({
	status: "pending",
	message,
})
const ok: Notification = { status: "success", message: "Ok" }
const error = (message: string): Notification => ({ status: "error", message })

const connectionEnds = (
	connections: { id: number; point1: MountainPoint; point2: MountainPoint }[]
) => connections.map(c => [c.id, c.point1.id, c.point2.id])

const allRidges = data.ridges.map(r => [r.id, r.pointId1, r.pointId2])

const route = (pointId1: number, pointId2: number): AddRoute => ({
	pointId1,
	pointId2,
	difficultyValue: 3,
	difficultySign: "-",
	rappeling: false,
	routeType: 2,
	guideDescription: { guideId: 2, page: 15, volume: 1, number: "8 A" },
	routeTime: "01:30:00",
	adjectives: [],
	additionalDescriptions: [],
})

describe("data actions", () => {
	describe("reads", () => {
		it("fetchPointsData puts the points into the store with the data sources spinner", async () => {
			const { run, actions, state } = await setup()
			expect(state().map.pointsOk).toBe(false)

			const { result, notifications } = await run(actions.fetchPointsData())

			expect(result).toBe(true)
			expect(notifications).toEqual([
				{ status: "pendingInfo", message: "Wczytywanie danych..." },
				ok,
			])
			expect(state().map.points).toEqual(getMountainPoints(data.points))
			expect(state().map.pointsOk).toBe(true)
		})

		it("fetchConnectionsData links the ridges to the loaded points", async () => {
			const { run, actions, state, point } = await setup()
			await run(actions.fetchPointsData())

			const { result, notifications } = await run(
				actions.fetchConnectionsData()
			)

			expect(result).toBe(true)
			expect(notifications).toEqual([
				{ status: "pendingInfo", message: "Wczytywanie danych..." },
				ok,
			])
			expect(connectionEnds(state().map.connections)).toEqual(allRidges)
			expect(state().map.connections[0].point1).toBe(point(1))
		})

		it("fetchConnectionsData before the points leaves out the ridges", async () => {
			const { run, actions, state } = await setup()
			expect((await run(actions.fetchConnectionsData())).result).toBe(true)
			expect(state().map.connections).toEqual([])
		})

		it("getRidge shows the route between the points", async () => {
			const { run, actions, state, loadMap } = await setup()
			await loadMap()

			const { result, notifications } = await run(actions.getRidge(1, 6))

			expect(result).toBe(true)
			expect(notifications).toEqual([pending("Wczytywanie danych..."), ok])
			expect(state().ui.visiblePanel).toBe("route")
			const container = state().map.ridgeInfo.ridgesContainer
			expect(
				container.map(c => [
					c.pointsConnectionId,
					c.pointId1,
					c.pointId2,
					c.point1?.id,
					c.point2?.id,
					c.selectedId,
				])
			).toMatchInlineSnapshot(`
				[
				  [
				    1,
				    1,
				    2,
				    1,
				    2,
				    1,
				  ],
				  [
				    2,
				    2,
				    3,
				    2,
				    3,
				    5,
				  ],
				  [
				    3,
				    3,
				    4,
				    3,
				    4,
				    6,
				  ],
				  [
				    4,
				    4,
				    5,
				    4,
				    5,
				    8,
				  ],
				  [
				    5,
				    5,
				    6,
				    5,
				    6,
				    9,
				  ],
				]
			`)
			expect(state().map.ridgeInfo).toMatchSnapshot()
		})

		it("getRidge between points with no ridge between them reports no results", async () => {
			const { run, actions, state, loadMap } = await setup()
			await loadMap()

			const { result, notifications } = await run(actions.getRidge(1, 10))

			expect(result).toBe(false)
			expect(notifications).toEqual([
				pending("Wczytywanie danych..."),
				error("Brak wyników"),
			])
			expect(state().ui.visiblePanel).toBe("search")
			expect(state().map.ridgeInfo).toEqual({})
		})

		it("getSummaryForRoutes adds the summary of the chosen routes to the shown route", async () => {
			const { run, actions, state, loadMap } = await setup()
			await loadMap()
			await run(actions.getRidge(1, 6))
			const routes = state().map.ridgeInfo.ridgesContainer.map(c => ({
				routeId: c.routes.at(-1)!.id,
				pointFrom: c.pointId1,
			}))

			const { result, notifications } = await run(
				actions.getSummaryForRoutes(routes)
			)

			expect(result).toBe(true)
			expect(notifications).toEqual([pending("Wgrywanie danych..."), ok])
			expect(state().map.ridgeInfo.initalRouteSummary).toMatchSnapshot()
		})

		it("getParameters fills the dictionaries of the route form", async () => {
			const { run, actions, state } = await setup()

			const { result, notifications } = await run(actions.getParameters())

			expect(result).toBe(true)
			expect(notifications).toEqual([pending("Wczytywanie danych..."), ok])
			expect(state().routeForm.containerValues).toEqual(
				getParameters(data.params)
			)
		})

		it("loadRidgeGeometry puts the ridge lines into the store without notifications", async () => {
			const { run, state, loadRidgeGeometry } = await setup()

			const { result, notifications } = await run(loadRidgeGeometry())

			expect(result).toBeUndefined()
			expect(notifications).toEqual([])
			expect(state().ridgeGeometry.byId).toEqual({
				1: geometry[0],
				5: geometry[1],
			})
		})

		it("loadRidgeGeometry without the file only warns: ridges are drawn straight", async () => {
			const { run, state, server, loadRidgeGeometry } = await setup()
			server.geometry = () => new Response(null, { status: 404 })
			const warn = vi.spyOn(console, "warn").mockImplementation(() => {})

			const { notifications } = await run(loadRidgeGeometry())

			expect(notifications).toEqual([])
			expect(warn).toHaveBeenCalledOnce()
			expect(state().ridgeGeometry.byId).toEqual({})
		})
	})

	describe("writes in the development build", () => {
		it("movePoint moves the point everywhere in the store", async () => {
			const {
				run,
				actions,
				state,
				point,
				loadMap,
				store,
				pointsActions,
				saved,
				loadRidgeGeometry,
			} = await setup()
			await loadMap()
			await run(loadRidgeGeometry())
			store.dispatch(pointsActions.setPoints({ from: point(2), to: point(3) }))
			const coordinates = { latitude: 49.2011111, longitude: 20.0111111 }

			const { result, notifications } = await run(
				actions.movePoint(2, coordinates)
			)

			expect(result).toBe(true)
			expect(notifications).toEqual([pending("Aktualizacja danych..."), ok])
			// Current behaviour: the store keeps the coordinates as given, the file has them
			// rounded to 6 decimal places.
			expect(point(2)).toMatchObject(coordinates)
			expect(state().map.pointFrom).toMatchObject(coordinates)
			expect(state().map.pointTo).toEqual(point(3))
			const ends = state().map.connections.filter(
				c => c.point1.id === 2 || c.point2.id === 2
			)
			expect(ends.map(c => c.id)).toEqual([1, 2, 10])
			for (const c of ends) {
				expect(c.point1.id === 2 ? c.point1 : c.point2).toMatchObject(
					coordinates
				)
			}
			expect(saved()).toHaveLength(1)
			expect(saved()[0].manualPoint).toEqual({
				id: 2,
				name: "P2",
				position: [49.201111, 20.011111],
			})
			// Current behaviour: the file loses the line of ridge 1, the store keeps it until
			// the page is reloaded (the map draws it straight: its end is not at the point).
			expect(state().ridgeGeometry.byId[1]).toEqual(geometry[0])
		})

		it("movePoint that could not be saved keeps the point in place", async () => {
			const { run, actions, point, loadMap, server } = await setup()
			await loadMap()
			server.save = () =>
				new Response("Błąd zapisu danych: EACCES", { status: 500 })
			const before = point(2)

			const { result, notifications } = await run(
				actions.movePoint(2, { latitude: 49.2011111, longitude: 20.0111111 })
			)

			expect(result).toBe(false)
			expect(notifications).toEqual([
				pending("Aktualizacja danych..."),
				error("Błąd zapisu danych: EACCES"),
			])
			expect(point(2)).toEqual(before)
		})

		it("movePoint refused by the dev server for stale files asks to reload the page", async () => {
			const { run, actions, loadMap, server } = await setup()
			await loadMap()
			server.save = () =>
				new Response(
					"Pliki danych zmieniły się na dysku. Odśwież stronę i powtórz zmianę.",
					{
						status: 409,
					}
				)

			const { result, notifications } = await run(
				actions.movePoint(2, { latitude: 49.2011111, longitude: 20.0111111 })
			)

			expect(result).toBe(false)
			expect(notifications.at(-1)).toEqual(
				error(
					"Pliki danych zmieniły się na dysku. Odśwież stronę i powtórz zmianę."
				)
			)
		})

		it("deletePointById removes the point and moves the start to the end", async () => {
			const {
				run,
				actions,
				state,
				point,
				loadMap,
				store,
				pointsActions,
				saved,
			} = await setup()
			await loadMap()
			const p1 = point(1)
			store.dispatch(pointsActions.setPoints({ from: p1, to: point(2) }))

			const { result, notifications } = await run(actions.deletePointById(2))

			expect(result).toBe(true)
			expect(notifications).toEqual([pending("Usuwanie danych..."), ok])
			expect(state().map.points.map(p => p.id)).toEqual([
				1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
			])
			expect(state().map.pointFrom).toEqual({})
			expect(state().map.pointTo).toEqual(p1)
			// Current behaviour: the ridges of the deleted point stay on the map until the page
			// is reloaded; the file has lost them.
			expect(connectionEnds(state().map.connections)).toEqual(allRidges)
			expect(
				saved()[0].tatraData.ridges.map((r: { id: number }) => r.id)
			).toEqual([3, 4, 5, 6, 7, 8, 9])
		})

		it("postConnectionRidge draws the new ridge", async () => {
			const { run, actions, state, loadMap, saved } = await setup()
			await loadMap()

			const { result, notifications } = await run(
				actions.postConnectionRidge(6, 10)
			)

			expect(result).toBe(true)
			expect(notifications).toEqual([pending("Wgrywanie danych..."), ok])
			expect(connectionEnds(state().map.connections)).toEqual([
				...allRidges,
				[11, 6, 10],
			])
			expect(saved()[0].tatraData.ridges.at(-1)).toEqual({
				id: 11,
				pointId1: 6,
				pointId2: 10,
				routes: [],
			})
		})

		it("postConnectionRidge closing a loop reports the domain error", async () => {
			const { run, actions, state, loadMap, saved } = await setup()
			await loadMap()

			const { result, notifications } = await run(
				actions.postConnectionRidge(1, 6)
			)

			expect(result).toBe(false)
			expect(notifications[0]).toEqual(pending("Wgrywanie danych..."))
			expect(notifications[1].status).toBe("error")
			expect(notifications[1].message).toContain("powoduje zapętlenie grani")
			expect(notifications).toHaveLength(2)
			expect(connectionEnds(state().map.connections)).toEqual(allRidges)
			expect(saved()).toEqual([])
		})

		it("postRouteRidge on a ridge clears the route form", async () => {
			const { run, actions, state, loadMap, store, routeFormActions, saved } =
				await setup()
			await loadMap()
			store.dispatch(
				routeFormActions.setValue({ name: "number", value: "8 A" })
			)
			store.dispatch(
				routeFormActions.setValue({ name: "rappeling", value: true })
			)
			vi.spyOn(console, "log").mockImplementation(() => {})

			const { result, notifications } = await run(
				actions.postRouteRidge(route(2, 1))
			)

			expect(result).toBe(true)
			expect(notifications).toEqual([pending("Wgrywanie danych..."), ok])
			expect(connectionEnds(state().map.connections)).toEqual(allRidges)
			expect(state().routeForm).toMatchObject({
				number: "",
				adjectives: [],
				page: null,
				routeTime: null,
				rappeling: false,
				isFilled: false,
			})
			const ridge = saved()[0].tatraData.ridges.find(
				(r: { id: number }) => r.id === 1
			)
			expect(ridge.routes.at(-1)).toMatchObject({ id: 14, routeTimeMin: 90 })
		})

		it("postRouteRidge between points with no ridge draws the new ridge", async () => {
			const { run, actions, state, loadMap } = await setup()
			await loadMap()
			vi.spyOn(console, "log").mockImplementation(() => {})

			const { result } = await run(actions.postRouteRidge(route(6, 10)))

			expect(result).toBe(true)
			expect(connectionEnds(state().map.connections)).toEqual([
				...allRidges,
				[11, 6, 10],
			])
		})

		it("saveRidgeLine shows the drawn line without a profile and marks it saved", async () => {
			const {
				run,
				state,
				store,
				loadRidgeGeometry,
				saveRidgeLine,
				lineEditActions,
				saved,
			} = await setup()
			await run(loadRidgeGeometry())
			store.dispatch(
				lineEditActions.pick({ ridgeId: 1, line: geometry[0].line })
			)
			store.dispatch(
				lineEditActions.moveVertex({ index: 1, to: [49.2004, 20.003] })
			)
			// drawn from the ridge's second point
			const line: [number, number][] = [
				[49.201, 20.01],
				[49.2004, 20.003],
				[49.2, 20],
			]

			const { result, notifications } = await run(saveRidgeLine(1, line))

			expect(result).toBe(true)
			expect(notifications).toEqual([pending("Aktualizacja danych..."), ok])
			// Current behaviour: the store keeps the line as drawn, the file has it from PointId1.
			expect(state().ridgeGeometry.byId[1]).toEqual({
				id: 1,
				line,
				profile: [],
			})
			expect(saved()[0].ridgeGeometry[0].line).toEqual([...line].reverse())
			expect(state().lineEdit.saved).toEqual(state().lineEdit.draft)
			expect(state().lineEdit.saved[1]).toEqual([49.2004, 20.003])
		})

		it("saveRidgeLine with a line not ending at the ridge's points keeps the draft unsaved", async () => {
			const {
				run,
				state,
				store,
				loadRidgeGeometry,
				saveRidgeLine,
				lineEditActions,
				saved,
			} = await setup()
			await run(loadRidgeGeometry())
			store.dispatch(
				lineEditActions.pick({ ridgeId: 1, line: geometry[0].line })
			)
			store.dispatch(
				lineEditActions.moveVertex({ index: 1, to: [49.2004, 20.003] })
			)

			const { result, notifications } = await run(
				saveRidgeLine(1, [
					[49.2, 20],
					[49.2011, 20.01],
				])
			)

			expect(result).toBe(false)
			expect(notifications).toEqual([
				pending("Aktualizacja danych..."),
				error("Linia musi zaczynać się i kończyć w punktach grani."),
			])
			expect(state().ridgeGeometry.byId[1]).toEqual(geometry[0])
			expect(state().lineEdit.saved).toEqual(geometry[0].line)
			expect(saved()).toEqual([])
		})
	})

	describe("in the production build", () => {
		const production = async () => {
			vi.stubEnv("DEV", false)
			return setup()
		}

		it("reads work", async () => {
			const { run, actions, state } = await production()
			expect((await run(actions.fetchPointsData())).result).toBe(true)
			expect(state().map.points).toHaveLength(data.points.length)
		})

		it("writes are refused", async () => {
			const { run, actions, point, loadMap, saved } = await production()
			await loadMap()
			const before = point(7)

			const { result, notifications } = await run(actions.deletePointById(7))

			expect(result).toBe(false)
			expect(notifications).toEqual([
				pending("Usuwanie danych..."),
				error("Edycja danych jest dostępna tylko w wersji deweloperskiej."),
			])
			expect(point(7)).toEqual(before)
			expect(saved()).toEqual([])
		})
	})
})
