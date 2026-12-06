import { createSlice, PayloadAction } from "@reduxjs/toolkit"
import { loadRidgeGeometry as loadGeometryFile } from "./app-data"
import { RidgeGeometry } from "./ridge-geometry"
import type { AppDispatch } from "./index"

const initialState = {
	byId: {} as Record<number, RidgeGeometry>,
}

const ridgeGeometrySlice = createSlice({
	name: "ridgeGeometry",
	initialState,
	reducers: {
		replace(state, action: PayloadAction<RidgeGeometry[]>) {
			state.byId = Object.fromEntries(action.payload.map(g => [g.id, g]))
		},
		// A line drawn by hand and saved: no profile until tools/elevation computes it.
		setDrawn(
			state,
			action: PayloadAction<{ id: number; line: [number, number][] }>
		) {
			const { id, line } = action.payload
			state.byId[id] = { id, line, profile: [] }
		},
	},
})

export const ridgeGeometryActions = ridgeGeometrySlice.actions

// Loaded once in the background; without it ridges are drawn straight, as before.
export const loadRidgeGeometry = () => async (dispatch: AppDispatch) => {
	try {
		dispatch(ridgeGeometryActions.replace(await loadGeometryFile()))
	} catch (error) {
		console.warn("Brak linii i profili grani:", error)
	}
}

export default ridgeGeometrySlice.reducer
