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
	TOUCH_HIT_RADIUS,
	TOUCH_SYMBOL_SCALE,
} from "./pointSymbols"

// How far the drawn symbol reaches from the point, with its white outline
// and turned: what the canvas redraws around it.
const drawnReach = (scale: number) => (SYMBOL_SIZE / 2 + 4) * scale

// The points' canvas. On a touch screen the symbols are larger and a tap
// reaches further, so neighbouring points' reaches overlap: the point
// under the finger is then the nearest one, not the last drawn.
class SymbolsRenderer extends L.Canvas {
	scale: number
	hitRadius: number | undefined
	lastPoint: L.Point | undefined
	nearest: SymbolMarker | undefined

	constructor(options: L.RendererOptions, touch: boolean) {
		super(options)
		this.scale = touch ? TOUCH_SYMBOL_SCALE : 1
		this.hitRadius = touch ? TOUCH_HIT_RADIUS : undefined
	}

	// Leaflet asks every marker about the same point in turn
	nearestAt(p: L.Point) {
		if (p !== this.lastPoint) {
			this.lastPoint = p
			this.nearest = undefined
			let best = Infinity
			for (let o = (this as any)._drawFirst; o; o = o.next) {
				const layer = o.layer
				if (!(layer instanceof SymbolMarker) || !layer.options.interactive) {
					continue
				}
				const distance = p.distanceTo((layer as any)._point)
				if (distance <= this.hitRadius! && distance < best) {
					best = distance
					this.nearest = layer
				}
			}
		}
		return this.nearest
	}
}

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
		const scale = (self._renderer as SymbolsRenderer).scale
		const reach = L.point(drawnReach(scale), drawnReach(scale))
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
			this.symbol.rotation,
			renderer.scale
		)
	}

	_containsPoint(p: L.Point) {
		const self = this as any
		const renderer = self._renderer as SymbolsRenderer
		return renderer.hitRadius === undefined
			? p.distanceTo(self._point) <= self._radius + self._clickTolerance()
			: renderer.nearestAt(p) === this
	}

	// The tooltip beside the symbol, as for a marker
	_getTooltipAnchor() {
		const renderer = (this as any)._renderer as SymbolsRenderer
		return L.point((SYMBOL_SIZE / 2) * renderer.scale, 0)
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
		const touch = window.matchMedia("(pointer: coarse)").matches
		const renderer = new SymbolsRenderer({ pane: "pointsPane" }, touch)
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
					{ renderer, radius: (SYMBOL_SIZE / 2) * renderer.scale }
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
