import { useEffect } from "react"
import { useSelector } from "react-redux"
import StoreType from "../../../store/store-types"
import {
	isDirty,
	lineEditActions,
	saveRidgeLine,
} from "../../../store/line-edit-slice"
import useAppDispatch from "../../../hooks/use-app-dispatch"
import RoundButton from "../../ui/RoundButton"
import Description from "./Description"
import saveIcon from "../../img/checked.svg"
import revertIcon from "../../img/back.svg"
import closeIcon from "../../img/clear.svg"
import classes from "./LineEditPanel.module.css"

// The admin's part for drawing a ridge's line by hand (the map side is ridge-map/LineEditor).
// The drawn line is a hint for tools/elevation, which then finds the real ridge near it.
const LineEditPanel: React.FC = () => {
	const dispatch = useAppDispatch()
	const lineEdit = useSelector((state: StoreType) => state.lineEdit)
	const connections = useSelector((state: StoreType) => state.map.connections)
	const ridge = connections.find(c => c.id === lineEdit.ridgeId)
	const dirty = isDirty(lineEdit)

	// Leaving this part ends the editing
	useEffect(() => () => void dispatch(lineEditActions.close()), [dispatch])

	return (
		<div className={classes.panel}>
			<Description text='Linia grani' />
			{ridge === undefined ? (
				<p className={classes.hint}>Kliknij grań na mapie, żeby poprawić jej linię.</p>
			) : (
				<>
					<p className={classes.ridge}>
						{ridge.point1.name} – {ridge.point2.name}
					</p>
					<ul className={classes.hint}>
						<li>Przeciągnij wierzchołek, żeby go przesunąć.</li>
						<li>Przeciągnij albo kliknij mały punkt w połowie odcinka, żeby dodać wierzchołek.</li>
						<li>Kliknij dwukrotnie wierzchołek, żeby go usunąć.</li>
					</ul>
					<p className={classes.hint}>
						Linia to wskazówka: przy przeliczaniu grań zostanie dopasowana do modelu terenu
						i dostanie profil.
					</p>
					<div className={classes.buttons}>
						<RoundButton
							idButton='line-save'
							alt='Zapisz linię'
							imageSrc={saveIcon}
							disabled={!dirty}
							onClick={() => dispatch(saveRidgeLine(ridge.id, lineEdit.draft))}
						/>
						<RoundButton
							idButton='line-revert'
							alt='Cofnij niezapisane zmiany'
							imageSrc={revertIcon}
							disabled={!dirty}
							onClick={() => dispatch(lineEditActions.revert())}
						/>
						<RoundButton
							idButton='line-close'
							alt='Zakończ edycję tej grani'
							imageSrc={closeIcon}
							onClick={() => dispatch(lineEditActions.close())}
						/>
					</div>
					{dirty && <p className={classes.unsaved}>Niezapisane zmiany</p>}
				</>
			)}
		</div>
	)
}

export default LineEditPanel
