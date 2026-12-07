import L from "leaflet"
import { useEffect, useRef } from "react"
import { useMap } from "react-leaflet"
import { useSelector } from "react-redux"
import StoreType from "../../store/store-types"
import { MAP_SHOWN } from "./MapResize"

const isHidden = (map: L.Map) => map.getContainer().clientWidth === 0

// Fits the map to the shown route when centerActions.requestRouteFit is
// dispatched, e.g. after a search. A hidden map (the route's sections on
// a phone) has no size to fit into: it fits once it is shown.
const RouteFit: React.FC = () => {
	const map = useMap()
	const request = useSelector(
		(state: StoreType) => state.center.routeFitRequest
	)
	const ridges = useSelector(
		(state: StoreType) => state.map.ridgeInfo.ridgesContainer
	)

	const waiting = useRef(false)
	// The listener below is added once: a listener added anew with every
	// render would be missing while MapResize fires the event.
	const current = useRef(ridges)
	current.current = ridges

	const fit = (options: L.FitBoundsOptions = {}) => {
		const ridges = current.current
		if (ridges === undefined) {
			return
		}
		const points = ridges
			.flatMap(r => [r.point1, r.point2])
			.filter(p => p !== undefined)
			.map(p => L.latLng(p.latitude, p.longitude))
		if (points.length > 0) {
			map.fitBounds(L.latLngBounds(points), {
				padding: [40, 40],
				maxZoom: 15,
				...options,
			})
		}
	}

	useEffect(() => {
		if (request === 0) {
			return
		}
		waiting.current = isHidden(map)
		if (!waiting.current) {
			fit()
		}
	}, [request])

	// Shown again, with its new size already given to Leaflet: already on
	// the route when it appears
	useEffect(() => {
		const onShown = () => {
			if (waiting.current) {
				waiting.current = false
				fit({ animate: false })
			}
		}
		map.on(MAP_SHOWN, onShown)
		return () => {
			map.off(MAP_SHOWN, onShown)
		}
	}, [map])

	return null
}

export default RouteFit
