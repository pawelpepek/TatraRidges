import { MountainPoint } from "../components/types"
import type {
	AdjectiveDto,
	DifficultyDto,
	GuideDescriptionDto,
	RidgeWithRoutesDto,
	RouteDto,
	RouteSummary as RouteSummaryDto,
	RouteTypeDto,
} from "../domain"

// The results of src/domain as the store keeps them.
export type RouteSummary = RouteSummaryDto
export type Route = RouteDto
export type Difficulty = DifficultyDto
export type RouteType = RouteTypeDto
export type GuideDescription = GuideDescriptionDto
export type Adjective = AdjectiveDto

export interface RidgeAllInformation {
	initalRouteSummary: RouteSummary
	ridgesContainer: RidgeWithRoutes[]
}

// A section of the shown route, with its points and the chosen route.
export interface RidgeWithRoutes extends RidgeWithRoutesDto {
	point1?: MountainPoint
	point2?: MountainPoint
	selectedId: number
}

export interface Guide {
	id: number
	shortName: string
}

export interface AddRoute {
	pointId1: number
	pointId2: number
	difficultyValue: number
	difficultySign: string
	rappeling: boolean
	routeType: number
	guideDescription: AddGuideDescription
	routeTime: string
	adjectives: string[]
	additionalDescriptions: AdditionalDescription[]
}

export interface RouteIdFrom {
	routeId: number
	pointFrom: number
}

export interface AdditionalDescription {
	description: string
	warning: boolean
}

export interface AddGuideDescription {
	guideId: number
	page: number
	volume: number
	number: string
}
