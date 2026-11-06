import L, { LeafletEvent } from "leaflet"
import { Marker, Polyline } from "react-leaflet"
import { useSelector } from "react-redux"
import StoreType from "../../store/store-types"
import { LatLng, lineEditActions } from "../../store/line-edit-slice"
import { roundCorners } from "../../store/ridge-geometry"
import useAppDispatch from "../../hooks/use-app-dispatch"
import classes from "./LineEditor.module.css"

// Handles for drawing a ridge's line by hand (the admin's "ridge line" part, development build
// only): the vertices can be dragged or removed with a double click, the small handles halfway
// along each segment add a vertex there. The ends stay at the ridge's points.
const vertexIcon = L.divIcon({ className: classes.vertex, iconSize: [14, 14] })
const midpointIcon = L.divIcon({ className: classes.midpoint, iconSize: [10, 10] })

const COLOR = "#d9480f"
const DRAWN = { color: COLOR, weight: 4 }
const SEGMENTS = { color: COLOR, weight: 1.5, dashArray: "4 4" }

const position = (event: LeafletEvent): LatLng => {
	const { lat, lng } = (event.target as L.Marker).getLatLng()
	return [lat, lng]
}

const LineEditor: React.FC = () => {
	const dispatch = useAppDispatch()
	const active = useSelector(
		(state: StoreType) =>
			state.ui.visiblePanel === "admin" && state.ui.visibleAdminPart === "line"
	)
	const { ridgeId, draft } = useSelector((state: StoreType) => state.lineEdit)

	if (!active || ridgeId === null || draft.length < 2) {
		return null
	}

	const last = draft.length - 1
	const midpoints = draft.slice(1).map(
		([lat, lng], i): LatLng => [(draft[i][0] + lat) / 2, (draft[i][1] + lng) / 2]
	)

	return (
		<>
			{/* the line as the map will draw it, and the segments between the vertices */}
			<Polyline positions={roundCorners(draft)} pathOptions={DRAWN} interactive={false} />
			<Polyline positions={draft} pathOptions={SEGMENTS} interactive={false} />
			{midpoints.map((at, i) => (
				<Marker
					key={`mid_${i}_${draft.length}`}
					position={at}
					icon={midpointIcon}
					draggable
					eventHandlers={{
						click: () => dispatch(lineEditActions.insertVertex({ index: i + 1, at })),
						dragend: event =>
							dispatch(
								lineEditActions.insertVertex({ index: i + 1, at: position(event) })
							),
					}}
				/>
			))}
			{draft.map(
				(vertex, i) =>
					i > 0 &&
					i < last && (
						<Marker
							key={`vertex_${i}`}
							position={vertex}
							icon={vertexIcon}
							draggable
							eventHandlers={{
								drag: event =>
									dispatch(lineEditActions.moveVertex({ index: i, to: position(event) })),
								dblclick: () => dispatch(lineEditActions.removeVertex(i)),
							}}
						/>
					)
			)}
		</>
	)
}

export default LineEditor
