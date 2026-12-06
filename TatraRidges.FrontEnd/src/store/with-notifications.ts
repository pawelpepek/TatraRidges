import type { Dispatch } from "@reduxjs/toolkit"
import { uiActions } from "./ui-slice"

// The messages shown while a data operation runs (the verbs of the old API's methods).
export const pendingMessage = {
	read: "Wczytywanie danych...",
	add: "Wgrywanie danych...",
	update: "Aktualizacja danych...",
	delete: "Usuwanie danych...",
}

// A thunk running a data operation (readData or writeData of app-data.ts) with the
// notifications around it: the spinner while it runs (with the data sources when
// `pendingInfo`, for the first loads of the map), then success or the error's message.
// onSuccess puts the result into the store. Resolves to true when both succeeded.
export const withNotifications =
	<T>(
		message: string,
		operation: () => Promise<T>,
		onSuccess: (result: T, dispatch: Dispatch) => void,
		{ pendingInfo = false } = {}
	) =>
	async (dispatch: Dispatch) => {
		dispatch(
			uiActions.showNotification({
				status: pendingInfo ? "pendingInfo" : "pending",
				message,
			})
		)
		try {
			const result = await operation()
			dispatch(uiActions.showNotification({ status: "success", message: "Ok" }))
			onSuccess(result, dispatch)
			return true
		} catch (error) {
			dispatch(
				uiActions.showNotification({
					status: "error",
					message: (error as Error).message,
				})
			)
			return false
		}
	}
