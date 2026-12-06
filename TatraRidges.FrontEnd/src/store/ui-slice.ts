import { createSlice } from "@reduxjs/toolkit"

const initialState = {
	visiblePanel: "search",
	notification: {
		status: "ok",
		message: "",
	},
	visibleAdminPart: "route",
	selectedRoutePart: -1,
}

const uiSlice = createSlice({
	name: "ui",
	initialState,
	reducers: {
		showNotification(state, action) {
			state.notification = {
				status: action.payload.status,
				message: action.payload.message,
			}
		},
		setPanelVersion(state, action) {
			state.visiblePanel = action.payload
		},
		setAdminPartVisible(state, action) {
			state.visibleAdminPart = action.payload
		},
		setRouteVisible(state, action) {
			state.visiblePanel = "route"
		},
		setRoutePartVisible(state, action) {
			state.selectedRoutePart = action.payload
		},
	},
})

export const uiActions = uiSlice.actions

export default uiSlice.reducer
