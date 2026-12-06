import RoundButton from "../../ui/RoundButton"
import icon from "../../img/search.svg"
import iconClear from "../../img/clear.svg"
import iconHelp from "../../img/help.svg"
import iconAdmin from "../../img/tools.svg"
import { useSelector } from "react-redux"
import StoreType from "../../../store/store-types"
import { getRidge } from "../../../store/map-actions"
import { pointsActions } from "../../../store/map-slice"
import { centerActions } from "../../../store/center-slice"
import { uiActions } from "../../../store/ui-slice"

import classes from "./SearchManagePanel.module.css"
import useAppDispatch from "../../../hooks/use-app-dispatch"
import usePending from "../../../hooks/use-pending"

const SearchManagePanel: React.FC = () => {
	const dispatch = useAppDispatch()
	const [pending] = usePending()

	const pointFrom = useSelector((state: StoreType) => state.map.pointFrom)
	const pointTo = useSelector((state: StoreType) => state.map.pointTo)
	const logged = useSelector((state: StoreType) => state.ui.isLogged)

	const clickHandler = async () => {
		if (pointFrom.name !== undefined && pointTo.name !== undefined) {
			if (await dispatch(getRidge(pointFrom.id, pointTo.id))) {
				dispatch(centerActions.requestRouteFit())
			}
		}
	}
	const clickClearHandler = () => {
		dispatch(pointsActions.clearPoints(null))
	}

	const enabled = pointFrom.id >= 0 && pointTo.id >= 0

	return (
		<div className={classes["manage-panel"]}>
			<RoundButton
				className={classes.button}
				idButton='button-help'
				alt='Instrukcja'
				imageSrc={iconHelp}
				onClick={() => dispatch(uiActions.setPanelVersion("help"))}
			/>
			{/* Editing exists only in the development build (see supabase-data.ts) */}
			{import.meta.env.DEV && (
				<RoundButton
					className={classes.button}
					idButton='button-admin'
					alt={logged ? "Panel administratora" : "Logowanie administratora"}
					imageSrc={iconAdmin}
					onClick={() =>
						dispatch(uiActions.setPanelVersion(logged ? "admin" : "login"))
					}
				/>
			)}
			<RoundButton
				className={`${classes["button-clear"]} ${classes.button}`}
				alt='Wyczyść'
				imageSrc={iconClear}
				onClick={clickClearHandler}
			/>
			<button
				className={classes.search}
				onClick={clickHandler}
				disabled={!enabled || pending}>
				<img alt='' src={icon} />
				Wyszukaj
			</button>
		</div>
	)
}

export default SearchManagePanel
