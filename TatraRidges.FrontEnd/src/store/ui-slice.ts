import { createSlice } from "@reduxjs/toolkit"

const initialState = {
	visiblePanel: "search",
	notification: {
		status: "ok",
		message: "",
	},
	visibleAdminPart: "route",
	selectedRoutePart: -1,
	// On a phone the route's map instead of its sections (the panel is then
	// only its header). A wider screen shows both and ignores it.
	routeMapShown: false,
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
			state.routeMapShown = false
		},
		setAdminPartVisible(state, action) {
			state.visibleAdminPart = action.payload
		},
		setRouteVisible(state) {
			state.visiblePanel = "route"
			state.routeMapShown = false
		},
		setRouteMapShown(state, action) {
			state.routeMapShown = action.payload
		},
		setRoutePartVisible(state, action) {
			state.selectedRoutePart = action.payload
		},
	},
})

export const uiActions = uiSlice.actions

export default uiSlice.reducer
