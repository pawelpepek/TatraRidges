import L from "leaflet"
import React, { useEffect, useMemo } from "react"
import { useMap } from "react-leaflet"
import { useSelector, useStore } from "react-redux"
import { MountainPoint } from "../../types"
import StoreType from "../../../store/store-types"
import { pointsActions } from "../../../store/map-slice"
import useAppDispatch from "../../../hooks/use-app-dispatch"
import {
	drawPointSymbol,
	ridgeAngles,
	SYMBOL_SIZE,
	symbolRotation,
} from "./pointSymbols"

// How far the drawn symbol reaches from the point, with its white outline
// and turned: what the canvas redraws around it.
const DRAWN_REACH = SYMBOL_SIZE / 2 + 4

interface Symbol {
	pointTypeId: number
	rotation: number
}

// A point's symbol on the points' canvas. Leaflet handles it as a circle
// marker of the symbol's size (hover, tooltip, click), only the drawing
// is the symbol's. One canvas for all points instead of a marker element
// with an SVG for each: those made the page start slow.
class SymbolMarker extends L.CircleMarker {
	symbol: Symbol

	constructor(
		latLng: L.LatLngExpression,
		symbol: Symbol,
		options: L.CircleMarkerOptions
	) {
		super(latLng, options)
		this.symbol = symbol
	}

	_updateBounds() {
		const self = this as any
		const reach = L.point(DRAWN_REACH, DRAWN_REACH)
		self._pxBounds = L.bounds(
			self._point.subtract(reach),
			self._point.add(reach)
		)
	}

	_updatePath() {
		const self = this as any
		const renderer = self._renderer
		if (!renderer._drawing || self._empty()) {
			return
		}
		drawPointSymbol(
			renderer._ctx,
			self._point.x,
			self._point.y,
			this.symbol.pointTypeId,
			this.symbol.rotation
		)
	}

	// The tooltip beside the symbol, as for a marker
	_getTooltipAnchor() {
		return L.point(SYMBOL_SIZE / 2, 0)
	}
}

const PointSymbolsLayer: React.FC<{ points: MountainPoint[] }> = props => {
	const map = useMap()
	const store = useStore<StoreType>()
	const dispatch = useAppDispatch()

	// All ridges, not only the displayed ones, so a pass keeps its direction
	// when only a route is shown.
	const connections = useSelector((state: StoreType) => state.map.connections)
	const angles = useMemo(() => ridgeAngles(connections), [connections])

	// Picking a ridge line to edit (development build only): the canvas lies over
	// the ridges and would take their clicks.
	const picking = useSelector(
		(state: StoreType) =>
			state.ui.visiblePanel === "admin" && state.ui.visibleAdminPart === "line"
	)

	useEffect(() => {
		const pane = map.getPane("pointsPane")
		if (pane !== undefined) {
			pane.style.pointerEvents = picking ? "none" : ""
		}
	}, [map, picking])

	useEffect(() => {
		// A new canvas every time: Leaflet does not redraw a canvas renderer
		// added again after its removal (it keeps the cancelled frame request),
		// as happens to every effect under StrictMode.
		const renderer = L.canvas({ pane: "pointsPane" })
		const layers = L.layerGroup(
			props.points.map(point => {
				const symbol = new SymbolMarker(
					[point.latitude, point.longitude],
					{
						pointTypeId: point.pointTypeId,
						rotation: symbolRotation(
							point.pointTypeId,
							angles.get(point.id) ?? 0
						),
					},
					{ renderer, radius: SYMBOL_SIZE / 2 }
				)
				symbol.bindTooltip(point.name)
				symbol.on("click", () => {
					if (!store.getState().ui.visiblePanel.startsWith("route")) {
						dispatch(pointsActions.setActualPoint({ point }))
					}
				})
				return symbol
			})
		).addTo(map)
		return () => {
			layers.remove()
			renderer.remove()
		}
	}, [map, props.points, angles])

	return null
}

export default PointSymbolsLayer
