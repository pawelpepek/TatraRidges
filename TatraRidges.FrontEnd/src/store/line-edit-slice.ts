import { createSlice, PayloadAction } from "@reduxjs/toolkit"
import { writeData } from "./app-data"
import { pendingMessage, withNotifications } from "./with-notifications"
import { ridgeGeometryActions } from "./ridge-geometry-slice"

export type LatLng = [number, number]

// Editing a ridge's line in the admin panel (development build only): the ridge picked on
// the map and the line as drawn so far, from its first to its last point.
const initialState = {
	ridgeId: null as number | null,
	// the line when the ridge was picked or last saved
	saved: [] as LatLng[],
	draft: [] as LatLng[],
}

// 6 decimal places, like the points' coordinates in the database (about 0.1 m)
const round = (value: number) => Math.round(value * 1e6) / 1e6
export const roundVertex = ([lat, lng]: LatLng): LatLng => [round(lat), round(lng)]

const lineEditSlice = createSlice({
	name: "lineEdit",
	initialState,
	reducers: {
		pick(state, action: PayloadAction<{ ridgeId: number; line: LatLng[] }>) {
			state.ridgeId = action.payload.ridgeId
			state.saved = action.payload.line
			state.draft = action.payload.line
		},
		// The ends stay at the ridge's points.
		moveVertex(state, action: PayloadAction<{ index: number; to: LatLng }>) {
			const { index, to } = action.payload
			if (index > 0 && index < state.draft.length - 1) {
				state.draft[index] = roundVertex(to)
			}
		},
		// A new vertex between vertices index - 1 and index.
		insertVertex(state, action: PayloadAction<{ index: number; at: LatLng }>) {
			const { index, at } = action.payload
			if (index > 0 && index < state.draft.length) {
				state.draft.splice(index, 0, roundVertex(at))
			}
		},
		removeVertex(state, action: PayloadAction<number>) {
			const index = action.payload
			if (index > 0 && index < state.draft.length - 1) {
				state.draft.splice(index, 1)
			}
		},
		revert(state) {
			state.draft = state.saved
		},
		markSaved(state) {
			state.saved = state.draft
		},
		close() {
			return initialState
		},
	},
})

export const lineEditActions = lineEditSlice.actions

export const isDirty = (state: typeof initialState) =>
	JSON.stringify(state.saved) !== JSON.stringify(state.draft)

// Saves the drawn line; the map then shows it, without a profile.
export const saveRidgeLine = (ridgeId: number, line: LatLng[]) =>
	withNotifications(
		pendingMessage.update,
		() => writeData({ kind: "setRidgeLine", id: ridgeId, line }),
		(_, dispatch) => {
			dispatch(ridgeGeometryActions.setDrawn({ id: ridgeId, line }))
			dispatch(lineEditActions.markSaved())
		}
	)

export default lineEditSlice.reducer
