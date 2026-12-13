// @vitest-environment node
import type { TatraData } from "../domain"
import { isCoordinatesValid } from "../domain/coordinates"
import type { RidgeGeometry } from "../store/ridge-geometry"
import tatraDataJson from "./tatra-data.json"
import ridgeGeometryJson from "./ridge-geometry.json"

// The data files in git, as the app loads them. Three hands write them (the admin panel,
// tools/elevation and hand edits) and nothing else checks them before a deploy: these
// tests hold what the app and src/domain take for granted. Each test lists the offending
// rows, so a failure says what to fix.

const data = tatraDataJson as unknown as TatraData
const geometry = ridgeGeometryJson as unknown as RidgeGeometry[]
const routes = data.ridges.flatMap(ridge =>
	ridge.routes.map(route => ({ ridge, route }))
)

// Gerlach, 2655 m, with a margin for the laser scan
const MAX_HEIGHT = 2700
const MIN_HEIGHT = 700

const duplicates = (ids: number[]) =>
	ids.filter((id, index) => ids.indexOf(id) !== index)

// At most 6 decimal places (about 0.1 m), as commands.ts and tools/elevation round them
const isRounded = (value: number) =>
	Math.abs(value * 1e6 - Math.round(value * 1e6)) < 1e-6

const ids = <T extends { id: number | string }>(items: T[]) =>
	new Set(items.map(item => item.id))

describe("tatra-data.json", () => {
	const pointIds = ids(data.points)

	describe("points", () => {
		it("have unique ids", () => {
			expect(duplicates(data.points.map(p => p.id))).toEqual([])
		})

		it("have a name and a known point type", () => {
			const pointTypes = ids(data.params.pointTypes)
			expect(
				data.points
					.filter(p => p.name.trim() === "" || !pointTypes.has(p.pointTypeId))
					.map(p => `${p.id} ${p.name}`)
			).toEqual([])
		})

		it("lie in the Tatras, rounded to 6 decimal places", () => {
			expect(
				data.points
					.filter(
						p =>
							!isCoordinatesValid({ latitude: p.lat, longitude: p.lng }) ||
							!isRounded(p.lat) ||
							!isRounded(p.lng)
					)
					.map(p => `${p.id} ${p.name}: ${p.lat}, ${p.lng}`)
			).toEqual([])
		})

		it("have a plausible height, if any", () => {
			expect(
				data.points
					.filter(
						p =>
							p.evaluation !== null &&
							(p.evaluation < MIN_HEIGHT || p.evaluation > MAX_HEIGHT)
					)
					.map(p => `${p.id} ${p.name}: ${p.evaluation}`)
			).toEqual([])
		})
	})

	describe("ridges", () => {
		it("have unique ids", () => {
			expect(duplicates(data.ridges.map(r => r.id))).toEqual([])
		})

		it("join two different existing points", () => {
			expect(
				data.ridges
					.filter(
						r =>
							!pointIds.has(r.pointId1) ||
							!pointIds.has(r.pointId2) ||
							r.pointId1 === r.pointId2
					)
					.map(r => `${r.id}: ${r.pointId1} — ${r.pointId2}`)
			).toEqual([])
		})

		it("join each pair of points at most once", () => {
			const pairs = data.ridges.map(r =>
				[r.pointId1, r.pointId2].sort((a, b) => a - b).join("—")
			)
			expect(
				data.ridges
					.filter((_, index) => pairs.indexOf(pairs[index]) !== index)
					.map(r => `${r.id}: ${pairs[data.ridges.indexOf(r)]}`)
			).toEqual([])
		})

		// findRidge (src/domain/ridgeFinder.ts) prunes leaves: with a cycle it would return
		// the whole cycle instead of the path. addConnection refuses one, hand edits may not.
		it("form no cycle", () => {
			const parent = new Map<number, number>()
			const root = (id: number): number => {
				let current = id
				while (parent.has(current)) {
					current = parent.get(current)!
				}
				return current
			}
			const closing = data.ridges.filter(r => {
				const root1 = root(r.pointId1)
				const root2 = root(r.pointId2)
				if (root1 === root2) {
					return true
				}
				parent.set(root1, root2)
				return false
			})
			expect(
				closing.map(r => `${r.id}: ${r.pointId1} — ${r.pointId2}`)
			).toEqual([])
		})
	})

	describe("routes", () => {
		it("have unique ids across all ridges", () => {
			expect(duplicates(routes.map(({ route }) => route.id))).toEqual([])
		})

		it("use only known dictionary entries", () => {
			const { params } = data
			const known = {
				difficultyId: ids(params.difficulties),
				difficultyDetailId: ids(params.difficultyDetails),
				routeTypeId: ids(params.routeTypes),
				guideId: ids(params.guides),
			}
			const adjectives = ids(params.adjectives)
			const unknown = routes.flatMap(({ ridge, route }) => [
				...(Object.keys(known) as (keyof typeof known)[])
					.filter(key => !known[key].has(route[key]))
					.map(key => `${ridge.id}/${route.id}: ${key} ${route[key]}`),
				...route.adjectiveIds
					.filter(id => !adjectives.has(id))
					.map(id => `${ridge.id}/${route.id}: adjective ${id}`),
			])
			expect(unknown).toEqual([])
		})

		// selectAdjectives in commands.ts keeps one adjective per group (the id without its
		// first character)
		it("have at most one adjective of each group", () => {
			expect(
				routes
					.filter(({ route }) => {
						const groups = route.adjectiveIds.map(id => id.substring(1))
						return new Set(groups).size !== groups.length
					})
					.map(
						({ ridge, route }) =>
							`${ridge.id}/${route.id}: ${route.adjectiveIds}`
					)
			).toEqual([])
		})

		it("take a whole, positive number of minutes", () => {
			expect(
				routes
					.filter(
						({ route }) =>
							!Number.isInteger(route.routeTimeMin) || route.routeTimeMin <= 0
					)
					.map(
						({ ridge, route }) =>
							`${ridge.id}/${route.id}: ${route.routeTimeMin}`
					)
			).toEqual([])
		})
	})
})

describe("ridge-geometry.json", () => {
	const ridges = new Map(data.ridges.map(r => [r.id, r]))
	const points = new Map(data.points.map(p => [p.id, p]))

	it("is sorted by id, at most one entry per ridge", () => {
		const geometryIds = geometry.map(g => g.id)
		expect(geometryIds).toEqual([...new Set(geometryIds)].sort((a, b) => a - b))
	})

	it("has no entries of deleted ridges", () => {
		expect(geometry.filter(g => !ridges.has(g.id)).map(g => g.id)).toEqual([])
	})

	// Otherwise the map draws the ridge straight (orientedGeometry); moving a point drops
	// the lines of its ridges, so a line that misses its point was left by a hand edit.
	it("has lines from the ridge's first point to its second, rounded to 6 decimal places", () => {
		const wrong = geometry.filter(g => {
			const ridge = ridges.get(g.id)
			if (ridge === undefined) {
				return false
			}
			const from = points.get(ridge.pointId1)!
			const to = points.get(ridge.pointId2)!
			const first = g.line[0]
			const last = g.line[g.line.length - 1]
			return (
				g.line.length < 2 ||
				first[0] !== from.lat ||
				first[1] !== from.lng ||
				last[0] !== to.lat ||
				last[1] !== to.lng ||
				g.line.some(
					([lat, lng]) =>
						!isRounded(lat) ||
						!isRounded(lng) ||
						!isCoordinatesValid({ latitude: lat, longitude: lng })
				)
			)
		})
		expect(wrong.map(g => g.id)).toEqual([])
	})

	// An empty profile marks a line drawn by hand: tools/elevation (analyze.py,
	// export_data.py) computes it before the commit.
	it("has no line waiting for its profile", () => {
		expect(geometry.filter(g => g.profile.length === 0).map(g => g.id)).toEqual(
			[]
		)
	})

	it("has plausible heights in the profiles", () => {
		expect(
			geometry
				.filter(g =>
					g.profile.some(
						h => !Number.isFinite(h) || h < MIN_HEIGHT || h > MAX_HEIGHT
					)
				)
				.map(g => g.id)
		).toEqual([])
	})
})
