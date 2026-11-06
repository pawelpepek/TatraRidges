import reducer, { isDirty, lineEditActions, LatLng } from "./line-edit-slice"

const line: LatLng[] = [
	[49.2, 20.0],
	[49.2005, 20.0005],
	[49.201, 20.002],
]

const picked = () =>
	reducer(undefined, lineEditActions.pick({ ridgeId: 7, line }))

describe("line-edit-slice", () => {
	it("picks a ridge with its line, nothing changed yet", () => {
		const state = picked()
		expect(state.ridgeId).toBe(7)
		expect(state.draft).toEqual(line)
		expect(isDirty(state)).toBe(false)
	})

	it("moves an inner vertex, rounded to 6 decimal places", () => {
		const state = reducer(
			picked(),
			lineEditActions.moveVertex({ index: 1, to: [49.20061234567, 20.00071234567] })
		)
		expect(state.draft[1]).toEqual([49.200612, 20.000712])
		expect(isDirty(state)).toBe(true)
	})

	it("never moves or removes the ends", () => {
		let state = reducer(picked(), lineEditActions.moveVertex({ index: 0, to: [49.3, 20.1] }))
		state = reducer(state, lineEditActions.moveVertex({ index: 2, to: [49.3, 20.1] }))
		state = reducer(state, lineEditActions.removeVertex(0))
		state = reducer(state, lineEditActions.removeVertex(2))
		expect(state.draft).toEqual(line)
	})

	it("inserts a vertex between two others and removes it again", () => {
		let state = reducer(
			picked(),
			lineEditActions.insertVertex({ index: 2, at: [49.2008, 20.0012] })
		)
		expect(state.draft).toEqual([line[0], line[1], [49.2008, 20.0012], line[2]])
		state = reducer(state, lineEditActions.removeVertex(2))
		expect(state.draft).toEqual(line)
		expect(isDirty(state)).toBe(false)
	})

	it("reverts to the saved line and keeps a saved draft", () => {
		const moved = reducer(
			picked(),
			lineEditActions.moveVertex({ index: 1, to: [49.2006, 20.0006] })
		)
		expect(reducer(moved, lineEditActions.revert()).draft).toEqual(line)
		const saved = reducer(moved, lineEditActions.markSaved())
		expect(isDirty(saved)).toBe(false)
		expect(reducer(saved, lineEditActions.revert()).draft[1]).toEqual([49.2006, 20.0006])
	})

	it("closes the editing", () => {
		expect(reducer(picked(), lineEditActions.close()).ridgeId).toBeNull()
	})
})
