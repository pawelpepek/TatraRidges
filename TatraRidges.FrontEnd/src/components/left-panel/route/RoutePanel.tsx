import { useSelector } from "react-redux"
import StoreType from "../../../store/store-types"
import RouteAllInfoPanel from "./RouteAllInfoPanel"
import RouteHeader from "./RouteHeader"
import AlternativeRoutesTab from "./alternative/AlternativeRoutesTab"
import { MountainPoint } from "../../types"
import { RidgeWithRoutes } from "../../../store/routeTypes"
import RoundButton from "../../ui/RoundButton"
import { uiActions } from "../../../store/ui-slice"
import useAppDispatch from "../../../hooks/use-app-dispatch"
import mapIcon from "../../img/map-route.svg"
import listIcon from "../../img/list.svg"
import classes from "./RoutePanel.module.css"

const RoutePanel: React.FC = () => {
	const dispatch = useAppDispatch()
	const ridgeInfo = useSelector((state: StoreType) => state.map.ridgeInfo)
	const visibleRoutePart = useSelector(
		(state: StoreType) => state.ui.selectedRoutePart
	)
	const mapShown = useSelector((state: StoreType) => state.ui.routeMapShown)

	const alternative = visibleRoutePart >= 0
	const backVersion = alternative ? "main" : "search"
	const backText = alternative ? "Wróć do tras" : "Wróć do wyszukiwania"

	const getRoutes = () => {
		const result = ridgeInfo.ridgesContainer.find(
			r => r.pointsConnectionId === visibleRoutePart
		)
		const routes: RidgeWithRoutes =
			result !== undefined ? result : ({} as RidgeWithRoutes)
		return routes
	}
	const getPoint1 = () => getRoutes().point1 as MountainPoint
	const getPoint2 = () => getRoutes().point2 as MountainPoint

	const header = alternative ? "Wybór wariantu" : "Wynik wyszukiwania"

	const classForInfo = alternative ? classes.hide : ""

	// Only on a phone: the map is beside the panel on a wider screen.
	const toggleText = mapShown ? "Pokaż etapy trasy" : "Pokaż mapę"

	return (
		<>
			<RouteHeader
				backVersion={backVersion}
				backText={backText}
				header={header}
			>
				<RoundButton
					className={classes.phoneOnly}
					idButton="button-route-map"
					alt={toggleText}
					imageSrc={mapShown ? listIcon : mapIcon}
					onClick={() => dispatch(uiActions.setRouteMapShown(!mapShown))}
				/>
			</RouteHeader>
			<div className={mapShown ? classes.mapShown : classes.content}>
				<RouteAllInfoPanel route={ridgeInfo} className={classForInfo} />
				{alternative && (
					<AlternativeRoutesTab
						routes={getRoutes().routes}
						selectedId={getRoutes().selectedId}
						point1={getPoint1()}
						point2={getPoint2()}
					/>
				)}
			</div>
		</>
	)
}

export default RoutePanel
