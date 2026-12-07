import { useSelector } from "react-redux"
import StoreType from "../store/store-types"

const useRouteVisible = () => {
	return useSelector((state: StoreType) =>
		state.ui.visiblePanel.startsWith("route")
	)
}

// The route's sections fill the panel and hide the map on a phone
// (unless the route's map is switched on).
export const useRouteListFull = () => {
	return useSelector(
		(state: StoreType) =>
			state.ui.visiblePanel.startsWith("route") && !state.ui.routeMapShown
	)
}

export default useRouteVisible
