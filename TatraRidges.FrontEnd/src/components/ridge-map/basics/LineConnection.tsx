import { Polyline } from "react-leaflet"
import { latLng } from "leaflet"
import { useMemo } from "react"
import { useSelector } from "react-redux"
import { ConnectionLineProps } from "../../types"
import StoreType from "../../../store/store-types"
import { orientedGeometry, roundCorners } from "../../../store/ridge-geometry"
import { LatLng, lineEditActions } from "../../../store/line-edit-slice"
import useAppDispatch from "../../../hooks/use-app-dispatch"

// A wide invisible line over the ridge, easier to hit than the drawn one
const PICK_AREA = { weight: 16, opacity: 0 }

const LineConnection: React.FC<ConnectionLineProps> = props => {
	const dispatch = useAppDispatch()
	const geometry = useSelector(
		(state: StoreType) => state.ridgeGeometry.byId[props.id]
	)
	// The admin's "ridge line" part (development build only): ridges are picked for editing
	const picking = useSelector(
		(state: StoreType) =>
			state.ui.visiblePanel === "admin" && state.ui.visibleAdminPart === "line"
	)
	const edited = useSelector(
		(state: StoreType) => picking && state.lineEdit.ridgeId === props.id
	)

	// The stored line from point1 to point2 with its ends exactly at the points, or straight
	const vertices = useMemo((): LatLng[] => {
		const start: LatLng = [props.point1.latitude, props.point1.longitude]
		const end: LatLng = [props.point2.latitude, props.point2.longitude]
		const oriented = orientedGeometry(geometry, props.point1, props.point2)
		return oriented === undefined
			? [start, end]
			: [start, ...oriented.line.slice(1, -1), end]
	}, [geometry, props.point1, props.point2])

	// The ridge's line from the laser scan (or drawn by hand), or a straight line when there
	// is none (or a point moved)
	const coordinates = useMemo(
		() => roundCorners(vertices).map(([lat, lng]) => latLng(lat, lng)),
		[vertices]
	)

	if (edited) {
		return null // ridge-map/LineEditor draws it
	}

	const pick = () =>
		dispatch(lineEditActions.pick({ ridgeId: props.id, line: vertices }))

	return (
		<>
			<Polyline key={`line_${props.id}`} positions={coordinates} />
			{picking && (
				<Polyline
					positions={coordinates}
					pathOptions={PICK_AREA}
					eventHandlers={{ click: pick }}
				/>
			)}
		</>
	)
}

export default LineConnection
