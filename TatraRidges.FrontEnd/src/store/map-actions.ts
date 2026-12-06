import {
	Coordinates,
	getMountainPoints,
	getParameters as getRouteParameters,
	getRidges,
	getRouteBetweenPoints,
	getRouteSummary,
	RouteIdFrom,
} from "../domain"
import { readData, writeData } from "./app-data"
import { pointsActions } from "./map-slice"
import { uiActions } from "./ui-slice"
import { routeFormActions } from "./route-form-slice"
import { AddRoute } from "./routeTypes"
import { pendingMessage, withNotifications } from "./with-notifications"

export const fetchPointsData = () =>
	withNotifications(
		pendingMessage.read,
		() => readData(data => getMountainPoints(data.points)),
		(points, dispatch) => dispatch(pointsActions.replacePoints(points)),
		{ pendingInfo: true }
	)

export const fetchConnectionsData = () =>
	withNotifications(
		pendingMessage.read,
		() => readData(getRidges),
		(ridges, dispatch) => dispatch(pointsActions.replaceConnections(ridges)),
		{ pendingInfo: true }
	)

export const getRidge = (pointFrom: number, pointTo: number) =>
	withNotifications(
		pendingMessage.read,
		() =>
			readData(data => {
				const info = getRouteBetweenPoints(data, pointFrom, pointTo)
				if (info.ridgesContainer.length === 0) {
					throw new Error("Brak wyników")
				}
				return info
			}),
		(info, dispatch) => {
			dispatch(pointsActions.setRidgeInfo(info))
			dispatch(uiActions.setRouteVisible())
		}
	)

export const getSummaryForRoutes = (routes: RouteIdFrom[]) =>
	withNotifications(
		pendingMessage.add,
		() => readData(data => getRouteSummary(data, routes)),
		(summary, dispatch) => dispatch(pointsActions.setRouteSummary(summary))
	)

export const getParameters = () =>
	withNotifications(
		pendingMessage.read,
		() => readData(data => getRouteParameters(data.params)),
		(parameters, dispatch) =>
			dispatch(routeFormActions.setValuesContainer(parameters))
	)

export const movePoint = (id: number, coordinates: Coordinates) =>
	withNotifications(
		pendingMessage.update,
		() => writeData({ kind: "movePoint", id, coordinates }),
		(_, dispatch) => dispatch(pointsActions.movePointById({ id, coordinates }))
	)

export const deletePointById = (id: number) =>
	withNotifications(
		pendingMessage.delete,
		() => writeData({ kind: "deletePoint", id }),
		(_, dispatch) => dispatch(pointsActions.deletePoint(id))
	)

export const postConnectionRidge = (pointId1: number, pointId2: number) =>
	withNotifications(
		pendingMessage.add,
		() => writeData({ kind: "addConnection", pointId1, pointId2 }),
		(id, dispatch) =>
			dispatch(pointsActions.connectRidgePoints({ id, pointId1, pointId2 }))
	)

// A route between points with no ridge between them adds the ridge too.
export const postRouteRidge = (route: AddRoute) =>
	withNotifications(
		pendingMessage.add,
		() => writeData({ kind: "addRoute", route }),
		({ pointsRidge }, dispatch) => {
			if (pointsRidge !== null) {
				dispatch(
					pointsActions.connectRidgePoints({
						id: pointsRidge.id,
						pointId1: route.pointId1,
						pointId2: route.pointId2,
					})
				)
			}
			dispatch(routeFormActions.clear())
		}
	)
