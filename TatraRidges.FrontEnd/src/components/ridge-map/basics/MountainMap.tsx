import {
	LatLngBoundsExpression,
	LeafletEvent,
	LeafletKeyboardEvent,
	Map,
} from "leaflet"
import { useCallback } from "react"
import { MapContainer, TileLayer } from "react-leaflet"
import { useSelector } from "react-redux"
import { centerActions } from "../../../store/center-slice"
import StoreType from "../../../store/store-types"
import React from "react"
import usePointDelete from "../../../hooks/use-point-delete"
import useMapFit from "../../../hooks/use-map-fit"
import useAppDispatch from "../../../hooks/use-app-dispatch"

const TILES = {
	attribution:
		'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
	url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
}

// The map stays over the Tatras: the points span 49.15–49.26° N and
// 19.93–20.26° E, with a margin of about 15 km for the valleys and towns
// around. Zooming out further only blurs the points into one patch.
const MAX_BOUNDS: LatLngBoundsExpression = [
	[49.01, 19.73],
	[49.39, 20.45],
]
const MIN_ZOOM = 11

const MountainMap: React.FC<React.PropsWithChildren> = props => {
	const centerValue = useSelector((state: StoreType) => state.center.value)

	const dispatch = useAppDispatch()

	const deletePoint = usePointDelete()

	const fitMap = useMapFit()

	const onChangeMap = useCallback((e: LeafletEvent) => {
		const m = e.target as Map
		const value = {
			coordinates: {
				latitude: m.getCenter().lat,
				longitude: m.getCenter().lng,
			},
			zoom: m.getZoom(),
		}
		dispatch(centerActions.setValues(value))
	}, [])

	// The map is passed to the ref once it exists, before its layers are added,
	// so the pane used by PointSymbolsLayer is ready in time.
	const onMapCreated = useCallback((m: Map | null) => {
		if (m === null) {
			return
		}
		const onKeyDown = (e: LeafletKeyboardEvent) => {
			if (e.originalEvent.key === "Delete") {
				deletePoint()
			}
			if (e.originalEvent.key === "z") {
				fitMap(m)
			}
		}
		m.on("moveend", onChangeMap)
		m.on("zoomend", onChangeMap)
		m.on("keydown", onKeyDown)
		if (m.getPane("pointsPane") === undefined) {
			m.createPane("pointsPane")
		}
		return () => {
			m.off("moveend", onChangeMap)
			m.off("zoomend", onChangeMap)
			m.off("keydown", onKeyDown)
		}
	}, [])

	return (
		<MapContainer
			ref={onMapCreated}
			center={[
				centerValue.coordinates.latitude,
				centerValue.coordinates.longitude,
			]}
			zoom={centerValue.zoom}
			minZoom={MIN_ZOOM}
			maxZoom={17}
			maxBounds={MAX_BOUNDS}
			maxBoundsViscosity={1}
			scrollWheelZoom={true}>
			<TileLayer attribution={TILES.attribution} url={TILES.url} />
			{props.children}
		</MapContainer>
	)
}

export default MountainMap
