import RoundButton from "../../ui/RoundButton"
import { uiActions } from "../../../store/ui-slice"
import backIcon from "../../img/back.svg"

import classes from "./RouteHeader.module.css"
import useAppDispatch from "../../../hooks/use-app-dispatch"

interface RouteHeaderProps {
	className?: string
	backVersion: string
	backText: string
	header: string
	// Extra buttons at the right end of the header
	children?: React.ReactNode
}

// A panel's header with the back button: from the route, the help, the sign-in or the
// admin panel back to the search, or from a section's variants back to the route.
const RouteHeader: React.FC<RouteHeaderProps> = props => {
	const dispatch = useAppDispatch()

	const buttonClickHandler = () => {
		if (props.backVersion === "search") {
			dispatch(uiActions.setPanelVersion(props.backVersion))
		} else {
			dispatch(uiActions.setRoutePartVisible(-1))
		}
	}

	const className = `${props.className} ${classes.navigation}`
	return (
		<nav className={className}>
			<RoundButton
				className={classes.back}
				idButton={"button-back"}
				alt={props.backText}
				imageSrc={backIcon}
				onClick={buttonClickHandler}
			/>
			<h2 className={classes.header}>{props.header}</h2>
			{props.children && <div className={classes.end}>{props.children}</div>}
		</nav>
	)
}

export default RouteHeader
