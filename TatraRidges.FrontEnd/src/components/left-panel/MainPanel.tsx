import { useSelector } from "react-redux"
import StoreType from "../../store/store-types"
import classes from "./MainPanel.module.css"
import MainFunctions from "./MainFunctions"
import useRouteVisible, { useRouteListFull } from "../../hooks/use-rote-visible"
import React, { Suspense } from "react"

const Notification = React.lazy(() => import("../ui/Notification"))

const MainPanel: React.FC = () => {
	const errorMessage = useSelector((state: StoreType) =>
		state.ui.notification.status == "error" ? state.ui.notification.message : ""
	)
	const isRoute = useRouteVisible()
	const routeListFull = useRouteListFull()

	// The route's map on a phone: the header stays at the top, above the map,
	// so the button switching back is where it was.
	const routeMap = isRoute && !routeListFull

	let className = `${classes.main} ${routeListFull ? classes.maxHeight : ""} ${
		routeMap ? classes.aboveMap : ""
	}`

	return (
		<div className={className}>
			<MainFunctions />
			<Suspense fallback={<p>Wczytywanie…</p>}>
				{!isRoute && errorMessage !== "" && (
					<Notification status='error' message={errorMessage} />
				)}
			</Suspense>
		</div>
	)
}

export default MainPanel
