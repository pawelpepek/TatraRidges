import { useEffect } from "react"
import { useMap } from "react-leaflet"
import { useRouteListFull } from "../../hooks/use-rote-visible"

// Fired on the map when it is shown again after the route's sections
export const MAP_SHOWN = "mapshown"

const isVisible = (container: HTMLElement) =>
	container.clientWidth > 0 && container.clientHeight > 0

// Tells Leaflet when the map's box changes size. On a phone the route's
// sections hide the map; it comes back with another height. A hidden map
// keeps its last size, so its centre stays where it was.
const MapResize: React.FC = () => {
	const map = useMap()
	const hidden = useRouteListFull()

	// Right after the switch, not waiting for the observer below: it runs only
	// with the page's rendering, which a browser may hold back.
	useEffect(() => {
		if (!hidden && isVisible(map.getContainer())) {
			map.invalidateSize()
			map.fire(MAP_SHOWN)
		}
	}, [map, hidden])

	// Any other change of the box, e.g. the panel's height on a phone
	useEffect(() => {
		const container = map.getContainer()
		const observer = new ResizeObserver(() => {
			if (isVisible(container)) {
				map.invalidateSize()
			}
		})
		observer.observe(container)
		return () => observer.disconnect()
	}, [map])

	return null
}

export default MapResize
