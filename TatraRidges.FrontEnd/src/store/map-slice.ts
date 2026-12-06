import { createSlice, Draft, original, PayloadAction } from "@reduxjs/toolkit"

import type {
	PointsRidgeDto,
	RidgeAllInformation as RidgeAllInformationDto,
	RouteSummary,
} from "../domain"
import {
	MountainPoint,
	ConnectionPoints,
	Coordinates,
} from "../components/types"

import { RidgeAllInformation } from "./routeTypes"

const emptyPoints: MountainPoint[] = []
const emptyConnections: ConnectionPoints[] = []

const initialState = {
	pointFrom: {} as MountainPoint,
	pointTo: {} as MountainPoint,
	points: emptyPoints,
	pointsOk: false,
	connections: emptyConnections,
	ridgeInfo: {} as RidgeAllInformation,
}
const changeCoordinates = (point: MountainPoint, coordinates: Coordinates) => {
	point.latitude = coordinates.latitude
	point.longitude = coordinates.longitude
}
const pointsSlice = createSlice({
	name: "points",
	initialState,
	reducers: {
		replacePoints(state, action: PayloadAction<MountainPoint[]>) {
			state.points = action.payload
			state.pointsOk = true
		},
		clearPoints(state, action) {
			state.pointFrom = {} as MountainPoint
			state.pointTo = {} as MountainPoint
		},
		setActualPoint(state, action) {
			if (action.payload.point.id !== state.pointTo.id) {
				state.pointFrom = state.pointTo
				state.pointTo = action.payload.point
			}
		},
		setPoints(state, action) {
			state.pointFrom = action.payload.from ?? ({} as MountainPoint)
			state.pointTo = action.payload.to ?? ({} as MountainPoint)
		},
		// Picked by name: replaces one end; picking the other end's point
		// swaps the ends.
		setPoint(state, action) {
			const point = action.payload.point as MountainPoint
			const isFrom = action.payload.end === "from"
			const other = isFrom ? state.pointTo : state.pointFrom
			const current = isFrom ? state.pointFrom : state.pointTo
			const otherValue = other.id === point.id ? current : other
			state.pointFrom = isFrom ? point : otherValue
			state.pointTo = isFrom ? otherValue : point
		},
		toggleSelectedPoints(state) {
			if (state.pointTo.hasOwnProperty("id")) {
				const tempPoint = state.pointFrom
				state.pointFrom = state.pointTo
				state.pointTo = tempPoint
			}
		},
		deletePoint(state, action: PayloadAction<number>) {
			state.points = state.points.filter(p => p.id !== action.payload)
			state.pointTo = state.pointFrom
			state.pointFrom = {} as MountainPoint
		},
		movePointById(
			state,
			action: PayloadAction<{ id: number; coordinates: Coordinates }>
		) {
			const { id, coordinates } = action.payload

			const point = state.points.find(p => p.id === id)

			const setPointCoordinates = (
				point: Draft<MountainPoint>,
				coordinates: Coordinates
			) => {
				point.latitude = coordinates.latitude
				point.longitude = coordinates.longitude
			}

			if (point !== undefined) {
				setPointCoordinates(point, coordinates)

				state.connections
					.filter(c => c.point1.id === id)
					.forEach(c => changeCoordinates(c.point1, coordinates))
				state.connections
					.filter(c => c.point2.id === id)
					.forEach(c => changeCoordinates(c.point2, coordinates))

				if (id === state.pointFrom.id) {
					setPointCoordinates(state.pointFrom, coordinates)
				}
				if (id === state.pointTo.id) {
					setPointCoordinates(state.pointTo, coordinates)
				}
			}
		},

		replaceConnections(state, action: PayloadAction<PointsRidgeDto[]>) {
			const connectionsData = action.payload
			// The points as they are, not as drafts: a search through the drafts
			// for every ridge took most of the page start.
			const points = new Map(
				(original(state.points) ?? state.points).map(p => [p.id, p])
			)
			const connections: ConnectionPoints[] = []

			for (const c of connectionsData) {
				const point1 = points.get(c.pointId1)
				const point2 = points.get(c.pointId2)

				if (point1 !== undefined && point2 !== undefined) {
					connections.push({
						id: c.id,
						point1,
						point2,
					})
				}
			}
			state.connections = connections
		},
		connectRidgePoints(
			state,
			action: PayloadAction<{ id: number; pointId1: number; pointId2: number }>
		) {
			const point1 = state.points.find(p => p.id === action.payload.pointId1)
			const point2 = state.points.find(p => p.id === action.payload.pointId2)

			if (point1 !== undefined && point2 !== undefined) {
				const newConnection: ConnectionPoints = {
					id: action.payload.id,
					point1,
					point2,
				}
				state.connections.push(newConnection)
			}
		},
		// The route found between the points: each section with its points and its
		// first route chosen.
		setRidgeInfo(state, action: PayloadAction<RidgeAllInformationDto>) {
			const { initalRouteSummary, ridgesContainer } = action.payload
			state.ridgeInfo = {
				initalRouteSummary,
				ridgesContainer: ridgesContainer.map(c => ({
					...c,
					point1: state.points.find(p => p.id === c.pointId1),
					point2: state.points.find(p => p.id === c.pointId2),
					selectedId: c.routes.length > 0 ? c.routes[0].id : -1,
				})),
			}
		},
		setRouteSummary(state, action: PayloadAction<RouteSummary>) {
			state.ridgeInfo.initalRouteSummary = action.payload
		},
		clearRidge(state, actions) {
			state.ridgeInfo = {} as RidgeAllInformation
		},
		setSelectedRoutePartId(state, action) {
			var parts = state.ridgeInfo.ridgesContainer.find(
				r => r.pointsConnectionId == action.payload.connectionId
			)
			if (parts !== undefined) {
				parts.selectedId = action.payload.id
			}
		},
	},
})

export const pointsActions = pointsSlice.actions

export default pointsSlice.reducer
